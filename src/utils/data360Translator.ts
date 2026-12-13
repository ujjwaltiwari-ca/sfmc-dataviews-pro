/**
 * MCE (Marketing Cloud Engagement) SQL → Data 360 SQL sketch.
 *
 * This is a guided rewrite, not a compiler. It swaps data views for the Data 360 objects
 * (DMOs) they land in, renames the columns that have a known mapping, rewrites the T-SQL
 * functions that have a direct ANSI equivalent, and lists everything it could not carry
 * over so the person knows exactly what to check in their own org.
 */

import { sfmcDataViews } from '../data/sfmcSchema';
import { tableToAlias } from './sqlGenerator';

/**
 * Which Data 360 data model to translate to.
 * - next: Marketing Cloud Next (Marketing on Core). Names checked in a live MC Next org.
 * - bundle: Data 360 fed by the Marketing Cloud Engagement connector starter bundle.
 *   Names come from Salesforce's DMO reference.
 */
export type TranslatorTarget = 'next' | 'bundle';

export const TRANSLATOR_TARGET_LABEL: Record<TranslatorTarget, string> = {
  next: 'Marketing Cloud Next',
  bundle: 'Data 360 with the MCE connector',
};

export type TranslatorNoteKind = 'mapped' | 'check' | 'dropped';

export interface TranslatorNote {
  kind: TranslatorNoteKind;
  text: string;
}

export interface TranslatorTableMapping {
  view: string;
  alias: string;
  dmo: string | null;
  label: string;
  actionFilter?: string;
}

export interface TranslatorResult {
  sql: string;
  tables: TranslatorTableMapping[];
  notes: TranslatorNote[];
  /** True when the input referenced no data view the translator knows. */
  isEmpty: boolean;
}

type ColumnMap = Record<string, { to: string; note?: string }>;

interface ViewTarget {
  dmo: string;
  label: string;
  /** Engagement Channel Action value for event views that share one DMO. */
  action?: string;
  /** Extra predicate on the same alias (for example the send status). */
  extraFilter?: string;
  columns: ColumnMap;
}

const ACTION_FIELD = 'ssot__EngagementChannelActionId__c';
const TEST_SEND_FIELD = 'ssot__IsTestSend__c';

const EMAIL_EVENT_COLUMNS: ColumnMap = {
  SubscriberKey: { to: 'ssot__IndividualId__c' },
  SubscriberID: {
    to: 'ssot__IndividualId__c',
    note: 'SubscriberID has no Data 360 equivalent; it was replaced by the Individual ID.',
  },
  EventDate: { to: 'ssot__EngagementDateTm__c' },
  JobID: {
    to: 'ssot__EngagementPublicationId__c',
    note: 'JobID became the Engagement Publication ID. Check the values match your sends before you rely on it in joins.',
  },
  TriggererSendDefinitionObjectID: {
    to: 'ssot__MarketJourneyActivityId__c',
    note: 'Journey attribution moves to the Market Journey Activity reference on the engagement row.',
  },
};

const EMAIL_ENGAGEMENT_DMO = 'ssot__EmailEngagement__dlm';
const MESSAGE_ENGAGEMENT_DMO = 'ssot__MessageEngagement__dlm';

