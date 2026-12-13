import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND_NAME } from '../constants/brand.js';
import {
  CROSSWALK_STATUS_LABEL,
  DATA360_REVIEWED,
  DATA360_SOURCES,
  DATA360_VERIFICATION,
  getCrosswalk,
  type CrosswalkEntry,
} from '../data/data360Crosswalk.js';
import type { DataViewTable } from '../data/schemas/types.js';
import { sfmcDataViews } from '../data/schemas/index.js';
import { escapeHtml, SITE_ORIGIN, tableNameToSlug, viewPagePath } from '../utils/seoStatic.js';
import { renderStaticPageLayout } from './staticPageLayout.js';

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(BUILD_DIR, '../..');
const PUBLIC_DATA360_DIR = path.join(PROJECT_ROOT, 'public', 'data-360');

export const DATA360_PAGE_PATH = '/data-360/';
export const DATA360_PAGE_URL = `${SITE_ORIGIN}${DATA360_PAGE_PATH}`;

function statusBadge(entry: CrosswalkEntry): string {
  return `<span class="badge badge-${entry.status}">${escapeHtml(CROSSWALK_STATUS_LABEL[entry.status])}</span>`;
}

function dmoList(entry: CrosswalkEntry): string {
  if (entry.dmos.length === 0) return '—';
  return entry.dmos
    .map((dmo) =>
      dmo.apiName
        ? `${escapeHtml(dmo.label)} <code>${escapeHtml(dmo.apiName)}</code>`
        : escapeHtml(dmo.label),
    )
    .join('<br />');
}

