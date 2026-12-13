import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND_NAME } from '../constants/brand.js';
import { translateMceSqlToData360, type TranslatorNote } from '../utils/data360Translator.js';
import { escapeHtml, SITE_ORIGIN } from '../utils/seoStatic.js';
import { renderStaticPageLayout } from './staticPageLayout.js';

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(BUILD_DIR, '../..');
const PUBLIC_TRANSLATOR_DIR = path.join(PROJECT_ROOT, 'public', 'mce-to-data-360');

export const TRANSLATOR_PAGE_PATH = '/mce-to-data-360/';
export const TRANSLATOR_PAGE_URL = `${SITE_ORIGIN}${TRANSLATOR_PAGE_PATH}`;
export const TRANSLATOR_CHECKED_ON = '13 December 2026';

type WorkedExample = { id: string; title: string; why: string; mce: string };

/**
 * Every example's translated SQL was run in a live Marketing Cloud Next org's Query Editor
 * on the date above and returned without errors. Keep this list to queries that were run.
 */
const EXAMPLES: WorkedExample[] = [
  {
    id: 'sent-to-open',
    title: 'Sends joined to opens',
    why: 'The classic four-key join collapses to two keys, and both views become one object filtered by event type.',
    mce: `SELECT s.SubscriberKey, s.JobID,
       s.EventDate AS SentEventDate, o.EventDate AS OpenEventDate
FROM _Sent AS s
LEFT JOIN _Open AS o
    ON s.JobID = o.JobID
    AND s.ListID = o.ListID
    AND s.BatchID = o.BatchID
    AND s.SubscriberID = o.SubscriberID
WHERE s.EventDate >= DATEADD(day, -30, GETDATE())
  AND EXISTS (SELECT 1 FROM _Job j WHERE j.JobID = s.JobID
              AND ISNULL(j.Category, '') != 'Test Send Emails')`,
  },
  {
    id: 'unsubscribe-within-24h',
    title: 'Unsubscribes within 24 hours of a send',
    why: 'Date arithmetic on two events of the same object, with GETDATE and DATEADD rewritten.',
    mce: `SELECT TOP 200 u.SubscriberKey, u.EventDate AS UnsubscribeDate,
       s.EventDate AS SentDate, u.JobID
FROM _Unsubscribe u
JOIN _Sent s ON u.JobID = s.JobID AND u.SubscriberKey = s.SubscriberKey
WHERE u.EventDate >= s.EventDate
  AND u.EventDate <= DATEADD(hour, 24, s.EventDate)
  AND u.EventDate >= DATEADD(day, -30, GETDATE())
ORDER BY u.EventDate DESC`,
  },
  {
    id: 'sent-no-bounce',
    title: 'Sent in the last 7 days with no bounce',
    why: 'An anti-join (LEFT JOIN … IS NULL) keeps working once the bounce filter moves into the join.',
    mce: `SELECT TOP 1000 s.SubscriberKey, s.JobID, s.EventDate
FROM _Sent s
LEFT JOIN _Bounce b ON s.JobID = b.JobID AND s.SubscriberKey = b.SubscriberKey
WHERE s.EventDate >= DATEADD(day, -7, GETDATE())
  AND b.SubscriberKey IS NULL
ORDER BY s.EventDate DESC`,
  },
  {
    id: 'send-age-functions',
    title: 'Send metadata with T-SQL functions',
    why: '_Job becomes Bulk Email Message, and DATEDIFF, CONVERT, IIF, CHARINDEX and LEN become standard SQL.',
    mce: `SELECT TOP 5 j.EmailName,
       DATEDIFF(day, j.SchedTime, GETDATE()) AS AgeDays,
       CONVERT(VARCHAR(10), GETDATE(), 23) AS Today,
       IIF(j.SchedTime IS NULL, 0, 1) AS HasSchedule,
       CHARINDEX('e', j.EmailName) AS Pos,
       LEN(j.EmailName) AS NameLength,
       ISNULL(j.FromName, 'Unknown') AS FromName
FROM _Job j`,
  },
];

