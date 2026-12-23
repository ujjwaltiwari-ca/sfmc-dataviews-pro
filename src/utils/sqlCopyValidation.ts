import { HEAVY_TRACKING_VIEW_NAMES, lacksTrackingViewDateLookback, sqlMatchesExcludeTestSendsFilter } from './sqlGenerator';

export type CopyValidationStatus = 'pass' | 'warn' | 'fail' | 'na';

export type CopyValidationItem = {
  id: string;
  label: string;
  status: CopyValidationStatus;
  detail?: string;
};

const ENGAGEMENT_KEYS = ['JobID', 'ListID', 'BatchID', 'SubscriberID'] as const;
const HEAVY_VIEWS = HEAVY_TRACKING_VIEW_NAMES.join('|');
const SEND_KEY_VIEWS = '_Sent|_Open|_Click|_Bounce|_Unsubscribe|_Complaint';

/** Drops comments and blanks string literals, so words inside them are never read as SQL. */
function codeOnly(sql: string): string {
  return sql
    .replace(/'(?:[^']|'')*'|\/\*[\s\S]*?\*\/|--[^\n\r]*/g, (match) => (match.startsWith("'") ? "''" : ' '));
}

/** Joins between two tracking views that do not match on all four send keys. */
function findIncompleteSendJoins(code: string): { checked: number; incomplete: string[] } {
  const views = new Map<string, string>();
  const source = new RegExp(`\\b(?:FROM|JOIN)\\s+(?:Ent\\.)?(${SEND_KEY_VIEWS})\\b(?:\\s+(?:AS\\s+)?(?!ON\\b|WHERE\\b|LEFT\\b|INNER\\b|JOIN\\b)(\\w+))?`, 'gi');
  for (const match of code.matchAll(source)) {
    views.set((match[2] ?? match[1]).toLowerCase(), match[1]);
  }
  let checked = 0;
  const incomplete: string[] = [];
  const onClause = /\bON\b([\s\S]*?)(?=\b(?:LEFT|RIGHT|INNER|FULL|CROSS|JOIN|WHERE|GROUP|ORDER|UNION)\b|$)/gi;
  for (const match of code.matchAll(onClause)) {
    const keys = new Map<string, Set<string>>();
    for (const eq of match[1].matchAll(/(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/g)) {
      const [left, right] = [eq[1].toLowerCase(), eq[3].toLowerCase()];
      if (left === right || !views.has(left) || !views.has(right)) continue;
      const pair = [left, right].sort().join('|');
      if (!keys.has(pair)) keys.set(pair, new Set());
      const key = eq[2].toLowerCase();
      keys.get(pair)!.add(key === 'subscriberkey' ? 'subscriberid' : key);
    }
    for (const [pair, found] of keys) {
      checked += 1;
      if (!ENGAGEMENT_KEYS.every((key) => found.has(key.toLowerCase()))) {
        incomplete.push(pair.split('|').map((alias) => views.get(alias)).join(' and '));
      }
    }
  }
  return { checked, incomplete };
}

/** Marketing Cloud rejects ORDER BY in a SELECT without TOP (window functions are fine). */
export function sqlHasOrderByWithoutTop(sql: string): boolean {
  let code = codeOnly(sql).replace(/\bTOP\s*\(\s*(\d+)\s*\)/gi, 'TOP $1');
  const isInvalid = (block: string) =>
    /\bSELECT\b/i.test(block) &&
    /\bORDER\s+BY\b/i.test(block) &&
    !/\bTOP\s+\d+\b/i.test(block) &&
    !/\bOFFSET\s+\d+\s+ROWS?\b/i.test(block);
  for (;;) {
    const innermost = /\(([^()]*)\)/.exec(code);
    if (!innermost) return isInvalid(code);
    if (isInvalid(innermost[1])) return true;
    code = `${code.slice(0, innermost.index)} ${code.slice(innermost.index + innermost[0].length)}`;
  }
}

/** Every check reads the SQL itself, never the toggles: the text in the editor may have been edited. */
export function assessSqlCopyReadiness(input: {
  sql: string;
  selectedTableNames: readonly string[];
  disconnectedTables: readonly string[];
}): CopyValidationItem[] {
  const { sql, selectedTableNames, disconnectedTables } = input;
  const items: CopyValidationItem[] = [];
  const code = codeOnly(sql);

  items.push(
    disconnectedTables.length > 0
      ? {
          id: 'connected-graph',
          label: 'Some selected tables are not in this query',
          status: 'warn',
          detail: `No reliable join: ${disconnectedTables.join(', ')}`,
        }
      : {
          id: 'connected-graph',
          label: 'All selected tables join on one path',
          status: selectedTableNames.length > 1 ? 'pass' : 'na',
        },
  );

  const readsHeavyView = new RegExp(`\\b(?:FROM|JOIN)\\s+(?:Ent\\.)?(?:${HEAVY_VIEWS})\\b`, 'i').test(code);
  const lacksDate = lacksTrackingViewDateLookback(code);
  items.push({
    id: 'date-lookback',
    label: lacksDate ? 'No date filter on tracking views' : 'Date filter on tracking views',
    status: readsHeavyView ? (lacksDate ? 'warn' : 'pass') : 'na',
    detail: readsHeavyView && lacksDate ? 'Add an EventDate filter, or the query may time out' : undefined,
  });

  const readsSent = /\b(?:FROM|JOIN)\s+(?:Ent\.)?_Sent\b/i.test(code);
  const excludesTests = sqlMatchesExcludeTestSendsFilter(sql);
  items.push({
    id: 'test-sends',
    label: excludesTests ? 'Test sends excluded' : 'Test sends are included',
    status: readsSent ? (excludesTests ? 'pass' : 'warn') : 'na',
    detail:
      readsSent && !excludesTests
        ? "Turn on “Exclude test send records”, or join _Job and filter ISNULL(Category, '') != 'Test Send Emails'"
        : undefined,
  });

  const sendJoins = findIncompleteSendJoins(code);
  items.push({
    id: 'four-key',
    label: sendJoins.incomplete.length > 0 ? 'A tracking join is missing send keys' : 'Tracking joins use all four send keys',
    status: sendJoins.checked === 0 ? 'na' : sendJoins.incomplete.length > 0 ? 'warn' : 'pass',
    detail:
      sendJoins.incomplete.length > 0
        ? `${sendJoins.incomplete.join('; ')}: match JobID, ListID, BatchID and SubscriberID, or rows can repeat`
        : undefined,
  });

  if (!sql.trim()) {
    items.push({ id: 'sql-present', label: 'SQL is ready to copy', status: 'fail', detail: 'Query is empty' });
  }

  if (sqlHasOrderByWithoutTop(sql)) {
    items.push({
      id: 'order-by-top',
      label: 'ORDER BY needs SELECT TOP',
      status: 'fail',
      detail: 'Marketing Cloud rejects ORDER BY without TOP. Add a limit, such as SELECT TOP 200',
    });
  }

  return items;
}

export function copyValidationSummary(items: CopyValidationItem[]): {
  hasFail: boolean;
  hasWarn: boolean;
  allPass: boolean;
} {
  const actionable = items.filter((item) => item.status !== 'na');
  return {
    hasFail: actionable.some((item) => item.status === 'fail'),
    hasWarn: actionable.some((item) => item.status === 'warn'),
    allPass: actionable.length > 0 && actionable.every((item) => item.status === 'pass'),
  };
}

export { ENGAGEMENT_KEYS };
