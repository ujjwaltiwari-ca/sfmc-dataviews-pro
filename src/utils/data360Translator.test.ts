import { describe, expect, it } from 'vitest';
import { translateMceSqlToData360 } from './data360Translator';
import { sfmcQueryTemplates } from '../data/queryTemplates';

const SENT_OPEN = `SELECT s.SubscriberKey, s.EventDate AS SentEventDate, o.EventDate AS OpenEventDate
FROM _Sent AS s
LEFT JOIN _Open AS o
    ON s.JobID = o.JobID
    AND s.ListID = o.ListID
    AND s.BatchID = o.BatchID
    AND s.SubscriberID = o.SubscriberID
WHERE s.EventDate >= DATEADD(day, -30, GETDATE())
  AND EXISTS (SELECT 1 FROM _Job j WHERE j.JobID = s.JobID AND ISNULL(j.Category, '') != 'Test Send Emails')`;

describe('translateMceSqlToData360', () => {
  it('targets Marketing Cloud Next by default, with names checked in a live org', () => {
    const { sql } = translateMceSqlToData360(SENT_OPEN);
    expect(sql).toContain("s.ssot__EngagementChannelActionId__c = 'SEND_STATUS' AND s.ssot__EmailRecipientSendStatus__c = 'SENT'");
    expect(sql).toContain("o.ssot__EngagementChannelActionId__c = 'OPEN'");
    expect(sql).toContain('s.ssot__BulkEmailMessageId__c = o.ssot__BulkEmailMessageId__c');
    expect(sql).not.toMatch(/_Job|IsTestSend|EngagementPublication|1 = 1/);
  });

  it('turns _Sent + _Open into a self-join of Email Engagement with action filters (connector bundle)', () => {
    const { sql, tables } = translateMceSqlToData360(SENT_OPEN, 'bundle');
    expect(tables.map((t) => t.dmo)).toEqual(['ssot__EmailEngagement__dlm', 'ssot__EmailEngagement__dlm']);
    expect(sql).toContain("o.ssot__EngagementChannelActionId__c = 'Open'");
    expect(sql).toContain("WHERE s.ssot__EngagementChannelActionId__c = 'Send'");
    expect(sql).toContain('s.ssot__EngagementPublicationId__c = o.ssot__EngagementPublicationId__c');
    expect(sql).not.toContain('ListID');
    expect(sql).toContain("CURRENT_TIMESTAMP - INTERVAL '30' DAY");
    expect(sql).toContain("LOWER(s.ssot__IsTestSend__c) NOT IN ('true', '1')");
    expect(sql).not.toMatch(/_Job|GETDATE|DATEADD/);
  });

  it('keeps string literals untouched and rewrites TOP to LIMIT', () => {
    const { sql } = translateMceSqlToData360(
      "SELECT TOP 10 b.SubscriberKey FROM _Bounce b WHERE b.BounceCategory = 'Hard bounce GETDATE()'",
    );
    expect(sql).toContain("'Hard bounce GETDATE()'");
    expect(sql.trim().endsWith('LIMIT 10')).toBe(true);
    expect(sql).not.toMatch(/\bTOP\b/);
  });

  it('flags views with no Data 360 equivalent', () => {
    const { notes } = translateMceSqlToData360('SELECT l.SubscriberKey FROM _ListSubscribers l');
    expect(notes.some((n) => n.text.includes('segments'))).toBe(true);
  });

  it('returns an empty result for SQL with no data views', () => {
    expect(translateMceSqlToData360('SELECT 1').isEmpty).toBe(true);
  });
});

describe('translator edge cases', () => {
  it('handles lower-case SQL and flags data extensions', () => {
    const r = translateMceSqlToData360(
      'select c.subscriberkey from _click c join [My DE] d on d.SubscriberKey = c.SubscriberKey where c.isunique = 1',
    );
    expect(r.sql).toContain("c.ssot__EngagementChannelActionId__c = 'CLICK'");
    expect(r.notes.some((n) => n.text.startsWith('My DE looks like a data extension'))).toBe(true);
    expect(r.sql).toMatch(/join My_DE__dlm d/i);
    expect(r.notes.some((n) => n.text.includes('ROW_NUMBER'))).toBe(true);
  });
});

describe('T-SQL function rewrites (checked in a live MC Next org)', () => {
  it('rewrites DATEDIFF, DATEPART, CONVERT, IIF and CHARINDEX', () => {
    const { sql } = translateMceSqlToData360(
      "SELECT DATEDIFF(day, s.EventDate, GETDATE()) AS d, DATEDIFF(hour, s.EventDate, GETDATE()) AS h, DATEPART(month, s.EventDate) AS m, CONVERT(VARCHAR(10), s.EventDate, 23) AS t, CONVERT(INT, '5') AS i, IIF(s.EventDate > GETDATE(), 1, 0) AS f, CHARINDEX('@', s.SubscriberKey) AS p FROM _Sent s",
    );
    expect(sql).toContain('(CAST(CURRENT_TIMESTAMP AS DATE) - CAST(s.ssot__EngagementDateTm__c AS DATE)) AS d');
    expect(sql).toContain('FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - s.ssot__EngagementDateTm__c)) / 3600) AS h');
    expect(sql).toContain('EXTRACT(MONTH FROM s.ssot__EngagementDateTm__c) AS m');
    expect(sql).toContain("TO_CHAR(s.ssot__EngagementDateTm__c, 'YYYY-MM-DD') AS t");
    expect(sql).toContain("CAST('5' AS INT) AS i");
    expect(sql).toContain('CASE WHEN s.ssot__EngagementDateTm__c > CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS f');
    expect(sql).toContain("POSITION('@' IN s.ssot__IndividualId__c) AS p");
  });
});

