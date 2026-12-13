import { describe, expect, it } from 'vitest';
import { generateSfmcSql } from './sqlGenerator';

describe('Essential columns mode', () => {
  it('keeps _Sent + _Open to who, which send and when', () => {
    const { sql } = generateSfmcSql(['_Sent', '_Open'], undefined, { compactSelect: true });
    const select = sql.slice(sql.indexOf('SELECT'), sql.indexOf('FROM'));
    expect(select).toContain('s.SubscriberKey');
    expect(select).toContain('s.JobID');
    expect(select).toContain('SentEventDate');
    expect(select).toContain('OpenEventDate');
    expect(select).not.toContain('OYBAccountID');
    expect(select).not.toContain('o.SubscriberKey');
    expect(select.split(',').length).toBeLessThanOrEqual(6);
  });

  it('includes the new mobile subscription views', () => {
    const { sql } = generateSfmcSql(['_ChatMessagingSubscription'], undefined, { compactSelect: true });
    expect(sql).toContain('_OptinStatusID AS OptinStatusID');
  });
});

import { sfmcDataViews } from '../data/sfmcSchema';
import { tableToAlias } from './sqlGenerator';

describe('table aliases', () => {
  it('gives every system data view its own alias', () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const table of sfmcDataViews) {
      const alias = tableToAlias(table.name);
      if (seen.has(alias)) clashes.push(`${seen.get(alias)} / ${table.name} -> ${alias}`);
      seen.set(alias, table.name);
    }
    expect(clashes).toEqual([]);
  });
});
