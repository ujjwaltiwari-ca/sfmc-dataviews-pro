import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { track } from './utils/analytics';
import { Analytics } from '@vercel/analytics/react';
import {
  canvasGridGapClassName,
  canvasGridItemClassName,
  canvasMainMaxWidthClassName,
  CANVAS_DENSITY_STORAGE_KEY,
  readCanvasDensityPreference,
  type CanvasDensity,
} from './constants/canvasDensity';
import {
  CANVAS_VIEW_MODE_STORAGE_KEY,
  readCanvasViewModePreference,
  writeCanvasViewModePreference,
  type CanvasViewMode,
} from './constants/canvasViewMode';
import {
  getDefaultSandboxHeight,
  SANDBOX_COLLAPSED_CHROME_HEIGHT_PX,
  SANDBOX_RESIZE_GUTTER_HEIGHT_PX,
} from './constants/sandboxLayout';
import { FOCUS_CANVAS_SEARCH_EVENT, OPEN_WHATS_NEW_EVENT } from './constants/siteChromeEvents';
import {
  dismissOnboarding,
  isOnboardingDismissed,
  type OnboardingIntent,
} from './constants/onboardingIntents';
import { hasSeenWhatsNew, recordAppVisit, shouldAutoOpenWhatsNew } from './content/changelog';

const SqlGenerator = lazy(() =>
  import('./components/SqlGenerator').then((module) => ({ default: module.SqlGenerator })),
);
import { CanvasHero } from './components/CanvasHero';
import { CommandToolbar } from './components/CommandToolbar';
import { DataViewCard } from './components/DataViewCard';
import { FieldLookupResults } from './components/FieldLookupResults';
import { Header } from './components/Header';
import { SchemaGraph } from './components/SchemaGraph';
import { SiteFooter } from './components/SiteFooter';
import { SessionRestoredBanner } from './components/SessionRestoredBanner';
import { WhatsNewModal } from './components/WhatsNewModal';
import { Data360TranslatorModal } from './components/Data360TranslatorModal';
import { OPEN_TRANSLATOR_EVENT, type OpenTranslatorDetail } from './utils/translatorEvents';
import { WorkspaceOnboarding } from './components/WorkspaceOnboarding';
import type { DataViewField } from './data/sfmcSchema';
import { dedupeTablesByName, getTablesForSegment, type ViewSegmentId } from './data/viewSegments';
import {
  readBuContextPreference,
  writeBuContextPreference,
  type BuContextMode,
} from './constants/buContext';
import {
  isFieldLookupMode,
  parseFieldLookupQuery,
  searchFieldsAcrossTables,
} from './utils/fieldLookup';
import { useWorkspaceState } from './hooks/useWorkspaceState';
import { useQuerySlots } from './hooks/useQuerySlots';
import {
  buildWorkspaceShareUrl,
  isDefaultWorkspaceSnapshot,
  persistWorkspaceState,
  workspaceHasCustomState,
  type WorkspaceSnapshot,
} from './utils/workspacePersistence';
import { extractTablesFromSql } from './utils/extractTablesFromSql';
import {
  buildRelationHighlight,
  normalizeSearchQuery,
  tableMatchesSearch,
  type HoveredRelation,
} from './utils/schemaExplorer';
import { sfmcQueryTemplates } from './data/queryTemplates';

const RELATION_LEAVE_DELAY_MS = 40;

const SHOW_DETAILS_STORAGE_KEY = 'sfmc-show-details';

function readShowDetailsPreference(): boolean {
  try {
    const stored = localStorage.getItem(SHOW_DETAILS_STORAGE_KEY);
    if (stored === null) {
      return true;
    }
    return stored === 'true';
  } catch {
    return true;
  }
}

