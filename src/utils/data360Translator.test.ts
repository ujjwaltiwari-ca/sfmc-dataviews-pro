import { describe, expect, it } from 'vitest';
import { translateMceSqlToData360 } from './data360Translator';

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
