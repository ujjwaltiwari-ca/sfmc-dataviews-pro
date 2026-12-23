import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateData360StaticAssets, renderData360Section } from './generateData360Static.js';
import { generateGuideStaticAssets } from './generateGuideStatic.js';
import { generateTranslatorStaticAssets } from './generateTranslatorStatic.js';
import {
  primaryCta,
  renderStaticPageLayout,
  viewsBreadcrumb,
} from './staticPageLayout.js';
import { buildDefaultSitemapEntries, writeSitemap } from './writeSitemap.js';
import { BRAND_NAME } from '../constants/brand.js';
import { SCHEMA_LAST_REVIEWED } from '../constants/schemaMeta.js';
import { SEO_GUIDES } from '../content/seoGuides.js';
import { sfmcQueryTemplates } from '../data/queryTemplates.js';
import { getKnownLimitations, getTableRetention } from '../data/tableMetadata.js';
import { generateSfmcSql } from '../utils/sqlGenerator.js';
import type { DataViewField, DataViewTable } from '../data/schemas/types.js';
import {
  buildArchitectDeepLink,
  buildExampleSelectSql,
  buildMetaDescription,
  buildPageTitle,
  escapeHtml,
  formatFieldType,
  getSeoSchemaTables,
  SITE_ORIGIN,
  tableNameToSlug,
  viewPagePath,
  viewPageUrl,
} from '../utils/seoStatic.js';

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(BUILD_DIR, '../..');
const PUBLIC_VIEWS_DIR = path.join(PROJECT_ROOT, 'public', 'views');

function renderFieldFlags(field: DataViewField): string {
  const flags: string[] = [];
  if (field.isPrimaryKey) flags.push('PK');
  if (field.relatesTo?.length) flags.push('FK');
  if (field.isIndexed) flags.push('IDX');
  if (field.isNullable) flags.push('NULL');
  return flags.length > 0 ? flags.join(', ') : '—';
}


type JoinLine = { other: string; on: string };

/** Related views, joined the way the SQL Sandbox would join them. */
function collectJoins(table: DataViewTable, allTables: DataViewTable[]): JoinLine[] {
  const related = new Set<string>();
  for (const field of table.fields) {
    for (const relation of field.relatesTo ?? []) related.add(relation.table);
  }
  for (const other of allTables) {
    if (other.fields.some((field) => field.relatesTo?.some((relation) => relation.table === table.name))) {
      related.add(other.name);
    }
  }
  related.delete(table.name);
  const lines: JoinLine[] = [];
  for (const other of [...related].sort()) {
    if (!allTables.some((candidate) => candidate.name === other)) continue;
    const result = generateSfmcSql([table.name, other], allTables, { compactSelect: true });
    if (result.isEmpty || result.disconnectedTables.length > 0) continue;
    const onMatch = result.sql.match(/\bON\s+([\s\S]*?)(?=\n(?:LEFT\s+JOIN|INNER\s+JOIN|JOIN|WHERE)\b|$)/i);
    if (!onMatch) continue;
    const condition = onMatch[1].replace(/\s+/g, ' ').trim();
    const via = result.bridgingTables.length ? ` (via ${result.bridgingTables.join(', ')})` : '';
    lines.push({ other, on: `${condition}${via}` });
  }
  return lines;
}

function templatesForTable(tableName: string) {
  const pattern = new RegExp(`(^|[^A-Za-z0-9_])${tableName}(?![A-Za-z0-9_])`);
  return sfmcQueryTemplates.filter((template) => pattern.test(template.sql)).slice(0, 6);
}

function retentionNote(retention: string): string {
  if (retention === 'Current records') return 'Shows the current state of each record, not a history of changes.';
  if (retention === 'Indefinite') return 'Salesforce keeps this data indefinitely, so always filter by date.';
  if (retention === 'Over 6 months') return 'Salesforce documents more than 6 months of data here.';
  return `Rows are kept for ${retention}.`;
}

