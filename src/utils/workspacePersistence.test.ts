import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  buildWorkspaceSearchParams,
  buildWorkspaceShareUrl,
  hydrateWorkspaceState,
  persistWorkspaceState,
  WORKSPACE_STORAGE_KEYS,
} from './workspacePersistence';
import { encodeShareSql } from './workspaceShareSql.js';

describe('buildWorkspaceShareUrl', () => {
  it('builds an absolute URL with workspace query params', () => {
    const url = buildWorkspaceShareUrl({
      segment: 'core',
      selectedTableNames: ['_Sent', '_Open'],
      showSandbox: true,
      activeTemplateId: null,
      sandboxPreferences: {
        keywordCase: 'upper',
        compactSelect: true,
        limitPast30Days: false,
        filterUniqueEvents: true,
        excludeTestSends: false,
        filterActiveSubscribersOnly: false,
        filterByCampaignJobId: false,
        campaignJobId: '',
        includeTargetDeScaffolding: false,
        isSandboxExpanded: true,
        editorTab: 'live',
      },
    });

    expect(url).toMatch(/^https:\/\/dataviews\.pro\/\?/);
    const params = new URL(url).searchParams;
    expect(params.get('seg')).toBe('core');
    expect(params.get('t')).toBe('_Sent,_Open');
    expect(params.get('sb')).toBe('1');
    expect(params.get('sbe')).toBe('1');
  });

  it('matches buildWorkspaceSearchParams output', () => {
    const snapshot = {
      segment: 'sendlog' as const,
      selectedTableNames: ['SendLog'],
      showSandbox: true,
      activeTemplateId: null,
      sandboxPreferences: {
        keywordCase: 'upper' as const,
        compactSelect: true,
        limitPast30Days: false,
        filterUniqueEvents: true,
        excludeTestSends: false,
        filterActiveSubscribersOnly: false,
        filterByCampaignJobId: false,
        campaignJobId: '',
        includeTargetDeScaffolding: false,
        isSandboxExpanded: false,
        editorTab: 'live' as const,
      },
    };

    const expectedQuery = buildWorkspaceSearchParams(snapshot).toString();
    const url = buildWorkspaceShareUrl(snapshot);
    expect(url.endsWith(`?${expectedQuery}`)).toBe(true);
  });

  it('includes base64url sandbox SQL in share links', () => {
    const sql = 'SELECT SubscriberKey FROM _Sent';
    const encoded = encodeShareSql(sql);
    expect(encoded).toBeTruthy();

    const snapshot = {
      segment: 'core' as const,
      selectedTableNames: ['_Sent'],
      showSandbox: true,
      activeTemplateId: null,
      sandboxSql: sql,
      sandboxPreferences: {
        keywordCase: 'upper' as const,
        compactSelect: true,
        limitPast30Days: false,
        filterUniqueEvents: true,
        excludeTestSends: false,
        filterActiveSubscribersOnly: false,
        filterByCampaignJobId: false,
        campaignJobId: '',
        includeTargetDeScaffolding: false,
        isSandboxExpanded: true,
        editorTab: 'live' as const,
      },
    };

    const params = buildWorkspaceSearchParams(snapshot);
    expect(params.get('q')).toBe(encoded);

    const hydrated = hydrateWorkspaceState(new URLSearchParams(params.toString()));
    expect(hydrated.initialSharedSql).toBe(sql);
    expect(hydrated.showSandbox).toBe(true);
  });
});

describe('hydrateWorkspaceState session restore', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });
    vi.stubGlobal('window', {
      location: { pathname: '/', search: '', origin: 'https://dataviews.pro' },
      history: { replaceState: vi.fn(), state: null },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('restores sandbox SQL from localStorage on a bare URL', () => {
    const sql = 'SELECT SubscriberKey FROM _Sent';
    persistWorkspaceState({
      segment: 'core',
      selectedTableNames: ['_Sent'],
      showSandbox: true,
      activeTemplateId: null,
      sandboxSql: sql,
      sandboxPreferences: {
        keywordCase: 'upper',
        compactSelect: true,
        limitPast30Days: true,
        filterUniqueEvents: true,
        excludeTestSends: true,
        filterActiveSubscribersOnly: false,
        filterByCampaignJobId: false,
        campaignJobId: '',
        includeTargetDeScaffolding: false,
        isSandboxExpanded: true,
        editorTab: 'live',
      },
    });

    const hydrated = hydrateWorkspaceState(new URLSearchParams());
    expect(hydrated.source).toBe('storage');
    expect(hydrated.initialSharedSql).toBe(sql);
    expect(hydrated.selectedTableNames).toEqual(['_Sent']);
    expect(hydrated.showSandbox).toBe(true);
    expect(storage.get(WORKSPACE_STORAGE_KEYS.sandboxSql)).toBeTruthy();
  });
});

describe('a link wins over the last session', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });
    store.set(WORKSPACE_STORAGE_KEYS.tables, '_Job,_Journey');
    store.set(WORKSPACE_STORAGE_KEYS.sandboxSql, encodeShareSql('SELECT JobID FROM _Job')!);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('does not mix saved SQL into a link that only names tables', () => {
    const result = hydrateWorkspaceState(new URLSearchParams('t=_Sent,_Open&sb=1'));
    expect(result.selectedTableNames).toEqual(['_Sent', '_Open']);
    expect(result.initialSharedSql).toBeNull();
    expect(result.activeTemplateId).toBeNull();
  });

  it('opens a core view when the last session was in SendLog', () => {
    store.set(WORKSPACE_STORAGE_KEYS.segment, 'sendlog');
    const result = hydrateWorkspaceState(new URLSearchParams('t=_Sent&sb=1'));
    expect(result.segment).toBe('core');
    expect(result.selectedTableNames).toEqual(['_Sent']);
  });

  it('drops saved builder SQL that filters on a missing EventDate column', () => {
    const broken = '/* Selected: _Subscribers */\nSELECT\n    sub.Status\nFROM\n    _Subscribers AS sub\nWHERE EventDate >= DATEADD(day, -30, GETDATE())';
    store.set(WORKSPACE_STORAGE_KEYS.sandboxSql, encodeShareSql(broken)!);
    expect(hydrateWorkspaceState(new URLSearchParams('')).initialSharedSql).toBeNull();
    const own = 'SELECT JobID FROM _Open WHERE EventDate >= DATEADD(day, -30, GETDATE())';
    store.set(WORKSPACE_STORAGE_KEYS.sandboxSql, encodeShareSql(own)!);
    expect(hydrateWorkspaceState(new URLSearchParams('')).initialSharedSql).toBe(own);
  });

  it('still restores the last session on the bare home page', () => {
    const result = hydrateWorkspaceState(new URLSearchParams(''));
    expect(result.selectedTableNames).toEqual(['_Job', '_Journey']);
    expect(result.initialSharedSql).toBe('SELECT JobID FROM _Job');
  });
});