describe('query shapes that used to translate wrongly', () => {
  const flat = (sql: string) => translateMceSqlToData360(sql).sql.replace(/\s+/g, ' ');

  it('applies the action filter to both sides of an OR', () => {
    expect(flat('SELECT s.SubscriberKey FROM _Sent s WHERE s.JobID = 1 OR s.JobID = 2')).toContain(
      "AND (s.ssot__BulkEmailMessageId__c = '1' OR s.ssot__BulkEmailMessageId__c = '2')",
    );
  });

  it('keeps each filter in its own UNION branch', () => {
    const [first, second] = flat('SELECT SubscriberKey FROM _Open UNION ALL SELECT SubscriberKey FROM _Click').split('UNION ALL');
    expect(first).toContain("'OPEN'");
    expect(first).not.toContain("'CLICK'");
    expect(second).toContain("'CLICK'");
    expect(second).not.toContain("'OPEN'");
    expect(second).toContain('SELECT ssot__IndividualId__c');
  });

  it('keeps derived table column names that the outer query reads', () => {
    const sql = flat('SELECT x.SubscriberKey FROM (SELECT o.SubscriberKey FROM _Open o) x');
    expect(sql).toContain('SELECT x.SubscriberKey FROM');
    expect(sql).toContain('o.ssot__IndividualId__c AS SubscriberKey');
  });

  it('reads an alias reused by a derived table as the derived table', () => {
    const sql = flat('SELECT b.EventDate FROM _Subscribers sub LEFT JOIN (SELECT SubscriberKey, EventDate FROM _Bounce) b ON sub.SubscriberKey = b.SubscriberKey');
    expect(sql).toContain('SELECT b.EventDate FROM');
    expect(sql).toContain('ON sub.ssot__Id__c = b.SubscriberKey');
  });

  it('never turns NOT EXISTS on _Job into a false condition', () => {
    const sql = flat("SELECT s.SubscriberKey FROM _Sent s WHERE NOT EXISTS (SELECT 1 FROM _Job j WHERE j.JobID = s.JobID AND j.Category <> 'x')");
    expect(sql).toContain('NOT EXISTS (SELECT 1 FROM ssot__BulkEmailMessage__dlm j');
  });

  it('puts the action filter after a date function in a join, not inside it', () => {
    const sql = flat('SELECT s.JobID FROM _Sent s LEFT JOIN _Open o ON s.JobID = o.JobID AND o.EventDate >= DATEADD(day, -30, GETDATE())');
    expect(sql).toContain("CURRENT_TIMESTAMP - INTERVAL '30' DAY AND o.ssot__EngagementChannelActionId__c = 'OPEN'");
  });

  it('rewrites TOP inside a subquery', () => {
    const sql = flat('SELECT s.SubscriberKey FROM _Sent s WHERE s.JobID IN (SELECT TOP 5 j.JobID FROM _Job j ORDER BY j.SchedTime DESC)');
    expect(sql).not.toMatch(/\bTOP\b/);
    expect(sql).toContain('DESC LIMIT 5)');
  });

  it('maps journey columns and never uses the deprecated keyword field', () => {
    const journey = translateMceSqlToData360("SELECT j.JourneyName, j.VersionNumber FROM _Journey j WHERE j.JourneyStatus = 'Running'", 'bundle').sql;
    expect(journey).toContain("j.ssot__Status__c = 'Running'");
    expect(journey).toContain('j.ssot__VersionNumber__c');
    const sms = translateMceSqlToData360('SELECT t.KeywordID FROM _SMSMessageTracking t', 'bundle').sql;
    expect(sms).toContain('ssot__KeywordText__c');
  });

  it('quotes MCE numbers compared with text IDs and says to replace them', () => {
    const result = translateMceSqlToData360('SELECT s.EventDate FROM _Sent s WHERE s.JobID = 123 AND s.JobID NOT IN (4, 5)');
    expect(result.sql).toContain("= '123'");
    expect(result.sql).toContain("NOT IN ('4', '5')");
    expect(result.notes.some((note) => note.text.startsWith('JobID is compared'))).toBe(true);
  });

  it('warns when a column without an alias is ambiguous', () => {
    const result = translateMceSqlToData360('SELECT EventDate FROM _Sent s JOIN _Open o ON s.JobID = o.JobID');
    expect(result.notes.some((note) => note.text.startsWith('EventDate has no table alias'))).toBe(true);
  });

  it.each(sfmcQueryTemplates.map((template) => [template.id, template.sql] as const))('template %s keeps its shape', (_id, sql) => {
    for (const target of ['next', 'bundle'] as const) {
      const result = translateMceSqlToData360(sql, target);
      if (result.isEmpty) continue;
      expect(result.sql.split('(').length).toBe(result.sql.split(')').length);
      expect(result.sql).not.toMatch(/\bTOP\b|GETDATE|DATEADD|[\uE000\uE001]/);
    }
  });
});