function renderPractitionerSections(
  table: DataViewTable,
  tablesByName: Map<string, DataViewTable>,
): string {
  const slug = tableNameToSlug(table.name);
  const retention = getTableRetention(table.name);
  const limitations = getKnownLimitations(table.name);
  const notes = [
    ...(retention ? [retentionNote(retention)] : []),
    ...limitations,
  ];
  const notesHtml = notes.length
    ? `<section class="card" aria-labelledby="notes-heading">
      <h2 id="notes-heading">Things to know before you query it</h2>
      <ul>${notes.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul>
    </section>`
    : '';

  const joins = collectJoins(table, [...tablesByName.values()]);
  const joinsHtml = joins.length
    ? `<section class="card" aria-labelledby="joins-heading">
      <h2 id="joins-heading">Joins to other data views</h2>
      <table class="joins">
        <thead><tr><th scope="col">Data view</th><th scope="col">Join on</th></tr></thead>
        <tbody>${joins
          .map(
            (join) =>
              `<tr><td><a href="${viewPagePath(tableNameToSlug(join.other))}"><code>${escapeHtml(join.other)}</code></a></td><td><code>${escapeHtml(join.on)}</code></td></tr>`,
          )
          .join('')}</tbody>
      </table>
      <p class="muted">Pick both views in the workspace and the SQL Sandbox writes the join for you, including any view needed in between.</p>
    </section>`
    : '';

  const templates = templatesForTable(table.name);
  const templatesHtml = templates.length
    ? `<section class="card" aria-labelledby="templates-heading">
      <h2 id="templates-heading">Ready-made queries that use ${escapeHtml(table.name)}</h2>
      <ul>${templates
        .map(
          (template) =>
            `<li><a href="/?tpl=${encodeURIComponent(template.id)}&amp;sb=1&amp;tab=live" data-track="view_template" data-template="${escapeHtml(template.id)}"><strong>${escapeHtml(template.title)}</strong></a>: ${escapeHtml(template.description)}</li>`,
        )
        .join('')}</ul>
    </section>`
    : '';

  const guides = SEO_GUIDES.filter((guide) => guide.relatedViews?.some((view) => view.slug === slug));
  const guidesHtml = guides.length
    ? `<section class="card" aria-labelledby="guides-heading">
      <h2 id="guides-heading">Guides</h2>
      <ul>${guides
        .map((guide) => `<li><a href="/guides/${guide.slug}/">${escapeHtml(guide.title)}</a></li>`)
        .join('')}</ul>
    </section>`
    : '';

  return notesHtml + joinsHtml + templatesHtml + guidesHtml;
}

function renderViewPage(table: DataViewTable, tablesByName: Map<string, DataViewTable>): string {
  const slug = tableNameToSlug(table.name);
  const canonical = viewPageUrl(slug);
  const deepLink = buildArchitectDeepLink(table.name);
  const exampleSql = buildExampleSelectSql(table);

  const rows = table.fields
    .map(
      (field) => `<tr>
  <td><code>${escapeHtml(field.name)}</code></td>
  <td>${escapeHtml(formatFieldType(field))}</td>
  <td>${escapeHtml(renderFieldFlags(field))}</td>
  <td>${escapeHtml(field.description)}</td>
</tr>`,
    )
    .join('\n');

  const body = `
    <article class="card">
      <span class="badge">${escapeHtml(table.category)}</span>
      <h1>${escapeHtml(table.name)}</h1>
      <p class="muted">${escapeHtml(table.description)}</p>
      <p class="muted" style="font-size:0.82rem">Schema last reviewed ${SCHEMA_LAST_REVIEWED}</p>
      <div class="actions">
        ${primaryCta(deepLink)}
        <a class="btn btn-secondary" href="/views/">All data views</a>
      </div>
      <p class="cta-hint muted">Opens <code>${escapeHtml(table.name)}</code> in the interactive canvas with SQL Sandbox.</p>
    </article>
    <section class="card" aria-labelledby="fields-heading">
      <h2 id="fields-heading">Fields (${table.fields.length})</h2>
      <div class="table-scroll"><table class="fields">
        <thead>
          <tr>
            <th scope="col">Field</th>
            <th scope="col">Type</th>
            <th scope="col">Flags</th>
            <th scope="col">Description</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>
    <section class="card" aria-labelledby="sql-heading">
      <h2 id="sql-heading">Example query</h2>
      <pre><code>${escapeHtml(exampleSql)}</code></pre>
      <p class="muted">Valid in Query Studio and Automation Studio Query Activities. GROUP BY is only needed for aggregates; ORDER BY is optional but recommended with TOP so rows are meaningful. Narrow date ranges on large tracking views to avoid timeouts.</p>
    </section>
    ${renderPractitionerSections(table, tablesByName)}
    ${renderData360Section(table)}
  `;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: buildPageTitle(table),
    url: canonical,
    description: buildMetaDescription(table),
    isPartOf: {
      '@type': 'WebSite',
      name: 'DataViews.pro',
      url: SITE_ORIGIN,
    },
    about: {
      '@type': 'Dataset',
      name: table.name,
      description: table.description,
      keywords: `SFMC, Salesforce Marketing Cloud, ${table.name}, data view`,
    },
  };

  return renderStaticPageLayout({
    title: buildPageTitle(table),
    description: buildMetaDescription(table),
    canonical,
    breadcrumbHtml: viewsBreadcrumb(`<code>${escapeHtml(table.name)}</code>`),
    breadcrumbs: [
      { name: BRAND_NAME, url: `${SITE_ORIGIN}/` },
      { name: 'Data View Reference', url: `${SITE_ORIGIN}/views/` },
      { name: table.name, url: canonical },
    ],
    body,
    includeSchemaDisclaimer: true,
    jsonLd,
  });
}