const CHANGES: { mce: string; next: string; note: string }[] = [
  { mce: '_Sent, _Open, _Click, _Bounce, _Unsubscribe, _Complaint', next: 'ssot__EmailEngagement__dlm', note: 'One object for every email event. Filter on ssot__EngagementChannelActionId__c; sends also need ssot__EmailRecipientSendStatus__c = \'SENT\'.' },
  { mce: 'JobID', next: 'ssot__BulkEmailMessageId__c', note: 'Each email send is a Bulk Email Message.' },
  { mce: '_Job', next: 'ssot__BulkEmailMessage__dlm', note: 'Name, Subject, From Name, From Address and Scheduled Date.' },
  { mce: 'SubscriberKey, SubscriberID', next: 'ssot__IndividualId__c', note: 'People are Individuals. ListID and BatchID have no equivalent.' },
  { mce: 'EmailAddress on _Subscribers', next: 'ssot__ContactPointEmail__dlm.ssot__EmailAddress__c', note: 'Join on ssot__PartyId__c = the Individual ID.' },
  { mce: '_Job.Category test-send filter', next: 'Send status TEST_SENT', note: 'Filtering sends on status SENT already leaves test sends out.' },
  { mce: 'Journeys and journey activities', next: 'ssot__Flow__dlm, ssot__FlowElement__dlm', note: 'Engagement rows point at ssot__FlowElementRunId__c.' },
  { mce: 'Data extensions', next: 'Your own data model objects (…__dlm)', note: 'Ingest them as data streams first; custom fields end in __c.' },
  { mce: 'GETDATE(), DATEADD, DATEDIFF, DATEPART', next: 'CURRENT_TIMESTAMP, ± INTERVAL, date subtraction, EXTRACT', note: 'Data 360 SQL is PostgreSQL-style.' },
  { mce: 'TOP n, ISNULL, LEN, IIF, CHARINDEX, CONVERT', next: 'LIMIT n, COALESCE, LENGTH, CASE, POSITION, CAST / TO_CHAR', note: '' },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Can I run SFMC data view SQL in Data 360?',
    a: 'No. Data 360 has no data views. Email events live in the Email Engagement data model object, sends in Bulk Email Message, and people in Individual, so every query needs new object and field names and PostgreSQL-style functions.',
  },
  {
    q: 'What does the translator change?',
    a: 'It swaps each data view for the Data 360 object it lands in, renames the columns that have a known equivalent, adds the event-type filter each view needs, rewrites T-SQL functions such as DATEADD, DATEDIFF, CONVERT, IIF and TOP, and lists every column or join it could not carry over.',
  },
  {
    q: 'Is the output ready for production?',
    a: `Treat it as a strong first draft. Object and field names were checked in a live Marketing Cloud Next org on ${TRANSLATOR_CHECKED_ON}, and the worked examples on this page ran there without errors. A test send in that org confirmed the SEND_STATUS action, the TEST_SENT status and OPEN events; SENT, CLICK and the other event values come from Salesforce documentation. Run the query in Query Editor in your own org first.`,
  },
  {
    q: 'Does my SQL leave my browser?',
    a: 'No. The translator runs entirely in your browser. Nothing you paste is sent to a server.',
  },
  {
    q: 'What about orgs that use the Marketing Cloud Engagement connector?',
    a: 'Switch the translator to “Data 360 with the MCE connector”. That target uses the field names from Salesforce’s Data 360 DMO reference, such as Engagement Publication and Is Test Send, which differ from a Marketing Cloud Next org.',
  },
];

function noteList(notes: TranslatorNote[]): string {
  const shown = notes.filter((note) => note.kind !== 'check' || !note.text.startsWith('Object and field names were checked'));
  if (!shown.length) return '';
  const label: Record<TranslatorNote['kind'], string> = { mapped: 'Mapped', dropped: 'Dropped', check: 'Check' };
  return `<ul class="notes">${shown
    .map((note) => `<li><span class="badge badge-${note.kind}">${label[note.kind]}</span> ${escapeHtml(note.text)}</li>`)
    .join('')}</ul>`;
}

function stripHeader(sql: string): string {
  return sql
    .split('\n')
    .filter((line) => !line.startsWith('-- Data 360 SQL for') && !line.startsWith('-- Validate object'))
    .join('\n');
}

