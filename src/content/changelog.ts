export type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  highlights: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.5',
    date: 'December 2026',
    title: 'Second accuracy review: SQL builder defaults and copy checks',
    highlights: [
      'The 30-day filter is on by default, and it added an EventDate condition to views without that column, such as _Subscribers and _Journey. Marketing Cloud rejected that SQL. If you copied any, copy it again',
      'The filter now uses each view’s own date column, for example CreateDateTime for SMS, and is skipped for views that hold current records',
      'Copy checks now read the SQL in the editor. Before this, they could show a pass for a filter you had removed, or for a join on JobID alone',
      'You can copy a query when one of your tables had to be left out of it',
      'The Data 360 translator warns you when a query looks for a Marketing Cloud JobID, because those numbers do not exist in Data 360',
      'Corrected two notes: journey emails show as EMAILV2, and synced contacts should use the Contact Id as the subscriber key, not the email address',
      'Checked every Data 360 field name against Salesforce’s reference. The SMS keyword now points to KeywordText, because KeywordTxt is deprecated',
    ],
  },
  {
    version: '1.4',
    date: 'December 2026',
    title: 'Accuracy review: corrections to queries and reference notes',
    highlights: [
      'If you copied one of these before 23 December 2026, copy it again: Business Unit Unsubscribes, Global Unsubscribe Audit, Held Status Audit, Automation Success Rate, Recent Automation Failures, and both SMS failure templates',
      'The complaint guide showed a complaint rate of 100% for every send. It now counts everyone who was sent the email',
      'Five guide queries used ORDER BY without TOP, which Marketing Cloud rejects. All fixed',
      'The Ent. option was described the wrong way round. Ent. lets a child business unit read the parent account',
      'Corrected how long Marketing Cloud keeps data for the automation, unsubscribe and SMS views',
      'SendLog now lists the fields in Salesforce’s template, and _SMSMessageTracking has three more columns',
      'Pathfinder no longer builds long or unreliable joins. It tells you when two views do not join',
      'The Data 360 translator now handles OR, UNION, subqueries, and TOP inside subqueries. Before this, some of those came out wrong with no warning, so translate them again',
      'Links to a data view or a shared workspace now open the right tables, even if you had other work open before',
      'Generated SQL has no repeated column names, and unique events now apply to every tracking view in the query',
    ],
  },
  {
    version: '1.3',
    date: 'December 2026',
    title: 'MCE to Data 360 SQL translator',
    highlights: [
      'New translator: paste an MCE query, or send your sandbox query with the Data 360 button, and get a Data 360 SQL sketch with every mapped, dropped and to-check item listed',
      'Two new data views: _MobileSubscription and _ChatMessagingSubscription',
      'Essential columns now means essential: who, which send and when, with join keys shown once',
      'Test-send filters now keep jobs with no category (ISNULL around _Job.Category)',
      'Every /views/ page now lists things to know, joins to other views, ready-made queries and guides',
      'Cards no longer capture the mouse wheel, and the sandbox opens shorter on laptop screens',
      'Fixed clashing table aliases for the MobileConnect, LINE and social views',
    ],
  },
  {
    version: '1.2',
    date: 'December 2026',
    title: 'Data 360 crosswalk',
    highlights: [
      'New Data 360 crosswalk at /data-360/ — where every data view lands in Data 360 and MC Next, based on Salesforce\'s published starter bundle mappings',
      'An "In Data 360 and MC Next" section on every /views/ page: DMO, bundle stream, field mappings, gaps and a Data 360 SQL sketch',
      'Data 360 status on every data view card',
      'Field names re-checked against a live Marketing Cloud account: fixed _PushAddress and _PushTag (underscore-prefixed columns) and removed triggered-send columns from _Unsubscribe, _Complaint and _SurveyResponse',
      'Generated SQL now aliases underscore-prefixed columns (for example _MobileNumber AS MobileNumber) so results can be saved to a data extension',
      'Faster first load: the SQL editor now downloads only when the sandbox opens',
      'Tidier mobile toolbar, and What\'s New no longer opens by itself',
    ],
  },
  {
    version: '1.1',
    date: 'June 2026',
    title: 'Workspace retention & practitioner depth',
    highlights: [
      '28 starter templates with category filters and search — deliverability, engagement, journeys, SMS, and automation',
      '16 SEO practitioner guides at /guides/ — join patterns, Ent._Subscribers, complaints, SMS tracking, and more',
      'Known limitations on every data view card (⚠) — retention, join gotchas, and Query Studio pitfalls',
      'Safe SQL defaults — 30-day lookback, exclude test sends, and unique events enabled when tracking views are selected',
      'Enterprise BU mode — Ent. prefix on system data views for parent-account queries across child BUs',
      'Query history tab, field: search syntax, and expanded card metadata (hidden fields, relation icons)',
    ],
  },
  {
    version: '1.0',
    date: 'June 2026',
    title: 'General Availability',
    highlights: [
      'Interactive schema canvas for 29+ core SFMC Data Views with relationship highlighting',
      'SQL Sandbox with BFS auto-join pathfinding, templates, and Query Studio utilities',
      'Shareable workspace URLs — copy link to preserve table selections and sandbox settings',
      'Comfortable / Compact canvas density toggle for high-resolution screens',
      'Static reference pages at /views/ and practitioner SQL guides at /guides/',
    ],
  },
];

export const WHATS_NEW_STORAGE_KEY = 'sfmc-whats-new-seen';
export const WHATS_NEW_VERSION = '1.3';
export const VISIT_COUNT_STORAGE_KEY = 'sfmc-visit-count';

export function hasSeenWhatsNew(): boolean {
  try {
    return localStorage.getItem(WHATS_NEW_STORAGE_KEY) === WHATS_NEW_VERSION;
  } catch {
    return false;
  }
}

export function markWhatsNewSeen(): void {
  try {
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, WHATS_NEW_VERSION);
  } catch {
    /* ignore */
  }
}

/** Increments the persisted visit counter once per app load. */
export function recordAppVisit(): number {
  try {
    const next = Number.parseInt(localStorage.getItem(VISIT_COUNT_STORAGE_KEY) ?? '0', 10) + 1;
    localStorage.setItem(VISIT_COUNT_STORAGE_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}

/**
 * What's New never opens by itself: it covered the workspace for first-time
 * visitors. The footer badge points returning users to it instead.
 */
export function shouldAutoOpenWhatsNew(): boolean {
  return false;
}