function renderIndexPage(tables: DataViewTable[]): string {
  const grouped = new Map<string, DataViewTable[]>();
  for (const table of tables) {
    const list = grouped.get(table.category) ?? [];
    list.push(table);
    grouped.set(table.category, list);
  }

  const sections = [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([category, categoryTables]) => {
      const items = categoryTables
        .map((table) => {
          const slug = tableNameToSlug(table.name);
          return `<li><a href="${viewPagePath(slug)}"><code>${escapeHtml(table.name)}</code></a> — ${escapeHtml(table.description.slice(0, 80))}${table.description.length > 80 ? '…' : ''}</li>`;
        })
        .join('\n');
      return `<section class="card"><h2>${escapeHtml(category)}</h2><ul class="index-list">${items}</ul></section>`;
    })
    .join('\n');

  const body = `
    <header class="card">
      <h1>SFMC Data Views Reference</h1>
      <p class="muted">
        Field-level reference for ${tables.length} Salesforce Marketing Cloud system data views,
        SendLog templates, and synchronized CRM extensions — types, keys, joins, and example SQL.
        Open any table in ${escapeHtml(BRAND_NAME)} to build queries with auto-joins and the SQL Sandbox.
      </p>
      <div class="actions">
        ${primaryCta('/')}
        <a class="btn btn-secondary" href="/guides/">SQL Guides</a>
        <a class="btn btn-secondary" href="/data-360/">Data 360 crosswalk</a>
        <a class="btn btn-secondary" href="/mce-to-data-360/">MCE to Data 360 translator</a>
      </div>
      <p class="muted" style="font-size:0.82rem;margin-top:0.75rem">Schema reference last reviewed ${SCHEMA_LAST_REVIEWED}. Planning a move to MC Next? <a href="/data-360/">See where every data view lands in Data 360</a>.</p>
    </header>
    ${sections}
  `;

  return renderStaticPageLayout({
    title: 'SFMC Data Views Reference Index | DataViews.pro',
    description:
      'Every Salesforce Marketing Cloud data view with field definitions, keys, joins and SQL examples. Open any view in the free interactive SQL workspace.',
    canonical: `${SITE_ORIGIN}/views/`,
    breadcrumbHtml: viewsBreadcrumb(),
    breadcrumbs: [
      { name: BRAND_NAME, url: `${SITE_ORIGIN}/` },
      { name: 'Data View Reference', url: `${SITE_ORIGIN}/views/` },
    ],
    body,
    includeSchemaDisclaimer: true,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'SFMC Data Views Reference',
      url: `${SITE_ORIGIN}/views/`,
      description:
        'Index of Salesforce Marketing Cloud data view schema reference pages on DataViews.pro.',
      isPartOf: { '@type': 'WebSite', name: 'DataViews.pro', url: SITE_ORIGIN },
    },
  });
}

function writeViewsSitemap(tables: DataViewTable[], guideUrls: string[]): void {
  const viewUrls = tables.map((table) => viewPageUrl(tableNameToSlug(table.name)));
  writeSitemap(buildDefaultSitemapEntries({ viewUrls, guideUrls }));
}

function emptyDirectory(dir: string): void {
  if (!fs.existsSync(dir)) {
    return;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      emptyDirectory(fullPath);
      fs.rmdirSync(fullPath);
    } else {
      fs.unlinkSync(fullPath);
    }
  }
}

export function generateSeoStaticAssets(): { tableCount: number; pageCount: number } {
  const tables = getSeoSchemaTables();
  const tablesByName = new Map(tables.map((table) => [table.name, table]));

  emptyDirectory(PUBLIC_VIEWS_DIR);
  fs.mkdirSync(PUBLIC_VIEWS_DIR, { recursive: true });

  for (const table of tables) {
    const slug = tableNameToSlug(table.name);
    const pageDir = path.join(PUBLIC_VIEWS_DIR, slug);
    fs.mkdirSync(pageDir, { recursive: true });
    fs.writeFileSync(path.join(pageDir, 'index.html'), renderViewPage(table, tablesByName), 'utf8');
  }

  fs.writeFileSync(path.join(PUBLIC_VIEWS_DIR, 'index.html'), renderIndexPage(tables), 'utf8');

  const { guideUrls } = generateGuideStaticAssets();
  const data360Url = generateData360StaticAssets(tables);
  const translatorUrl = generateTranslatorStaticAssets();
  writeViewsSitemap(tables, [...guideUrls, data360Url, translatorUrl]);

  return { tableCount: tables.length, pageCount: tables.length + 2 };
}
