import { describe, expect, it } from 'vitest';
import { getSeoSchemaTables } from '../utils/seoStatic';
import { DATA360_CROSSWALK, getCrosswalk } from './data360Crosswalk';

describe('Data 360 crosswalk', () => {
  const tables = getSeoSchemaTables();

  it('covers every data view on the site', () => {
    const missing = tables.filter((table) => !getCrosswalk(table.name, table.category));
    expect(missing.map((table) => table.name)).toEqual([]);
  });

  it('only names MCE fields that exist on the data view', () => {
    const byName = new Map(tables.map((table) => [table.name, table]));
    for (const entry of DATA360_CROSSWALK) {
      const table = byName.get(entry.view);
      expect(table, entry.view).toBeDefined();
      for (const mapping of entry.fields ?? []) {
        const first = mapping.mce.split(/[ /]/)[0];
        if (first.includes('.') || first === '') continue; // cross-view references like _Job.EmailID
        const names = table!.fields.map((field) => field.name);
        expect(names, `${entry.view}.${first}`).toContain(first);
      }
    }
  });

  it('gives every bundle-mapped view at least one DMO', () => {
    for (const entry of DATA360_CROSSWALK.filter((item) => item.status === 'bundle')) {
      expect(entry.dmos.length, entry.view).toBeGreaterThan(0);
    }
  });

  it('ignores the Ent. prefix', () => {
    expect(getCrosswalk('Ent._Sent')?.view).toBe('_Sent');
  });
});