function AppMain() {
  const workspace = useWorkspaceState();
  const {
    segment: activeSegment,
    setSegment: setActiveSegment,
    selectedTables,
    setSelectedTableNames,
    toggleTableSelection,
    showSandbox,
    setShowSandbox,
    sandboxPreferences,
    updateSandboxPreferences,
    isSandboxExpanded,
    setIsSandboxExpanded,
    activeTemplateId,
    setActiveTemplateId,
    editorTab: sandboxEditorTab,
    setEditorTab: setSandboxEditorTab,
    initialTemplateSql,
    initialSharedSql,
    hydrationSource,
    resetWorkspace,
  } = workspace;

  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredRelation, setHoveredRelation] = useState<HoveredRelation | null>(null);
  const [showDetails, setShowDetails] = useState(readShowDetailsPreference);
  const [canvasDensity, setCanvasDensity] = useState<CanvasDensity>(readCanvasDensityPreference);
  const [canvasViewMode, setCanvasViewMode] = useState<CanvasViewMode>(readCanvasViewModePreference);
  const [buContext, setBuContext] = useState<BuContextMode>(readBuContextPreference);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState(false);
  const [translator, setTranslator] = useState<{ open: boolean; seed: string; key: number }>(() => ({
    open: typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tr') === '1',
    seed: '',
    key: 0,
  }));
  const [whatsNewUnseen, setWhatsNewUnseen] = useState(() => !hasSeenWhatsNew());
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => isOnboardingDismissed());
  const [sessionRestoredDismissed, setSessionRestoredDismissed] = useState(false);
  const [sandboxSql, setSandboxSql] = useState(
    () => initialSharedSql ?? initialTemplateSql ?? '',
  );
  const [sandboxDrawerHeight, setSandboxDrawerHeight] = useState(getDefaultSandboxHeight);
  const [templatesShortcutNonce, setTemplatesShortcutNonce] = useState(0);
  const [preserveSandboxSql, setPreserveSandboxSql] = useState(() =>
    Boolean(initialSharedSql?.trim()),
  );
  const relationLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleOpenTranslator = (event: Event) => {
      const detail = (event as CustomEvent<OpenTranslatorDetail>).detail ?? {};
      setTranslator((current) => ({ open: true, seed: detail.sql ?? '', key: current.key + 1 }));
    };
    window.addEventListener(OPEN_TRANSLATOR_EVENT, handleOpenTranslator);
    return () => window.removeEventListener(OPEN_TRANSLATOR_EVENT, handleOpenTranslator);
  }, []);

  const closeTranslator = useCallback(() => {
    setTranslator((current) => ({ ...current, open: false }));
    const url = new URL(window.location.href);
    if (url.searchParams.has('tr')) {
      url.searchParams.delete('tr');
      window.history.replaceState(window.history.state, '', url.toString());
    }
  }, []);
  const isFirstPersistRef = useRef(true);
  const [openedWithTables] = useState(() => selectedTables.size > 0);

  const handleBuContextChange = useCallback((mode: BuContextMode) => {
    setBuContext(mode);
    writeBuContextPreference(mode);
  }, []);

  const handleOpenSqlTemplates = useCallback(() => {
    setShowSandbox(true);
    setIsSandboxExpanded(true);
    setSandboxEditorTab('templates');
    setTemplatesShortcutNonce((nonce) => nonce + 1);
  }, [setIsSandboxExpanded, setSandboxEditorTab, setShowSandbox]);

  const handleSegmentChange = useCallback(
    (nextSegment: ViewSegmentId) => {
      setActiveSegment(nextSegment);
      setHoveredRelation(null);
    },
    [setActiveSegment],
  );

  const activeTables = useMemo(
    () => dedupeTablesByName(getTablesForSegment(activeSegment)),
    [activeSegment],
  );

  useEffect(() => {
    if (!initialSharedSql?.trim()) {
      return;
    }
    // The SQL also reads bridge and filter tables, so only guess when no tables were saved.
    const tables = openedWithTables ? [] : extractTablesFromSql(initialSharedSql);
    if (tables.length > 0) {
      setSelectedTableNames(tables);
    }
    setShowSandbox(true);
    setIsSandboxExpanded(true);
    if (activeTemplateId) {
      setSandboxEditorTab('templates');
    } else {
      setSandboxEditorTab('live');
    }
  }, [
    activeTemplateId,
    initialSharedSql,
    openedWithTables,
    setIsSandboxExpanded,
    setSandboxEditorTab,
    setSelectedTableNames,
    setShowSandbox,
  ]);

  useEffect(() => {
    recordAppVisit();
    if (shouldAutoOpenWhatsNew()) {
      setIsWhatsNewOpen(true);
    }

    const handleOpenWhatsNew = () => setIsWhatsNewOpen(true);
    window.addEventListener(OPEN_WHATS_NEW_EVENT, handleOpenWhatsNew);
    return () => window.removeEventListener(OPEN_WHATS_NEW_EVENT, handleOpenWhatsNew);
  }, []);

  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    if (path !== '/templates') {
      return;
    }
    setShowSandbox(true);
    setIsSandboxExpanded(true);
    setSandboxEditorTab('templates');
    setTemplatesShortcutNonce((nonce) => nonce + 1);
    window.history.replaceState(null, '', `${window.location.origin}/`);
  }, [setIsSandboxExpanded, setSandboxEditorTab, setShowSandbox]);

  useEffect(() => {
    try {
      localStorage.setItem(SHOW_DETAILS_STORAGE_KEY, String(showDetails));
    } catch {
      /* ignore */
    }
  }, [showDetails]);

  useEffect(() => {
    try {
      localStorage.setItem(CANVAS_DENSITY_STORAGE_KEY, canvasDensity);
    } catch {
      /* ignore */
    }
  }, [canvasDensity]);

  useEffect(() => {
    try {
      localStorage.setItem(CANVAS_VIEW_MODE_STORAGE_KEY, canvasViewMode);
    } catch {
      /* ignore */
    }
  }, [canvasViewMode]);

  const normalizedSearchQuery = useMemo(
    () => normalizeSearchQuery(searchQuery),
    [searchQuery],
  );

  const fieldLookupTerm = useMemo(
    () => parseFieldLookupQuery(searchQuery),
    [searchQuery],
  );

  const fieldLookupResults = useMemo(() => {
    if (!fieldLookupTerm) {
      return [];
    }
    return searchFieldsAcrossTables(activeTables, fieldLookupTerm);
  }, [activeTables, fieldLookupTerm]);

  const showFieldLookup = isFieldLookupMode(searchQuery) && fieldLookupTerm !== null;

  const selectedTableNames = useMemo(
    () => activeTables.map((table) => table.name).filter((name) => selectedTables.has(name)),
    [activeTables, selectedTables],
  );

  const handleApplyQuerySlot = useCallback(
    (slot: { tableNames: string[]; sql: string }) => {
      setSelectedTableNames(slot.tableNames);
      setSandboxSql(slot.sql);
      setPreserveSandboxSql(slot.sql.trim().length > 0);
      if (slot.tableNames.length > 0) {
        setShowSandbox(true);
      }
    },
    [setSelectedTableNames, setShowSandbox],
  );

  const querySlots = useQuerySlots({
    tableNames: selectedTableNames,
    sql: sandboxSql,
    onApplySlot: handleApplyQuerySlot,
  });

  const canvasTables = useMemo(() => {
    if (!normalizedSearchQuery) {
      return activeTables;
    }
    return activeTables.filter((table) => tableMatchesSearch(table, normalizedSearchQuery));
  }, [activeTables, normalizedSearchQuery]);

  const handleCanvasViewModeChange = useCallback((mode: CanvasViewMode) => {
    setCanvasViewMode(mode);
    writeCanvasViewModePreference(mode);
  }, []);

  const handleApplyTemplateToWorkspace = useCallback(
    (sql: string) => {
      const tables = extractTablesFromSql(sql);
      setPreserveSandboxSql(true);
      setSandboxSql(sql);
      if (tables.length > 0) {
        setSelectedTableNames(tables);
      }
      setActiveTemplateId(null);
      setSandboxEditorTab('live');
      setShowSandbox(true);
      setIsSandboxExpanded(true);
    },
    [
      setActiveTemplateId,
      setIsSandboxExpanded,
      setSandboxEditorTab,
      setSelectedTableNames,
      setShowSandbox,
    ],
  );

  const handleToggleTableSelection = useCallback(
    (tableName: string) => {
      setPreserveSandboxSql(false);
      toggleTableSelection(tableName);
    },
    [toggleTableSelection],
  );

  const workspaceSnapshot = useMemo<WorkspaceSnapshot>(
    () => ({
      segment: activeSegment,
      selectedTableNames,
      showSandbox,
      activeTemplateId,
      sandboxPreferences,
      sandboxSql: sandboxSql.trim() ? sandboxSql : undefined,
    }),
    [
      activeSegment,
      selectedTableNames,
      showSandbox,
      activeTemplateId,
      sandboxPreferences,
      sandboxSql,
    ],
  );

  useEffect(() => {
    if (isFirstPersistRef.current) {
      isFirstPersistRef.current = false;
      if (hydrationSource === 'fresh-url' && isDefaultWorkspaceSnapshot(workspaceSnapshot)) {
        return;
      }
    }
    persistWorkspaceState(workspaceSnapshot);
  }, [hydrationSource, workspaceSnapshot]);

  const handleCopyWorkspaceLink = useCallback(async (): Promise<boolean> => {
    const url = buildWorkspaceShareUrl(workspaceSnapshot);
    try {
      await navigator.clipboard.writeText(url);
      track('workspace_link_copy');
      return true;
    } catch {
      return false;
    }
  }, [workspaceSnapshot]);

  const handleStartWithSent = useCallback(() => {
    const scrollToSent = () => {
      window.requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>('[data-table-card="_Sent"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    };

    if (activeSegment !== 'core') {
      handleSegmentChange('core');
      window.requestAnimationFrame(() => {
        handleToggleTableSelection('_Sent');
        scrollToSent();
      });
      return;
    }

    if (!selectedTables.has('_Sent')) {
      handleToggleTableSelection('_Sent');
    } else {
      setShowSandbox(true);
      setIsSandboxExpanded(true);
    }
    scrollToSent();
  }, [
    activeSegment,
    handleSegmentChange,
    selectedTables,
    handleToggleTableSelection,
    setIsSandboxExpanded,
    setShowSandbox,
  ]);

  const handleFieldLookupSelect = useCallback((tableName: string) => {
    setSearchQuery('');
    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[data-table-card="${tableName}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, []);

  const handleFocusSearch = useCallback(() => {
    window.dispatchEvent(new CustomEvent(FOCUS_CANVAS_SEARCH_EVENT));
  }, []);

  const handleDismissOnboarding = useCallback(() => {
    dismissOnboarding();
    setOnboardingDismissed(true);
  }, []);

  const handleOnboardingIntent = useCallback(
    (intent: OnboardingIntent) => {
      const template = sfmcQueryTemplates.find((item) => item.id === intent.templateId);
      if (!template) {
        return;
      }

      dismissOnboarding();
      setOnboardingDismissed(true);
      if (intent.segment !== activeSegment) {
        handleSegmentChange(intent.segment);
      }
      setSelectedTableNames(intent.tableNames);
      setActiveTemplateId(null);
      setSandboxSql(template.sql);
      setPreserveSandboxSql(true);
      setShowSandbox(true);
      setIsSandboxExpanded(true);
      setSandboxEditorTab('live');
    },
    [
      activeSegment,
      handleSegmentChange,
      setActiveTemplateId,
      setIsSandboxExpanded,
      setSandboxEditorTab,
      setSelectedTableNames,
      setShowSandbox,
    ],
  );

  const showOnboarding =
    !onboardingDismissed &&
    hydrationSource === 'fresh-url' &&
    isDefaultWorkspaceSnapshot(workspaceSnapshot) &&
    !searchQuery.trim();

  const showSessionRestoredBanner =
    !sessionRestoredDismissed &&
    hydrationSource === 'storage' &&
    (selectedTableNames.length > 0 || Boolean(sandboxSql.trim()));

  const enterpriseBuActive = buContext === 'enterprise' && activeSegment === 'core';

  const sandboxOpen = selectedTableNames.length > 0 || showSandbox;

  const canvasBottomPaddingPx = sandboxOpen
    ? isSandboxExpanded
      ? sandboxDrawerHeight + SANDBOX_RESIZE_GUTTER_HEIGHT_PX
      : SANDBOX_COLLAPSED_CHROME_HEIGHT_PX
    : 0;

  const handleSandboxExpandedChange = useCallback(
    (expanded: boolean) => {
      setIsSandboxExpanded(expanded);
    },
    [setIsSandboxExpanded],
  );

  const canClearWorkspace = useMemo(
    () =>
      workspaceHasCustomState(
        {
          segment: activeSegment,
          selectedTableNames,
          showSandbox,
          activeTemplateId,
          sandboxPreferences,
        },
        { searchQuery },
      ),
    [
      activeSegment,
      selectedTableNames,
      showSandbox,
      activeTemplateId,
      sandboxPreferences,
      searchQuery,
    ],
  );

  const handleClearWorkspace = useCallback(() => {
    resetWorkspace();
    setSearchQuery('');
    setSandboxSql('');
    setPreserveSandboxSql(false);
    setHoveredRelation(null);
  }, [resetWorkspace]);

  const clearRelationLeaveTimer = () => {
    if (relationLeaveTimerRef.current !== null) {
      clearTimeout(relationLeaveTimerRef.current);
      relationLeaveTimerRef.current = null;
    }
  };

  const handleFieldRelationHover = (tableName: string, field: DataViewField) => {
    clearRelationLeaveTimer();
    const relation = buildRelationHighlight(tableName, field, activeTables);
    setHoveredRelation(relation);
  };

  const handleFieldRelationLeave = () => {
    clearRelationLeaveTimer();
    relationLeaveTimerRef.current = setTimeout(() => {
      setHoveredRelation(null);
      relationLeaveTimerRef.current = null;
    }, RELATION_LEAVE_DELAY_MS);
  };

  return (
    <>
      <div className="canvas-gradient flex h-screen w-screen flex-col overflow-hidden text-slate-900 transition-colors duration-300 ease-in-out dark:text-slate-100">
      <div className="sticky top-0 z-50 shrink-0">
        <Header onOpenSqlTemplates={handleOpenSqlTemplates} />
        <CommandToolbar
          activeSegment={activeSegment}
          onSegmentChange={handleSegmentChange}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          showDetails={showDetails}
          onShowDetailsChange={setShowDetails}
          canvasDensity={canvasDensity}
          onCanvasDensityChange={setCanvasDensity}
          canvasViewMode={canvasViewMode}
          onCanvasViewModeChange={handleCanvasViewModeChange}
          buContext={buContext}
          onBuContextChange={handleBuContextChange}
          showEnterpriseBuToggle={activeSegment === 'core'}
          canClearWorkspace={canClearWorkspace}
          onClearWorkspace={handleClearWorkspace}
          onCopyWorkspaceLink={handleCopyWorkspaceLink}
        />
        {enterpriseBuActive ? (
          <div className="border-b border-amber-200/80 bg-amber-50/90 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100 sm:px-6">
            Ent. prefix is on. Run the query in a child business unit to read the parent account’s
            data. In the parent account, switch back to This BU.
          </div>
        ) : null}
      </div>


      <div
        className="surface-canvas min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
        style={canvasBottomPaddingPx > 0 ? { paddingBottom: canvasBottomPaddingPx } : undefined}
      >
        <main className={`mx-auto w-full ${canvasMainMaxWidthClassName(canvasDensity)} p-6 sm:p-8`}>
          {showSessionRestoredBanner ? (
            <SessionRestoredBanner
              tableCount={selectedTableNames.length}
              hasSql={Boolean(sandboxSql.trim())}
              onDismiss={() => setSessionRestoredDismissed(true)}
            />
          ) : null}
          {showOnboarding ? (
            <WorkspaceOnboarding
              onSelectIntent={handleOnboardingIntent}
              onDismiss={handleDismissOnboarding}
            />
          ) : (
            <CanvasHero
              onStartWithSent={handleStartWithSent}
              onFocusSearch={handleFocusSearch}
            />
          )}
          {showFieldLookup ? (
            <FieldLookupResults
              results={fieldLookupResults}
              fieldTerm={fieldLookupTerm ?? ''}
              onSelectResult={handleFieldLookupSelect}
            />
          ) : canvasViewMode === 'graph' ? (
            <SchemaGraph
              tables={canvasTables}
              selectedTableNames={selectedTables}
              onToggleSelect={handleToggleTableSelection}
              hoveredRelation={hoveredRelation}
            />
          ) : (
          <div
            key={activeSegment}
            className={`flex flex-wrap justify-center ${canvasGridGapClassName(canvasDensity)}`}
          >
            {canvasTables.map((table, index) => (
              <div
                key={table.name}
                data-table-card={table.name}
                className={canvasGridItemClassName(canvasDensity)}
                style={{ ['--stagger-delay' as string]: `${index * 20}ms` }}
              >
                <DataViewCard
                  table={table}
                  isSelected={selectedTables.has(table.name)}
                  onToggleSelect={handleToggleTableSelection}
                  normalizedSearchQuery={normalizedSearchQuery}
                  hoveredRelation={hoveredRelation}
                  onFieldRelationHover={handleFieldRelationHover}
                  onFieldRelationLeave={handleFieldRelationLeave}
                  showDetails={showDetails}
                  schemaTables={activeTables}
                  compact={canvasDensity === 'compact'}
                />
              </div>
            ))}
          </div>
          )}
          <SiteFooter showWhatsNewBadge={whatsNewUnseen} />
        </main>
      </div>

      <Suspense fallback={null}>
        <SqlGenerator
          selectedTableNames={selectedTableNames}
          schemaTables={activeTables}
          sql={sandboxSql}
          onSqlChange={setSandboxSql}
          isVisible={sandboxOpen}
          isExpanded={isSandboxExpanded}
          onExpandedChange={handleSandboxExpandedChange}
          sandboxPreferences={sandboxPreferences}
          onSandboxPreferencesChange={updateSandboxPreferences}
          activeTemplateId={activeTemplateId}
          onActiveTemplateIdChange={setActiveTemplateId}
          preserveSql={preserveSandboxSql}
          editorTab={sandboxEditorTab}
          onEditorTabChange={setSandboxEditorTab}
          templatesShortcutNonce={templatesShortcutNonce}
          onSandboxHeightChange={setSandboxDrawerHeight}
          enterpriseBuMode={enterpriseBuActive}
          querySlotIndex={querySlots.activeIndex}
          querySlotLabels={querySlots.slots.map((slot) => slot.label)}
          onQuerySlotChange={querySlots.switchSlot}
          onQuerySlotRename={querySlots.renameSlot}
          onApplyTemplateToWorkspace={handleApplyTemplateToWorkspace}
        />
      </Suspense>

      <Data360TranslatorModal
        key={translator.key}
        isOpen={translator.open}
        initialSql={translator.seed}
        sandboxSql={sandboxSql}
        onClose={closeTranslator}
      />

      <WhatsNewModal
        isOpen={isWhatsNewOpen}
        onClose={() => {
          setIsWhatsNewOpen(false);
          setWhatsNewUnseen(!hasSeenWhatsNew());
        }}
      />

      </div>
    </>
  );
}

function App() {
  return (
    <>
      <AppMain />
      <Analytics />
    </>
  );
}

export default App;
