export type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  highlights: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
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
export const WHATS_NEW_VERSION = '1.2';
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