const BUNDLE_TARGETS: Record<string, ViewTarget> = {
  _Sent: { dmo: EMAIL_ENGAGEMENT_DMO, label: 'Email Engagement (send)', action: 'Send', columns: EMAIL_EVENT_COLUMNS },
  _Open: { dmo: EMAIL_ENGAGEMENT_DMO, label: 'Email Engagement (open)', action: 'Open', columns: EMAIL_EVENT_COLUMNS },
  _Click: {
    dmo: EMAIL_ENGAGEMENT_DMO,
    label: 'Email Engagement (click)',
    action: 'Click',
    columns: {
      ...EMAIL_EVENT_COLUMNS,
      URL: { to: 'ssot__LinkURL__c', note: 'Link URL is on the DMO but not in the starter bundle mapping. Map it in your data stream.' },
      LinkName: { to: 'ssot__LinkName__c', note: 'Link Name is on the DMO but not in the starter bundle mapping. Map it in your data stream.' },
    },
  },
  _Bounce: {
    dmo: EMAIL_ENGAGEMENT_DMO,
    label: 'Email Engagement (bounce)',
    action: 'Bounce',
    columns: {
      ...EMAIL_EVENT_COLUMNS,
      BounceType: { to: 'ssot__EmailBounceType__c', note: 'The bundle puts bounce type on a related Engagement Topic. The Email Bounce Type field on the row needs a custom mapping.' },
      BounceCategory: { to: 'ssot__EmailBounceType__c', note: 'Bounce category and type collapse into Email Bounce Type. Check the values in your org.' },
      SMTPBounceReason: { to: 'ssot__BounceReasonText__c', note: 'Bounce Reason Text needs a custom mapping.' },
    },
  },
  _Unsubscribe: { dmo: EMAIL_ENGAGEMENT_DMO, label: 'Email Engagement (opt-out)', action: 'Opt Out', columns: EMAIL_EVENT_COLUMNS },
  _Complaint: { dmo: EMAIL_ENGAGEMENT_DMO, label: 'Email Engagement (complaint)', action: 'Complaint', columns: EMAIL_EVENT_COLUMNS },
  _Job: {
    dmo: 'ssot__EmailPublication__dlm',
    label: 'Email Publication',
    columns: {
      JobID: { to: 'ssot__Id__c' },
    },
  },
  _Subscribers: {
    dmo: 'ssot__Individual__dlm',
    label: 'Individual',
    columns: {
      SubscriberKey: { to: 'ssot__Id__c' },
      SubscriberID: { to: 'ssot__Id__c', note: 'SubscriberID has no Data 360 equivalent; it was replaced by the Individual ID.' },
    },
  },
  _Journey: {
    dmo: 'ssot__MarketingJourney__dlm',
    label: 'Marketing Journey',
    columns: {
      VersionID: { to: 'ssot__Id__c', note: 'One Marketing Journey row per journey version.' },
      JourneyName: { to: 'ssot__Name__c' },
    },
  },
  _JourneyActivity: {
    dmo: 'ssot__MarketJourneyActivity__dlm',
    label: 'Market Journey Activity',
    columns: {
      JourneyActivityObjectID: {
        to: 'ssot__Id__c',
        note: 'Email Engagement rows point at this ID, which replaces the TriggererSendDefinitionObjectID join.',
      },
    },
  },
  _SMSMessageTracking: {
    dmo: MESSAGE_ENGAGEMENT_DMO,
    label: 'Message Engagement (SMS)',
    columns: {
      SubscriberKey: { to: 'ssot__IndividualId__c' },
      ActionDateTime: { to: 'ssot__EngagementDateTm__c', note: 'Delivery and send times both become the engagement date. Filter by action to tell them apart.' },
      CreateDateTime: { to: 'ssot__EngagementDateTm__c' },
    },
  },
  _MobileAddress: { dmo: 'ssot__ContactPointPhone__dlm', label: 'Contact Point Phone', columns: {} },
  _PushAddress: { dmo: 'ssot__ContactPointApp__dlm', label: 'Contact Point App', columns: {} },
};

const NEXT_EMAIL_COLUMNS: ColumnMap = {
  SubscriberKey: { to: 'ssot__IndividualId__c' },
  SubscriberID: {
    to: 'ssot__IndividualId__c',
    note: 'SubscriberID has no Data 360 equivalent; it was replaced by the Individual ID.',
  },
  EventDate: { to: 'ssot__EngagementDateTm__c' },
  JobID: {
    to: 'ssot__BulkEmailMessageId__c',
    note: 'JobID became the Bulk Email Message ID: in MC Next each email send is a Bulk Email Message.',
  },
  TriggererSendDefinitionObjectID: {
    to: 'ssot__FlowElementRunId__c',
    note: 'Journeys are flows in MC Next. Engagement rows point at a Flow Element Run; join ssot__FlowElementRun__dlm to reach the flow element.',
  },
};

