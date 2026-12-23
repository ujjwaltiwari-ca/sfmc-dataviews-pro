import { describe, expect, it } from 'vitest';
import { sqlHasOrderByWithoutTop } from '../utils/sqlCopyValidation';
import { sfmcQueryTemplates } from '../data/queryTemplates';
import { sfmcDataViews } from '../data/schemas';
import { SEO_GUIDES } from './seoGuides';

const FIELDS = new Map(
  sfmcDataViews.map((view) => [
    view.name.toLowerCase(),
    new Set(view.fields.map((f) => f.name.toLowerCase())),
  ]),
);

const NOT_ALIASES = new Set(['on', 'where', 'inner', 'left', 'right', 'full', 'join', 'group', 'order', 'with', 'cross', 'union']);

const SQL_WORDS = new Set(
  `select distinct top from join inner left on and or not in is null exists where group by order having
  as asc desc case when then else end over partition cast float ent count sum max min avg isnull nullif
  dateadd datediff getdate getutcdate day hour row_number`.split(/\s+/),
);

/** Finds data views and alias.column references that are not in the schema. */
function findUnknownReferences(sql: string): string[] {
  const clean = sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'[^']*'/g, "''");
  const problems: string[] = [];
  const aliases = new Map<string, Set<string> | null>();

  for (const m of clean.matchAll(/\b(?:FROM|JOIN)\s+(?:Ent\.)?(\[[^\]]+\]|\w+)(?:\s+(?:AS\s+)?(\w+))?/gi)) {
    const table = m[1].toLowerCase();
    const fields = FIELDS.get(table) ?? null;
    if (table.startsWith('_') && !fields) problems.push(`unknown view ${m[1]}`);
    const alias = m[2] && !NOT_ALIASES.has(m[2].toLowerCase()) ? m[2].toLowerCase() : table;
    // An alias reused for different sources in subqueries cannot be checked reliably.
    aliases.set(alias, aliases.has(alias) && aliases.get(alias) !== fields ? null : fields);
  }

  for (const m of clean.matchAll(/\b(\w+)\.(\w+)\b/g)) {
    const fields = aliases.get(m[1].toLowerCase());
    if (fields && !fields.has(m[2].toLowerCase())) problems.push(`unknown column ${m[0]}`);
  }

  // Columns written without an alias: every bare word must be a column, an alias or a keyword.
  const outputs = new Set([...clean.matchAll(/\bAS\s+(\w+)/gi)].map((m) => m[1].toLowerCase()));
  const derived = new Set([...clean.matchAll(/\)\s+(?:AS\s+)?(\w+)/gi)].map((m) => m[1].toLowerCase()));
  const readable = new Set([...aliases.values()].flatMap((fields) => (fields ? [...fields] : [])));
  for (const m of clean.matchAll(/(?<![\w.])([A-Za-z_]\w*)(?![\w.])/g)) {
    const word = m[1].toLowerCase();
    if (SQL_WORDS.has(word) || aliases.has(word) || outputs.has(word) || derived.has(word) || FIELDS.has(word)) continue;
    if (problems.includes(`unknown view ${m[1]}`)) continue;
    if (!readable.has(word)) problems.push(`unknown column ${m[1]}`);
  }

  if (/(^|\s)--/.test(sql.replace(/'[^']*'/g, "''"))) problems.push('line comment');
  if (sqlHasOrderByWithoutTop(sql)) problems.push('ORDER BY without TOP');
  return [...new Set(problems)];
}

describe('published SQL matches the data view schema', () => {
  it('catches unknown views and columns', () => {
    expect(findUnknownReferences('SELECT s.Nope FROM _Sent s JOIN _List l ON 1 = 1')).toEqual([
      'unknown view _List',
      'unknown column s.Nope',
    ]);
    expect(findUnknownReferences('SELECT MAX(EventDate) AS d FROM _BusinessUnitUnsubscribes')).toEqual([
      'unknown column EventDate',
    ]);
    expect(findUnknownReferences('SELECT JobID FROM _Job ORDER BY JobID')).toEqual(['ORDER BY without TOP']);
  });

  it('only relates fields to columns that exist', () => {
    const broken = sfmcDataViews.flatMap((view) =>
      view.fields.flatMap((f) =>
        (f.relatesTo ?? [])
          .filter((r) => !FIELDS.get(r.table.toLowerCase())?.has(r.field.toLowerCase()))
          .map((r) => `${view.name}.${f.name} -> ${r.table}.${r.field}`),
      ),
    );
    expect(broken).toEqual([]);
  });

  it.each(SEO_GUIDES.map((guide) => [guide.slug, guide] as const))('guide %s', (_slug, guide) => {
    const problems = guide.sections.flatMap((s) => (s.sql ? findUnknownReferences(s.sql) : []));
    expect(problems).toEqual([]);
  });

  it.each(SEO_GUIDES.map((guide) => [guide.slug, guide] as const))('guide links %s', (_slug, guide) => {
    const names = (guide.relatedViews ?? []).map((view) => view.name.toLowerCase());
    expect(names.filter((name) => !FIELDS.has(name))).toEqual([]);
  });

  it.each(SEO_GUIDES.map((guide) => [guide.slug, guide] as const))('guide text %s', (_slug, guide) => {
    const names = JSON.stringify(guide).match(/(?<![\w[])_[A-Z][A-Za-z]+\b/g) ?? [];
    expect([...new Set(names)].filter((name) => !FIELDS.has(name.toLowerCase()))).toEqual([]);
  });

  it.each(sfmcQueryTemplates.map((t) => [t.id, t] as const))('template %s', (_id, template) => {
    expect(findUnknownReferences(template.sql)).toEqual([]);
  });
});
