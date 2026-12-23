import { describe, expect, it } from 'vitest';
import { sfmcDataViews } from '../data/sfmcSchema';
import { applySqlUtilityFilters, generateSfmcSql, resolveFilterAlias, tableToAlias } from './sqlGenerator';
import { assessSqlCopyReadiness, copyValidationSummary } from './sqlCopyValidation';

const COLUMNS = new Map(
  sfmcDataViews.map((view) => [tableToAlias(view.name), new Set(view.fields.map((field) => field.name))]),
);

/** Builds SQL the way the sandbox does, including the filters that are on by default. */
function sandboxSql(names: string[], extra: { active?: boolean; jobId?: string; ent?: boolean; full?: boolean } = {}) {
  const result = generateSfmcSql(names, undefined, {
    requireSubscribersJoin: extra.active,
    filterUniqueEvents: true,
    compactSelect: !extra.full,
    enterpriseBuMode: extra.ent,
  });
  const sql = applySqlUtilityFilters(
    result.baseSql,
    {
      limitPast30Days: true,
      dateFilter: result.dateFilter,
      excludeTestSends: true,
      filterActiveSubscribersOnly: Boolean(extra.active) && result.joinTables.includes('_Subscribers'),
      filterByCampaignJobId: Boolean(extra.jobId),
      campaignJobId: extra.jobId ?? '',
      jobIdFilterAlias: resolveFilterAlias(result.userSelectedTables, result.joinTables, sfmcDataViews, ['JobID']),
      joinTables: result.joinTables,
      enterpriseBuMode: extra.ent,
    },
    result.filterAlias,
  );
  return { sql, result };
}

function problems(sql: string): string[] {
  const code = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'[^']*'/g, "''");
  const found: string[] = [];
  const declared = new Set([...code.matchAll(/\b(?:FROM|JOIN)\s+(?:Ent\.)?_\w+\s+(?:AS\s+)?(\w+)/g)].map((m) => m[1]));
  for (const [, alias, column] of code.matchAll(/\b([A-Za-z]\w*)\.(\w+)/g)) {
    if (alias === 'Ent') continue;
    if (!declared.has(alias)) found.push(`${alias} is not in FROM`);
    else if (!COLUMNS.get(alias)?.has(column)) found.push(`${alias}.${column} does not exist`);
  }
  for (const match of code.matchAll(/(?<![.\w])(EventDate|JobID|Status|IsUnique)\b/g)) {
    if (!/\bAS\s+$/.test(code.slice(0, match.index))) found.push(`${match[1]} has no alias`);
  }
  if ((code.match(/\nWHERE\b/g) ?? []).length > 1) found.push('two WHERE clauses');
  return found;
}

const NAMES = sfmcDataViews.map((view) => view.name);
const VARIANTS = [{}, { active: true }, { jobId: '123' }, { ent: true }, { active: true, jobId: '123', ent: true, full: true }];

describe('sandbox SQL with its default filters', () => {
  it.each(NAMES)('%s on its own only uses columns it has', (name) => {
    for (const variant of VARIANTS) {
      expect(problems(sandboxSql([name], variant).sql), JSON.stringify(variant)).toEqual([]);
    }
  });

  it('is valid for every pair of views and filter setting', () => {
    const broken: string[] = [];
    for (let i = 0; i < NAMES.length; i += 1) {
      for (let k = i + 1; k < NAMES.length; k += 1) {
        for (const variant of VARIANTS) {
          for (const problem of problems(sandboxSql([NAMES[i], NAMES[k]], variant).sql)) {
            broken.push(`${NAMES[i]} + ${NAMES[k]} ${JSON.stringify(variant)}: ${problem}`);
          }
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it('limits other event logs on their own date column', () => {
    expect(sandboxSql(['_SMSMessageTracking']).sql).toContain('smt.CreateDateTime >= DATEADD(day, -30, GETDATE())');
    expect(sandboxSql(['_AutomationInstance']).sql).toContain('AutomationInstanceStartTime_UTC >= DATEADD(day, -30, GETUTCDATE())');
    expect(sandboxSql(['_Subscribers']).sql).not.toContain('DATEADD');
  });

  it('never blocks or warns about its own output, except for left-out tables', () => {
    for (const names of [['_Sent', '_Open'], ['_Sent', '_Open', '_Click', '_Bounce'], ['_Subscribers'], ['_Open', '_Journey']]) {
      const { sql, result } = sandboxSql(names);
      const items = assessSqlCopyReadiness({ sql, selectedTableNames: names, disconnectedTables: result.disconnectedTables });
      expect(items.filter((item) => item.status === 'warn' || item.status === 'fail'), names.join()).toEqual([]);
    }
  });
});

describe('copy checks read the SQL in the editor', () => {
  const check = (sql: string, disconnectedTables: string[] = []) => {
    const items = assessSqlCopyReadiness({ sql, selectedTableNames: ['_Sent', '_Open'], disconnectedTables });
    return { status: Object.fromEntries(items.map((item) => [item.id, item.status])), summary: copyValidationSummary(items) };
  };

  it('does not claim filters that were edited out', () => {
    const { status } = check('SELECT s.JobID FROM _Sent s');
    expect(status['date-lookback']).toBe('warn');
    expect(status['test-sends']).toBe('warn');
  });

  it('warns about a join on JobID alone, even when the other keys are selected', () => {
    const { status } = check('SELECT s.ListID, s.BatchID, s.SubscriberID FROM _Sent s JOIN _Open o ON s.JobID = o.JobID');
    expect(status['four-key']).toBe('warn');
  });

  it('allows ORDER BY in a window function but not in a subquery without TOP', () => {
    expect(check('SELECT ROW_NUMBER() OVER (PARTITION BY s.JobID ORDER BY s.EventDate) AS rn FROM _Sent s').status['order-by-top']).toBeUndefined();
    expect(check('SELECT TOP (10) s.JobID FROM _Sent s ORDER BY s.JobID').status['order-by-top']).toBeUndefined();
    expect(check('SELECT TOP 5 x.JobID FROM (SELECT s.JobID FROM _Sent s ORDER BY s.JobID) x ORDER BY x.JobID').status['order-by-top']).toBe('fail');
  });

  it('lets people copy when a table was left out', () => {
    expect(check('SELECT s.JobID FROM _Sent s', ['_Coupon']).summary.hasFail).toBe(false);
  });
});