const NEXT_TARGETS: Record<string, ViewTarget> = {
  _Sent: {
    dmo: EMAIL_ENGAGEMENT_DMO,
    label: 'Email Engagement (send)',
    action: 'SEND_STATUS',
    extraFilter: "ssot__EmailRecipientSendStatus__c = 'SENT'",
    columns: NEXT_EMAIL_COLUMNS,
  },
  _Open: { dmo: EMAIL_ENGAGEMENT_DMO, label: 'Email Engagement (open)', action: 'OPEN', columns: NEXT_EMAIL_COLUMNS },
  _Click: {
    dmo: EMAIL_ENGAGEMENT_DMO,
    label: 'Email Engagement (click)',
    action: 'CLICK',
    columns: {
      ...NEXT_EMAIL_COLUMNS,
      URL: { to: 'ssot__LinkURL__c' },
      LinkName: { to: 'ssot__LinkName__c' },
    },
  },
  _Bounce: {
    dmo: EMAIL_ENGAGEMENT_DMO,
    label: 'Email Engagement (bounce)',
    action: 'BOUNCE',
    columns: {
      ...NEXT_EMAIL_COLUMNS,
      BounceType: { to: 'ssot__EmailBounceType__c' },
      BounceCategory: { to: 'ssot__EmailBounceType__c', note: 'Bounce category and type collapse into Email Bounce Type. Check the values in your org.' },
      SMTPBounceReason: { to: 'ssot__BounceReasonText__c' },
    },
  },
  _Unsubscribe: {
    dmo: EMAIL_ENGAGEMENT_DMO,
    label: 'Email Engagement (unsubscribe)',
    action: 'UNSUBSCRIBE',
    columns: NEXT_EMAIL_COLUMNS,
  },
  _Complaint: {
    dmo: EMAIL_ENGAGEMENT_DMO,
    label: 'Email Engagement (complaint)',
    action: 'COMPLAINT',
    columns: NEXT_EMAIL_COLUMNS,
  },
  _Job: {
    dmo: 'ssot__BulkEmailMessage__dlm',
    label: 'Bulk Email Message',
    columns: {
      JobID: { to: 'ssot__Id__c' },
      EmailName: { to: 'ssot__Name__c' },
      EmailSubject: { to: 'ssot__Subject__c' },
      FromName: { to: 'ssot__FromName__c' },
      FromEmail: { to: 'ssot__FromAddress__c' },
      SchedTime: { to: 'ssot__ScheduledDate__c' },
    },
  },
  _Subscribers: {
    dmo: 'ssot__Individual__dlm',
    label: 'Individual',
    columns: {
      SubscriberKey: { to: 'ssot__Id__c' },
      SubscriberID: { to: 'ssot__Id__c', note: 'SubscriberID has no Data 360 equivalent; it was replaced by the Individual ID.' },
    },
  },
  _Journey: {
    dmo: 'ssot__Flow__dlm',
    label: 'Flow',
    columns: {
      JourneyID: { to: 'ssot__Id__c', note: 'Journeys are flows in MC Next. Versions live on Flow Version.' },
      JourneyName: { to: 'ssot__Name__c' },
    },
  },
  _JourneyActivity: {
    dmo: 'ssot__FlowElement__dlm',
    label: 'Flow Element',
    columns: {
      ActivityID: { to: 'ssot__Id__c', note: 'Journey activities are flow elements in MC Next.' },
      ActivityName: { to: 'ssot__Name__c' },
      VersionID: { to: 'ssot__FlowVersionId__c' },
    },
  },
  _SMSMessageTracking: {
    dmo: MESSAGE_ENGAGEMENT_DMO,
    label: 'Message Engagement (SMS)',
    columns: {
      SubscriberKey: { to: 'ssot__IndividualId__c' },
      ActionDateTime: { to: 'ssot__EngagementDateTm__c', note: 'Delivery and send times both become the engagement date. Filter by action to tell them apart.' },
      CreateDateTime: { to: 'ssot__EngagementDateTm__c' },
      MessageText: { to: 'ssot__MessageText__c' },
      KeywordID: { to: 'ssot__KeywordText__c', note: 'MC Next keeps the keyword text, not the MCE keyword ID.' },
    },
  },
  _MobileAddress: {
    dmo: 'ssot__ContactPointPhone__dlm',
    label: 'Contact Point Phone',
    columns: {
      _MobileNumber: { to: 'ssot__FormattedE164PhoneNumber__c', note: 'E.164 numbers start with +, MCE numbers do not. Normalise before you compare.' },
      _ContactID: { to: 'ssot__PartyId__c' },
    },
  },
  _PushAddress: { dmo: 'ssot__ContactPointApp__dlm', label: 'Contact Point App', columns: {} },
};

/** Why common MCE columns have no Data 360 field, and what to do instead. */
const UNMAPPED_COLUMN_ADVICE: Record<string, string> = {
  IsUnique:
    'IsUnique has no default mapping. Add an Is Unique mapping to the open and click streams, or keep the first event per person and send with ROW_NUMBER().',
  ListID: 'Data 360 has no publication lists, so ListID has no equivalent.',
  BatchID: 'BatchID has no Data 360 equivalent.',
  AccountID: 'AccountID (the MID) has no field on engagement rows. Use data spaces if you need to separate business units.',
  OYBAccountID: 'OYBAccountID (the child MID) has no field on engagement rows. Use data spaces if you need to separate business units.',
  TriggeredSendCustomerKey:
    'Triggered sends become journey or flow sends in MC Next. Use the Market Journey Activity reference instead.',
  EmailAddress:
    'Email address lives on Contact Point Email (ssot__ContactPointEmail__dlm, field ssot__EmailAddress__c). Join it on ssot__PartyId__c = the Individual ID.',
  Status:
    'Subscriber status is not in the published mapping. Decide how consent and deliverability status are modelled first.',
  JourneyActivityObjectID:
    'In MC Next, engagement rows point at a Flow Element Run, not a flow element. Join ssot__FlowElementRun__dlm on ssot__Id__c = ssot__FlowElementRunId__c, then use its ssot__FlowElementId__c.',
  Domain: 'Domain is not in the published mapping for engagement rows. Add a custom mapping if you need it.',
  SMTPCode: 'SMTP codes are not in the published mapping. Bounce Reason Text can carry the reason with a custom mapping.',
};

function adviceFor(column: string): string {
  const key = Object.keys(UNMAPPED_COLUMN_ADVICE).find((name) => name.toLowerCase() === column.toLowerCase());
  return key ? UNMAPPED_COLUMN_ADVICE[key] : 'no known Data 360 field. Map it in your data stream or remove it.';
}