function list(items: string[] | undefined): string {
  if (!items?.length) return '';
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

/** "In Data 360" section for a /views/ page. */
export function renderData360Section(table: DataViewTable): string {
  const entry = getCrosswalk(table.name, table.category);
  if (!entry) return '';

  const fieldRows = entry.fields?.length
    ? `<table>
        <thead><tr><th scope="col">${escapeHtml(table.name)}</th><th scope="col">Data 360</th><th scope="col">Note</th></tr></thead>
        <tbody>${entry.fields
          .map(
            (field) =>
              `<tr><td><code>${escapeHtml(field.mce)}</code></td><td>${escapeHtml(field.d360)}</td><td>${escapeHtml(field.note ?? '')}</td></tr>`,
          )
          .join('')}</tbody>
      </table>`
    : '';

  return `
    <section class="card" aria-labelledby="d360-heading">
      <h2 id="d360-heading">In Data 360 and MC Next</h2>
      <p>${statusBadge(entry)} <strong>${escapeHtml(entry.summary)}</strong></p>
      ${entry.dmos.length ? `<p class="muted">Data model object: ${dmoList(entry)}</p>` : ''}
      ${entry.streams?.length ? `<p class="muted">Starter bundle stream: ${entry.streams.map(escapeHtml).join(', ')}</p>` : ''}
      ${entry.filter ? `<p class="muted">Rows for this view: ${escapeHtml(entry.filter)}</p>` : ''}
      ${fieldRows}
      ${entry.gaps?.length ? `<h3>What doesn't carry over</h3>${list(entry.gaps)}` : ''}
      ${entry.notes?.length ? `<h3>Worth knowing</h3>${list(entry.notes)}` : ''}
      ${entry.exampleSql ? `<h3>Data 360 SQL sketch</h3><pre><code>${escapeHtml(entry.exampleSql)}</code></pre>` : ''}
      <p class="muted" style="font-size:0.82rem">Based on Salesforce's published starter bundle mappings, reviewed ${escapeHtml(DATA360_REVIEWED)}. Bundle versions differ, so check field and value names in your org. <a href="${DATA360_PAGE_PATH}" data-track="d360_crosswalk_link">Every data view in Data 360 →</a> · <a href="/mce-to-data-360/">Translate MCE SQL to Data 360 →</a></p>
    </section>`;
}

function renderData360Page(tables: DataViewTable[]): string {
  const rows = tables
    .map((table) => {
      const entry = getCrosswalk(table.name, table.category);
      if (!entry) return '';
      return `<tr>
  <td><a href="${viewPagePath(tableNameToSlug(table.name))}#d360-heading"><code>${escapeHtml(table.name)}</code></a></td>
  <td>${statusBadge(entry)}</td>
  <td>${escapeHtml(entry.summary)}${entry.dmos.some((dmo) => dmo.apiName) ? `<br /><span class="muted" style="font-size:0.78rem">${entry.dmos.filter((dmo) => dmo.apiName).map((dmo) => `<code>${escapeHtml(dmo.apiName!)}</code>`).join(', ')}</span>` : ''}</td>
</tr>`;
    })
    .join('\n');

  const counts = tables.reduce(
    (acc, table) => {
      const entry = getCrosswalk(table.name, table.category);
      if (entry) acc[entry.status] += 1;
      return acc;
    },
    { bundle: 0, partial: 0, custom: 0, none: 0 },
  );

  const body = `
    <header class="card">
      <span class="badge">Data 360 · MC Next</span>
      <h1>SFMC data views in Data 360: the crosswalk</h1>
      <p class="muted">
        Moving from Marketing Cloud Engagement to Marketing Cloud Next means your Automation Studio SQL
        stops reading data views and starts reading Data 360 data model objects (DMOs). This page shows
        where each of the ${sfmcDataViews.length} system data views on ${escapeHtml(BRAND_NAME)} (plus the SendLog and synchronized data extension layouts) lands, what the
        Marketing Cloud Engagement starter bundle maps for you, and what you will have to rebuild.
      </p>
      <p class="muted" style="font-size:0.82rem">Reviewed ${escapeHtml(DATA360_REVIEWED)} against Salesforce's published mappings. ${escapeHtml(DATA360_VERIFICATION)} Validate in your org before production use.</p>
      <div class="actions">
        <a class="btn btn-primary" href="/?tr=1" data-track="d360_translator_open" data-from="crosswalk">Translate your MCE SQL to Data 360</a>
        <a class="btn btn-secondary" href="/mce-to-data-360/">How the translator works</a>
        <a class="btn btn-secondary" href="/">Open the workspace</a>
        <a class="btn btn-secondary" href="/views/">Data view reference</a>
      </div>
    </header>

    <section class="card" aria-labelledby="summary-heading">
      <h2 id="summary-heading">At a glance</h2>
      <ul>
        <li><strong>${counts.bundle}</strong> views are mapped by the starter bundle (email engagement, jobs, journeys, mobile contact points).</li>
        <li><strong>${counts.partial}</strong> are partly mapped. Subscriber status and SMS subscription history need design work.</li>
        <li><strong>${counts.custom}</strong> need a custom data stream (SendLog, profile attributes, BU unsubscribes, synchronized CRM objects).</li>
        <li><strong>${counts.none}</strong> have no direct equivalent, mostly operational or legacy views.</li>
      </ul>
    </section>

    <section class="card" aria-labelledby="table-heading">
      <h2 id="table-heading">Every data view</h2>
      <table class="xw">
        <thead><tr><th scope="col">Data view</th><th scope="col">Status</th><th scope="col">Lands in Data 360</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>

    <section class="card" aria-labelledby="shift-heading">
      <h2 id="shift-heading">Five things that change for MCE SQL writers</h2>
      <ol>
        <li><strong>One engagement table, not six.</strong> _Sent, _Open, _Click, _Bounce, _Unsubscribe and _Complaint all become rows in Email Engagement, told apart by Engagement Channel Action. Classic MCE values are Send, Open, Click, Bounce, Opt Out and Complaint. The newer Marketing on Core model uses SEND_STATUS, OPEN, CLICK, BOUNCE, UNSUBSCRIBE and COMPLAINT.</li>
        <li><strong>Subscriber Key becomes Individual.</strong> Engagement rows point to Individual. After identity resolution, report on Unified Individual so the same person across channels and business units counts once.</li>
        <li><strong>Unique flags are not free.</strong> IsUnique on opens and clicks is not mapped by default. Add the mapping, or derive first events yourself.</li>
        <li><strong>Test sends are a flag, not a join.</strong> Instead of excluding test sends through _Job, filter on Is Test Send (or Email Recipient Send Status = TEST_SENT in the newer model).</li>
        <li><strong>Events are not consent.</strong> Unsubscribe and opt-out events are history. Before you move suppression logic, decide where current consent lives. Getting this wrong means emailing people who opted out.</li>
      </ol>
    </section>

    <section class="card" aria-labelledby="sql-heading">
      <h2 id="sql-heading">The same question in both worlds</h2>
      <p class="muted">Opens in the last 30 days, per subscriber.</p>
      <h3>MCE (Query Studio / Automation Studio)</h3>
      <pre><code>SELECT o.SubscriberKey, o.EventDate AS OpenDate, o.JobID
FROM _Open o
WHERE o.IsUnique = 1
  AND o.EventDate &gt;= DATEADD(DAY, -30, GETDATE())</code></pre>
      <h3>Data 360 SQL</h3>
      <pre><code>SELECT ee.ssot__IndividualId__c      AS subscriber_key,
       ee.ssot__EngagementDateTm__c  AS open_date,
       ee.ssot__EngagementPublicationId__c AS publication_id
FROM ssot__EmailEngagement__dlm ee
WHERE ee.ssot__EngagementChannelActionId__c = 'Open'  -- 'OPEN' in Marketing on Core
  AND ee.ssot__EngagementDateTm__c &gt;= CURRENT_DATE - INTERVAL '30' DAY</code></pre>
      <p class="muted">There is no IsUnique filter on the Data 360 side unless you mapped it. Table and field API names come from the DMO references below.</p>
    </section>

    <section class="card" aria-labelledby="sources-heading">
      <h2 id="sources-heading">Sources and further reading</h2>
      <ul>${DATA360_SOURCES.map((source) => `<li><a href="${escapeHtml(source.url)}" rel="noopener">${escapeHtml(source.label)}</a> (Salesforce)</li>`).join('')}
        <li><a href="https://mateuszdabrowski.pl/" rel="noopener">Mateusz Dąbrowski</a> — long-running SFMC system data view documentation and Data 360 diagramming tools</li>
      </ul>
    </section>
  `;

  return renderStaticPageLayout({
    title: 'SFMC Data Views to Data 360 DMOs: Migration Crosswalk | DataViews.pro',
    description:
      'Where every SFMC data view lands in Data 360 and MC Next: DMO, starter bundle stream, field mappings and gaps, plus a free MCE to Data 360 SQL translator.',
    canonical: DATA360_PAGE_URL,
    breadcrumbHtml: `<a href="/">${escapeHtml(BRAND_NAME)}</a> → Data 360 crosswalk`,
    breadcrumbs: [
      { name: BRAND_NAME, url: `${SITE_ORIGIN}/` },
      { name: 'Data 360 crosswalk', url: DATA360_PAGE_URL },
    ],
    body,
    includeSchemaDisclaimer: false,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: 'SFMC data views in Data 360: the crosswalk',
      url: DATA360_PAGE_URL,
      dateModified: '2026-12-12',
      about: ['Salesforce Marketing Cloud', 'Data 360', 'Marketing Cloud Next', 'data views'],
      isPartOf: { '@type': 'WebSite', name: BRAND_NAME, url: SITE_ORIGIN },
    },
  });
}

export function generateData360StaticAssets(tables: DataViewTable[]): string {
  fs.mkdirSync(PUBLIC_DATA360_DIR, { recursive: true });
  fs.writeFileSync(path.join(PUBLIC_DATA360_DIR, 'index.html'), renderData360Page(tables), 'utf8');
  return DATA360_PAGE_URL;
}