function renderTranslatorPage(): string {
  const examples = EXAMPLES.map((example) => {
    const result = translateMceSqlToData360(example.mce, 'next');
    return `<section class="card" id="${example.id}" aria-labelledby="${example.id}-h">
      <h2 id="${example.id}-h">${escapeHtml(example.title)}</h2>
      <p class="muted">${escapeHtml(example.why)}</p>
      <div class="pair">
        <div><h3>MCE SQL</h3><pre><code>${escapeHtml(example.mce)}</code></pre></div>
        <div><h3>Marketing Cloud Next SQL</h3><pre><code>${escapeHtml(stripHeader(result.sql))}</code></pre></div>
      </div>
      ${noteList(result.notes)}
      <p class="muted" style="font-size:0.82rem">Ran without errors in a live Marketing Cloud Next org on ${TRANSLATOR_CHECKED_ON}.</p>
    </section>`;
  }).join('\n');

  const changeRows = CHANGES.map(
    (row) =>
      `<tr><td>${escapeHtml(row.mce)}</td><td><code>${escapeHtml(row.next)}</code></td><td>${escapeHtml(row.note)}</td></tr>`,
  ).join('');

  const faq = FAQ.map((item) => `<h3>${escapeHtml(item.q)}</h3><p>${escapeHtml(item.a)}</p>`).join('');

  const body = `
    <style>
      .pair { display: grid; gap: 1rem; grid-template-columns: 1fr; }
      @media (min-width: 900px) { .pair { grid-template-columns: 1fr 1fr; } }
      .pair pre { font-size: 0.75rem; white-space: pre-wrap; word-break: break-word; }
      ul.notes { list-style: none; padding: 0; margin: 0.75rem 0 0; font-size: 0.85rem; }
      ul.notes li { margin: 0.35rem 0; }
      .badge-mapped { background: #ecfdf5; color: #065f46; }
      .badge-check { background: #fffbeb; color: #92400e; }
      .badge-dropped { background: #f1f5f9; color: #334155; }
    </style>
    <article class="card">
      <span class="badge">Data 360 · Marketing Cloud Next</span>
      <h1>Translate SFMC SQL to Data 360 SQL</h1>
      <p class="muted">Paste a Marketing Cloud Engagement (MCE) query that reads data views and get a Marketing Cloud Next version, with every mapped, dropped and to-check item listed. Free, no sign-in, and your SQL never leaves your browser.</p>
      <p class="muted" style="font-size:0.82rem">Object and field names checked in a live Marketing Cloud Next org on ${TRANSLATOR_CHECKED_ON}. Every example below ran there without errors.</p>
      <div class="actions">
        <a class="btn btn-primary" href="/?tr=1" data-track="d360_translator_open" data-from="translator_page">Open the translator</a>
        <a class="btn btn-secondary" href="/data-360/">Data 360 crosswalk</a>
        <a class="btn btn-secondary" href="/views/">Data view reference</a>
      </div>
    </article>
    <section class="card" aria-labelledby="changes-h">
      <h2 id="changes-h">What changes between MCE SQL and Data 360 SQL</h2>
      <div class="table-scroll"><table>
        <thead><tr><th scope="col">In MCE</th><th scope="col">In Marketing Cloud Next</th><th scope="col">Note</th></tr></thead>
        <tbody>${changeRows}</tbody>
      </table></div>
    </section>
    ${examples}
    <section class="card" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
      ${faq}
    </section>
  `;

  return renderStaticPageLayout({
    title: 'SFMC SQL to Data 360 SQL Translator (MCE to MC Next) | DataViews.pro',
    description:
      'Free translator from Marketing Cloud Engagement data view SQL to Data 360 SQL for Marketing Cloud Next, with worked examples checked in a live MC Next org.',
    canonical: TRANSLATOR_PAGE_URL,
    breadcrumbHtml: `<a href="/">${escapeHtml(BRAND_NAME)}</a> → MCE to Data 360 translator`,
    breadcrumbs: [
      { name: BRAND_NAME, url: `${SITE_ORIGIN}/` },
      { name: 'MCE to Data 360 translator', url: TRANSLATOR_PAGE_URL },
    ],
    body,
    includeSchemaDisclaimer: false,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: 'MCE to Data 360 SQL translator',
          url: TRANSLATOR_PAGE_URL,
          applicationCategory: 'DeveloperApplication',
          operatingSystem: 'All',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          isPartOf: { '@type': 'WebSite', name: BRAND_NAME, url: SITE_ORIGIN },
        },
        {
          '@type': 'FAQPage',
          mainEntity: FAQ.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        },
      ],
    },
  });
}

export function generateTranslatorStaticAssets(): string {
  fs.mkdirSync(PUBLIC_TRANSLATOR_DIR, { recursive: true });
  fs.writeFileSync(path.join(PUBLIC_TRANSLATOR_DIR, 'index.html'), renderTranslatorPage(), 'utf8');
  return TRANSLATOR_PAGE_URL;
}

/** For tests and for re-checking the examples in an org. */
export function translatedExamples(): { id: string; sql: string }[] {
  return EXAMPLES.map((example) => ({ id: example.id, sql: translateMceSqlToData360(example.mce, 'next').sql }));
}