/** Views with no Data 360 object; the translator keeps them and says why. */
const NO_EQUIVALENT: Record<string, string> = {
  _ListSubscribers: 'Lists become segments in Data 360. Rebuild list membership as a segment.',
  _BusinessUnitUnsubscribes: 'Business unit opt-outs need a custom stream or a consent model.',
  _EnterpriseAttribute: 'Profile attributes come in through a custom data stream.',
  _AutomationInstance: 'Automation run history is operational and does not move to Data 360.',
  _AutomationActivityInstance: 'Automation run history is operational and does not move to Data 360.',
  _PushTag: 'Push tags need a custom data stream.',
};

// ---------------------------------------------------------------------------
// Masking: keep string literals and comments out of every rewrite.
// ---------------------------------------------------------------------------

const MASK = '\uE000';

function maskLiterals(sql: string): { text: string; saved: string[] } {
  const saved: string[] = [];
  const text = sql.replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (match) => {
    saved.push(match);
    return `${MASK}${saved.length - 1}${MASK}`;
  });
  return { text, saved };
}

function unmask(text: string, saved: string[]): string {
  return text.replace(new RegExp(`${MASK}(\\d+)${MASK}`, 'g'), (_, index) => saved[Number(index)]);
}

/** Index of the parenthesis that closes the one at `open`, or -1. */
function matchParen(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Splits on top-level commas. */
function splitArgs(inner: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (ch === ',' && depth === 0) {
      args.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  args.push(inner.slice(start).trim());
  return args;
}

/** Rewrites every call to `name(...)` with `rewrite`, innermost calls included. */
function rewriteCalls(text: string, name: string, rewrite: (args: string[]) => string | null): string {
  const pattern = new RegExp(`\\b${name}\\s*\\(`, 'i');
  let cursor = 0;
  let out = text;
  for (;;) {
    const slice = out.slice(cursor);
    const match = pattern.exec(slice);
    if (!match) return out;
    const start = cursor + match.index;
    const open = start + match[0].length - 1;
    const close = matchParen(out, open);
    if (close === -1) return out;
    const inner = rewriteCalls(out.slice(open + 1, close), name, rewrite);
    const replacement = rewrite(splitArgs(inner));
    if (replacement === null) {
      out = `${out.slice(0, open + 1)}${inner}${out.slice(close)}`;
      cursor = open + 1;
      continue;
    }
    out = `${out.slice(0, start)}${replacement}${out.slice(close + 1)}`;
    cursor = start + replacement.length;
  }
}

const INTERVAL_UNITS: Record<string, string> = {
  day: 'DAY', dd: 'DAY', d: 'DAY',
  hour: 'HOUR', hh: 'HOUR',
  minute: 'MINUTE', mi: 'MINUTE', n: 'MINUTE',
  second: 'SECOND', ss: 'SECOND', s: 'SECOND',
  month: 'MONTH', mm: 'MONTH', m: 'MONTH',
  year: 'YEAR', yy: 'YEAR', yyyy: 'YEAR',
  week: 'WEEK', wk: 'WEEK', ww: 'WEEK',
};

const CLAUSE_END = /\b(?:LEFT\s+(?:OUTER\s+)?JOIN|RIGHT\s+(?:OUTER\s+)?JOIN|FULL\s+(?:OUTER\s+)?JOIN|INNER\s+JOIN|CROSS\s+JOIN|JOIN|WHERE|GROUP\s+BY|ORDER\s+BY|HAVING|UNION|LIMIT)\b/i;

const RESERVED_AFTER_TABLE = new Set([
  'ON', 'WHERE', 'LEFT', 'RIGHT', 'INNER', 'FULL', 'CROSS', 'JOIN', 'GROUP', 'ORDER', 'HAVING', 'UNION', 'WITH', 'OUTER',
]);

function pushNote(notes: TranslatorNote[], kind: TranslatorNoteKind, text: string): void {
  if (!notes.some((note) => note.kind === kind && note.text === text)) {
    notes.push({ kind, text });
  }
}

/** Finds the end of the query block that contains `from` (its closing paren or end of text). */
function blockEnd(sql: string, from: number): number {
  let depth = 0;
  for (let i = from; i < sql.length; i += 1) {
    if (sql[i] === '(') depth += 1;
    else if (sql[i] === ')') {
      if (depth === 0) return i;
      depth -= 1;
    }
  }
  return sql.length;
}

/** Index of the first top-level match of `pattern` between `from` and `to`, or -1. */
function topLevelSearch(sql: string, pattern: RegExp, from: number, to: number): { index: number; length: number } {
  let depth = 0;
  for (let i = from; i < to; i += 1) {
    const ch = sql[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (depth === 0) {
      const m = pattern.exec(sql.slice(i, to));
      if (m && m.index === 0 && (i === 0 || !/\w/.test(sql[i - 1]))) {
        return { index: i, length: m[0].length };
      }
    }
  }
  return { index: -1, length: 0 };
}

/** Adds a predicate to the WHERE clause of the query block that starts at `after`. */
function insertWherePredicate(sql: string, after: number, predicate: string): string {
  const end = blockEnd(sql, after);
  const where = topLevelSearch(sql, /^WHERE\b\s*/i, after, end);
  if (where.index !== -1) {
    const at = where.index + where.length;
    const lineStart = sql.lastIndexOf('\n', where.index) + 1;
    const indent = sql.slice(lineStart, where.index).match(/^\s*/)?.[0] ?? '';
    return `${sql.slice(0, at)}${predicate}\n${indent}  AND ${sql.slice(at)}`;
  }
  const tail = topLevelSearch(sql, /^(?:GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT)\b/i, after, end);
  const at = tail.index === -1 ? end : tail.index;
  const before = sql.slice(0, at).replace(/\s+$/, '');
  const indent = end < sql.length ? '    ' : '';
  return `${before}\n${indent}WHERE ${predicate}\n${indent}${sql.slice(at).replace(/^\s+/, '')}`.replace(/\n\s*$/, '');
}

export function translateMceSqlToData360(input: string, target: TranslatorTarget = 'next'): TranslatorResult {
  const VIEW_TARGETS = target === 'next' ? NEXT_TARGETS : BUNDLE_TARGETS;
  const notes: TranslatorNote[] = [];
  const { text: masked, saved } = maskLiterals(input);
  let sql = masked;

  // Housekeeping that has no meaning in Data 360.
  sql = sql.replace(/\s+WITH\s*\(\s*NOLOCK\s*\)/gi, () => {
    pushNote(notes, 'dropped', 'Removed WITH (NOLOCK) table hints.');
    return '';
  });
  sql = sql.replace(/\bEnt\s*\.\s*(\[?_\w+\]?)/gi, (_, view: string) => {
    pushNote(notes, 'dropped', 'Removed the Ent. prefix. Data 360 has no parent and child business unit split for data views.');
    return view;
  });
  sql = sql.replace(/\[([^\]\n]+)\]/g, '"$1"');

  // Test-send exclusion through _Job becomes a flag (bundle) or the send status (MC Next).
  sql = sql.replace(
    /(\s+AND\s+)?EXISTS\s*\(\s*SELECT\s+1\s+FROM\s+"?_Job"?\s+(\w+)\s+WHERE\s+\2\.JobID\s*=\s*(\w+)\.JobID\s+AND\s+(?:ISNULL\s*\(\s*)?\2\.Category(?:\s*,\s*\uE000\d+\uE000\s*\))?\s*(?:!=|<>)\s*\uE000\d+\uE000\s*\)/gi,
    (_m, leadingAnd: string | undefined, _job: string, sentAlias: string) => {
      if (target === 'next') {
        pushNote(notes, 'mapped', "Removed the _Job test-send filter. In MC Next, test sends have their own send status (TEST_SENT), so the SENT filter already leaves them out.");
        return leadingAnd ? '' : '1 = 1';
      }
      pushNote(notes, 'mapped', 'The _Job test-send filter became a check on Is Test Send, which Data 360 keeps on each engagement row.');
      pushNote(notes, 'check', 'Is Test Send is a text field. Check the values your data stream writes (for example true or 1).');
      return `${leadingAnd ?? ''}(${sentAlias}.${TEST_SEND_FIELD} IS NULL OR LOWER(${sentAlias}.${TEST_SEND_FIELD}) NOT IN ('true', '1'))`;
    },
  );

  // Find every data view and its alias.
  const tables: TranslatorTableMapping[] = [];
  const aliasToView = new Map<string, string>();
  sql = sql.replace(
    /\b(FROM|JOIN)(\s+)"?(_[A-Za-z]\w*)"?(?:(\s+)(?:AS\s+)?([A-Za-z]\w*))?/gi,
    (match, keyword: string, gap: string, rawView: string, aliasGap: string | undefined, rawAlias: string | undefined) => {
      const viewName = Object.keys(VIEW_TARGETS).concat(Object.keys(NO_EQUIVALENT)).find(
        (name) => name.toLowerCase() === rawView.toLowerCase(),
      ) ?? rawView;
      const hasAlias = rawAlias && !RESERVED_AFTER_TABLE.has(rawAlias.toUpperCase());
      const alias = hasAlias ? rawAlias! : tableToAlias(viewName);
      const viewTarget = VIEW_TARGETS[viewName];
      aliasToView.set(alias.toLowerCase(), viewName);
      if (!hasAlias) aliasToView.set(viewName.toLowerCase(), viewName);
      const trailing = rawAlias && !hasAlias ? `${aliasGap}${rawAlias}` : '';
      if (viewTarget) {
        tables.push({
          view: viewName,
          alias,
          dmo: viewTarget.dmo,
          label: viewTarget.label,
          actionFilter: viewTarget.action
            ? `${alias}.${ACTION_FIELD} = '${viewTarget.action}'${viewTarget.extraFilter ? ` AND ${alias}.${viewTarget.extraFilter}` : ''}`
            : undefined,
        });
        return `${keyword}${gap}${viewTarget.dmo} ${alias}${trailing}`;
      }
      tables.push({ view: viewName, alias, dmo: null, label: 'No Data 360 equivalent' });
      pushNote(
        notes,
        'check',
        `${viewName}: ${NO_EQUIVALENT[viewName] ?? 'not mapped by the translator. See the crosswalk for where it lands.'}`,
      );
      return match;
    },
  );

  // Data extensions become custom data model objects once they are ingested.
  sql = sql.replace(
    /\b(FROM|JOIN)(\s+)("[^"]+"|(?!ssot__)[A-Za-z][\w.]*)/gi,
    (match, keyword: string, gap: string, raw: string) => {
      const name = raw.replace(/"/g, '');
      if (/^ssot__/i.test(name) || /^(SELECT|LATERAL|UNNEST)$/i.test(name) || /__dlm$/i.test(name)) return match;
      const apiName = `${name.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}__dlm`;
      pushNote(
        notes,
        'check',
        `${name} looks like a data extension. Bring it into Data 360 as a data stream and map it to a data model object; ${apiName} is a placeholder for that object's API name, and its field names will end in __c.`,
      );
      return `${keyword}${gap}${apiName}`;
    },
  );

  const isEmpty = tables.length === 0;
  if (isEmpty) {
    return {
      sql: '-- Paste an MCE query that reads one or more data views (for example _Sent or _Open).',
      tables,
      notes,
      isEmpty,
    };
  }

  const columnTarget = (alias: string, column: string): { to: string; note?: string } | null | undefined => {
    const view = aliasToView.get(alias.toLowerCase());
    if (!view) return undefined; // not a data view alias: leave it alone
    const viewTarget = VIEW_TARGETS[view];
    if (!viewTarget) return undefined;
    const key = Object.keys(viewTarget.columns).find((name) => name.toLowerCase() === column.toLowerCase());
    return key ? viewTarget.columns[key] : null;
  };

  // Join conditions: map each predicate, drop the ones that have no equivalent.
  sql = sql.replace(/\bON\b([\s\S]*?)(?=\bON\b|$)/gi, (whole, rest: string) => {
    const end = rest.search(CLAUSE_END);
    const condition = end === -1 ? rest : rest.slice(0, end);
    const tail = end === -1 ? '' : rest.slice(end);
    if (/\bOR\b/i.test(condition)) return whole;
    const trailingSpace = condition.match(/\s*$/)?.[0] ?? '';
    const kept: string[] = [];
    for (const predicate of condition.trim().split(/\s+AND\s+/i)) {
      const eq = predicate.match(/^(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)$/);
      if (!eq) {
        kept.push(predicate);
        continue;
      }
      const left = columnTarget(eq[1], eq[2]);
      const right = columnTarget(eq[3], eq[4]);
      if (left === null || right === null) {
        pushNote(notes, 'dropped', `Dropped the join condition ${predicate}: ${left === null ? eq[2] : eq[4]} has no Data 360 equivalent.`);
        continue;
      }
      const mapped = `${eq[1]}.${left ? left.to : eq[2]} = ${eq[3]}.${right ? right.to : eq[4]}`;
      if (!kept.includes(mapped)) kept.push(mapped);
    }
    if (kept.length === 0) {
      kept.push('1 = 1');
      pushNote(notes, 'check', 'A join lost all of its conditions. Decide how those objects relate in your data model.');
    }
    return `ON ${kept.join('\n    AND ')}${trailingSpace}${tail}`;
  });

  // Every remaining alias.Column reference.
  sql = sql.replace(/\b([A-Za-z]\w*)\.("?)([A-Za-z_]\w*)\2/g, (match, alias: string, _q: string, column: string) => {
    if (column.startsWith('ssot__')) return match;
    const viewTarget = columnTarget(alias, column);
    if (viewTarget === undefined) return match;
    if (viewTarget === null) {
      pushNote(
        notes,
        'check',
        `${aliasToView.get(alias.toLowerCase())}.${column}: ${adviceFor(column)}`,
      );
      return `${alias}.${column} /* no Data 360 field */`;
    }
    if (viewTarget.note) pushNote(notes, 'mapped', viewTarget.note);
    return `${alias}.${viewTarget.to}`;
  });

  // Unqualified columns, only when one data view is in play.
  const mappedTables = tables.filter((table) => table.dmo);
  if (mappedTables.length === 1) {
    const only = mappedTables[0];
    const viewTarget = VIEW_TARGETS[only.view];
    for (const [column, map] of Object.entries(viewTarget.columns)) {
      sql = sql.replace(new RegExp(`(?<![.\\w"])${column}(?![\\w"])`, 'g'), (match, offset: number, full: string) => {
        const before = full.slice(Math.max(0, offset - 4), offset);
        if (/AS\s+$/i.test(before)) return match;
        if (map.note) pushNote(notes, 'mapped', map.note);
        return map.to;
      });
    }
  }

  if (mappedTables.length === 1) {
    const only = mappedTables[0];
    const schema = sfmcDataViews.find((table) => table.name === only.view);
    const mapped = new Set(Object.keys(VIEW_TARGETS[only.view].columns).map((name) => name.toLowerCase()));
    for (const field of schema?.fields ?? []) {
      if (mapped.has(field.name.toLowerCase())) continue;
      const bare = new RegExp(`(?<![.\\w"])${field.name}(?![\\w"])`, 'g');
      sql = sql.replace(bare, (match, offset: number, full: string) => {
        if (/AS\s+$/i.test(full.slice(Math.max(0, offset - 4), offset))) return match;
        pushNote(
          notes,
          'check',
          `${only.view}.${field.name}: ${adviceFor(field.name)}`,
        );
        return `${match} /* no Data 360 field */`;
      });
    }
  }

  // Event views share one DMO, so each one needs its action filter.
  for (const table of tables) {
    if (!table.actionFilter) continue;
    const joinPattern = new RegExp(`(\\bJOIN\\s+${table.dmo}\\s+${table.alias}\\b[\\s\\S]*?\\bON\\b)([\\s\\S]*?)(?=${CLAUSE_END.source}|\\)|$)`, 'i');
    if (joinPattern.test(sql)) {
      sql = sql.replace(joinPattern, (_m, head: string, condition: string) => {
        const trailing = condition.match(/\s*$/)?.[0] ?? '';
        return `${head}${condition.trimEnd()}\n    AND ${table.actionFilter}${trailing}`;
      });
      continue;
    }
    const fromMatch = new RegExp(`\\bFROM\\s+${table.dmo}\\s+${table.alias}\\b`, 'i').exec(sql);
    if (fromMatch) {
      sql = insertWherePredicate(sql, fromMatch.index + fromMatch[0].length, table.actionFilter);
    }
  }
  if (tables.some((table) => table.actionFilter)) {
    pushNote(
      notes,
      'check',
      target === 'next'
        ? "SEND_STATUS, TEST_SENT and OPEN were seen in a live Marketing Cloud Next org; SENT, CLICK, BOUNCE, UNSUBSCRIBE and COMPLAINT follow Salesforce's documentation. Run SELECT DISTINCT on the action field in your org to confirm."
        : "Action values follow the MCE connector bundle ('Send', 'Open'). Run SELECT DISTINCT on the action field in your org to confirm.",
    );
  }

  // T-SQL → ANSI functions.
  sql = sql.replace(/\b(?:GETDATE|GETUTCDATE|SYSDATETIME|CURRENT_TIMESTAMP)\s*\(\s*\)/gi, 'CURRENT_TIMESTAMP');
  sql = rewriteCalls(sql, 'DATEADD', (args) => {
    if (args.length !== 3) return null;
    const unit = INTERVAL_UNITS[args[0].toLowerCase()];
    const amount = Number(args[1]);
    if (!unit || !Number.isFinite(amount)) {
      pushNote(notes, 'check', `Rewrite DATEADD(${args.join(', ')}) by hand: use an INTERVAL.`);
      return null;
    }
    const days = unit === 'WEEK' ? Math.abs(amount) * 7 : Math.abs(amount);
    const intervalUnit = unit === 'WEEK' ? 'DAY' : unit;
    return `${args[2]} ${amount < 0 ? '-' : '+'} INTERVAL '${days}' ${intervalUnit}`;
  });
  sql = rewriteCalls(sql, 'ISNULL', (args) => (args.length === 2 ? `COALESCE(${args[0]}, ${args[1]})` : null));
  sql = sql.replace(/\bLEN\s*\(/gi, 'LENGTH(');
  sql = rewriteCalls(sql, 'DATEDIFF', (args) => {
    if (args.length !== 3) return null;
    const unit = INTERVAL_UNITS[args[0].toLowerCase()];
    const [, from, to] = args;
    pushNote(notes, 'mapped', 'DATEDIFF became date arithmetic, which Data 360 SQL supports.');
    switch (unit) {
      case 'DAY':
        return `(CAST(${to} AS DATE) - CAST(${from} AS DATE))`;
      case 'WEEK':
        return `((CAST(${to} AS DATE) - CAST(${from} AS DATE)) / 7)`;
      case 'HOUR':
        return `FLOOR(EXTRACT(EPOCH FROM (${to} - ${from})) / 3600)`;
      case 'MINUTE':
        return `FLOOR(EXTRACT(EPOCH FROM (${to} - ${from})) / 60)`;
      case 'SECOND':
        return `FLOOR(EXTRACT(EPOCH FROM (${to} - ${from})))`;
      case 'MONTH':
        return `((EXTRACT(YEAR FROM ${to}) - EXTRACT(YEAR FROM ${from})) * 12 + EXTRACT(MONTH FROM ${to}) - EXTRACT(MONTH FROM ${from}))`;
      case 'YEAR':
        return `(EXTRACT(YEAR FROM ${to}) - EXTRACT(YEAR FROM ${from}))`;
      default:
        pushNote(notes, 'check', `Rewrite DATEDIFF(${args.join(', ')}) by hand with date arithmetic.`);
        return null;
    }
  });
  const DATE_PARTS: Record<string, string> = {
    year: 'YEAR', yy: 'YEAR', yyyy: 'YEAR', month: 'MONTH', mm: 'MONTH', m: 'MONTH', day: 'DAY', dd: 'DAY', d: 'DAY',
    hour: 'HOUR', hh: 'HOUR', minute: 'MINUTE', mi: 'MINUTE', n: 'MINUTE', week: 'WEEK', wk: 'WEEK', ww: 'WEEK',
    weekday: 'DOW', dw: 'DOW', quarter: 'QUARTER', qq: 'QUARTER', q: 'QUARTER', dayofyear: 'DOY', dy: 'DOY',
  };
  sql = rewriteCalls(sql, 'DATEPART', (args) => {
    const part = DATE_PARTS[args[0]?.toLowerCase() ?? ''];
    if (args.length !== 2 || !part) return null;
    if (part === 'DOW') pushNote(notes, 'check', 'DATEPART(weekday) counts from 1 = Sunday; EXTRACT(DOW) counts from 0 = Sunday.');
    return `EXTRACT(${part} FROM ${args[1]})`;
  });
  for (const [fn, part] of [['YEAR', 'YEAR'], ['MONTH', 'MONTH'], ['DAY', 'DAY']] as const) {
    sql = rewriteCalls(sql, fn, (args) => (args.length === 1 ? `EXTRACT(${part} FROM ${args[0]})` : null));
  }
  sql = rewriteCalls(sql, 'CONVERT', (args) => {
    if (args.length < 2) return null;
    const [type, value, style] = args;
    if (style && /^(?:VAR)?CHAR/i.test(type)) {
      const formats: Record<string, string> = {
        '23': 'YYYY-MM-DD',
        '120': 'YYYY-MM-DD HH24:MI:SS',
        '121': 'YYYY-MM-DD HH24:MI:SS.MS',
        '101': 'MM/DD/YYYY',
        '103': 'DD/MM/YYYY',
        '112': 'YYYYMMDD',
      };
      const format = formats[style.trim()];
      if (format) {
        pushNote(notes, 'mapped', 'CONVERT with a date style became TO_CHAR.');
        return `TO_CHAR(${value}, '${format}')`;
      }
      pushNote(notes, 'check', `CONVERT style ${style} has no automatic rewrite. Use TO_CHAR with the format you need.`);
    }
    pushNote(notes, 'mapped', 'CONVERT became CAST.');
    return `CAST(${value} AS ${type})`;
  });
  sql = rewriteCalls(sql, 'IIF', (args) =>
    args.length === 3 ? `CASE WHEN ${args[0]} THEN ${args[1]} ELSE ${args[2]} END` : null,
  );
  sql = rewriteCalls(sql, 'CHARINDEX', (args) =>
    args.length === 2 ? `POSITION(${args[0]} IN ${args[1]})` : null,
  );
  if (/'[^']*'\s*\+|\+\s*'/.test(unmask(sql, saved))) {
    pushNote(notes, 'check', "Text joined with + needs || in Data 360 SQL (for example first || ' ' || last).");
  }

  // TOP n → LIMIT n on the outer query.
  const top = sql.match(/^(\s*(?:[^\S\n]*\uE000\d+\uE000\s*)*SELECT\s+(?:DISTINCT\s+)?)TOP\s*\(?\s*(\d+)\s*\)?\s+/i);
  if (top) {
    sql = sql.replace(top[0], top[1]) .trimEnd() + `\nLIMIT ${top[2]}`;
  }

  // Columns written into a data extension have no meaning here.
  if (/\bINTO\b/i.test(sql)) {
    pushNote(notes, 'check', 'SELECT INTO has no viewTarget in Data 360. Save results as a calculated insight or segment instead.');
  }

  pushNote(
    notes,
    'check',
    target === 'next'
      ? 'Object and field names were checked in a live Marketing Cloud Next org in December 2026. Still run it in Query Editor in your org before you rely on it.'
      : 'Object and field names come from Salesforce’s Data 360 DMO reference. Your connector version may differ, so run it in Query Editor first.',
  );

  const header = `-- Data 360 SQL for ${TRANSLATOR_TARGET_LABEL[target]}, translated from MCE SQL by DataViews.pro.\n-- Validate object, field and value names in your org before you use it.\n`;
  return { sql: header + unmask(sql, saved).trim(), tables, notes, isEmpty };
}
