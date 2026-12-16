import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useCaseEngine } from '../../hooks/useCaseEngine';
import { useSound } from '../../hooks/useSound';
import { readStorageRaw, writeStorage } from '../../store/storage';
import { useCaseProgressStore } from '../../store/useCaseProgressStore';
import { useEvidenceStore } from '../../store/useEvidenceStore';
import { useQueryHistoryStore } from '../../store/useQueryHistoryStore';
import type { VerificationResult } from '../../types/accusation';
import type {
  DrawerTab,
  PersistedWorkspaceLayout,
  WorkspaceViewMode,
} from '../../types/workspace';
import { verifyAccusation } from '../../utils/caseVerification';
import { computeCareerTotalPoints, getDetectiveRank } from '../../utils/ranks';
import { insertJoinClauseIntoSql } from '../../utils/schemaSearch';
import { computeCaseScore } from '../../utils/scoring';
import {
  LAYOUT_STORAGE_KEY,
  LEGACY_LAYOUT_STORAGE_KEY,
  clampSplitPercent,
  parsePersistedLayout,
} from '../../utils/workspaceState';
import { AlertCircle, Monitor, X } from 'lucide-react';
import {
  communityPayloadToCaseDefinition,
  parseCommunityCaseJsonFile,
} from '../../utils/caseShareCodec';
import {
  AccusationModal,
  formatEvidenceCardPreview,
} from '../accusation/AccusationModal';
import { EvidenceBoard } from '../board/EvidenceBoard';
import { BriefingInbox } from '../briefing/BriefingInbox';
import { CaseSelectorModal } from '../cases/CaseSelectorModal';
import { UnlockToast } from '../common/UnlockToast';
import { HintDrawer } from '../hints/HintDrawer';
import { SchemaDrawer } from '../schema/SchemaDrawer';
import type { CompareSnapshot } from '../terminal/ResultCompareView';
import type { SqlEditorHandle } from '../terminal/SqlEditor';
import { SqlTerminal } from '../terminal/SqlTerminal';
import { CollapsibleDrawer } from './CollapsibleDrawer';
import { TopBar } from './TopBar';

// Lazy-loaded secondary modals to keep initial workstation payload lean
const CaseBuilderModal = lazy(() =>
  import('../builder/CaseBuilderModal').then((m) => ({
    default: m.CaseBuilderModal,
  }))
);
const ErDiagramModal = lazy(() =>
  import('../schema/ErDiagramModal').then((m) => ({
    default: m.ErDiagramModal,
  }))
);
const SqlFieldManualModal = lazy(() =>
  import('../manual/SqlFieldManualModal').then((m) => ({
    default: m.SqlFieldManualModal,
  }))
);
const CaseDebriefModal = lazy(() =>
  import('../accusation/CaseDebriefModal').then((m) => ({
    default: m.CaseDebriefModal,
  }))
);

function loadInitialLayout(): PersistedWorkspaceLayout {
  const raw = readStorageRaw(LAYOUT_STORAGE_KEY, undefined, [
    LEGACY_LAYOUT_STORAGE_KEY,
  ]);
  return parsePersistedLayout(raw);
}

function inferPrimarySourceTable(sql: string): string {
  const fromMatch = sql.match(
    /\bfrom\s+["`\[]?([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)["`\]]?/i
  );
  if (fromMatch) {
    return fromMatch[1];
  }
  return 'query';
}

export interface WorkspaceShellProps {
  initialCaseIntent?: 'default' | 'daily';
  onReturnHome?: () => void;
}

function getIsCompactViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(max-width: 1100px)').matches;
}

export function WorkspaceShell({
  initialCaseIntent = 'default',
  onReturnHome,
}: WorkspaceShellProps = {}) {
  const { soundEnabled, toggleSound, playSound } = useSound();

  const {
    cases,
    activeCase,
    nextCase,
    campaign,
    todayDailyCase,
    dailyState,
    todayDailyResult,
    detectiveRank,
    engine,
    dispatches,
    readDispatchIds,
    unreadDispatchCount,
    unlockedStageIds,
    unseenTableNames,
    unlockToast,
    visibleHintTopics,
    hintUsageSummary,
    getRevealedHintTiers,
    revealNextHintTier,
    dismissUnlockToast,
    markDispatchRead,
    acknowledgeTable,
    evaluateQueryResult,
    evaluatePinnedEvidence,
    submitStagePassphrase,
    handleCaseSolved,
    recordBestCaseScore,
    recordDailySolve,
    switchCase,
    loadCommunityCase,
    communityLoadError,
    dismissCommunityLoadError,
    resetCase,
  } = useCaseEngine();

  const activeCaseId = activeCase.id;

  const {
    isReady,
    isRunning,
    schema,
    result,
    error,
    runQueryDetailed,
    runSnapshotQuery,
    validateSql,
  } = engine;

  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(
    getIsCompactViewport
  );
  const [mobileBannerDismissed, setMobileBannerDismissed] =
    useState<boolean>(false);

  const [layout, setLayout] = useState<PersistedWorkspaceLayout>(() => {
    const initial = loadInitialLayout();
    // On tablet/mobile screens, start with the left overlay drawer closed so the
    // SQL Terminal is immediately unobstructed.
    if (getIsCompactViewport()) {
      return { ...initial, drawerOpen: false };
    }
    return initial;
  });
  const [selectedDispatchId, setSelectedDispatchId] = useState<string>(
    activeCase.initialDispatches[0]?.id ?? ''
  );

  // Track compact viewport breakpoint (<= 1100px) so split view never crushes panes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-width: 1100px)');
    const onChange = (event: MediaQueryListEvent) => {
      setIsCompactViewport(event.matches);
    };
    setIsCompactViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Honor Daily Case entry intent from Landing Page once on mount
  const appliedDailyIntentRef = useRef<boolean>(false);
  useEffect(() => {
    if (
      initialCaseIntent === 'daily' &&
      !appliedDailyIntentRef.current &&
      !activeCase.isCommunity
    ) {
      appliedDailyIntentRef.current = true;
      if (activeCase.id !== todayDailyCase.id) {
        switchCase(todayDailyCase.id);
      }
    }
  }, [initialCaseIntent, activeCase.id, activeCase.isCommunity, todayDailyCase.id, switchCase]);

  // Play restrained noir chime whenever a mid-case stage unlocks
  const lastUnlockToastIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (unlockToast && unlockToast.id !== lastUnlockToastIdRef.current) {
      lastUnlockToastIdRef.current = unlockToast.id;
      playSound('stageUnlock');
    }
  }, [unlockToast, playSound]);

  const [sql, setSql] = useState<string>(activeCase.defaultQuery);
  const [activeQuery, setActiveQuery] = useState<string>(activeCase.defaultQuery);
  const [executedSourceTable, setExecutedSourceTable] = useState<string>(() =>
    inferPrimarySourceTable(activeCase.defaultQuery)
  );
  const [resultSequence, setResultSequence] = useState<number>(0);

  // Side-by-side Result Comparison state
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<CompareSnapshot | null>(null);
  const [snapshotSequence, setSnapshotSequence] = useState<number>(0);

  // Modals & Right-Side Drawers (mutually exclusive: HistoryDrawer vs HintDrawer)
  const [erViewOpen, setErViewOpen] = useState<boolean>(false);
  const [fieldManualOpen, setFieldManualOpen] = useState<boolean>(false);
  const [debriefModalOpen, setDebriefModalOpen] = useState<boolean>(false);
  const [caseSelectorOpen, setCaseSelectorOpen] = useState<boolean>(false);
  const [caseBuilderOpen, setCaseBuilderOpen] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [hintsOpen, setHintsOpen] = useState<boolean>(false);
  const [accusationFeedback, setAccusationFeedback] =
    useState<VerificationResult | null>(null);
  const [isVerifyingAccusation, setIsVerifyingAccusation] =
    useState<boolean>(false);

  const handleHistoryOpenChange = useCallback((open: boolean) => {
    setHistoryOpen(open);
    if (open) {
      setHintsOpen(false);
    }
  }, []);

  const handleToggleHintsDrawer = useCallback(() => {
    setHintsOpen((prev) => {
      const next = !prev;
      if (next) {
        setHistoryOpen(false);
      }
      return next;
    });
  }, []);

  const initialHistoryRecordedForCaseRef = useRef<string | null>(null);
  const editorHandleRef = useRef<SqlEditorHandle | null>(null);

  const {
    cards: evidenceCards,
    groups: evidenceGroups,
    links: evidenceLinks,
    viewport: boardViewport,
    isRowPinned,
    togglePinRow,
    isCellPinned,
    togglePinCell,
    addNoteCard,
    updateCard,
    moveCards,
    removeCards,
    createGroup,
    updateGroup,
    moveGroupWithMembers,
    ungroup,
    addLink,
    updateLink,
    reverseLink,
    removeLinks,
    setViewport,
    clearBoard,
  } = useEvidenceStore(activeCaseId);

  const {
    history,
    bookmarks,
    recordExecution,
    isBookmarked,
    toggleBookmark,
    saveBookmark,
    renameBookmark,
    removeBookmark,
    resetQueryStore,
  } = useQueryHistoryStore(activeCaseId);

  const validDataBackedCardIds = useMemo(
    () =>
      evidenceCards
        .filter((card) => card.type === 'row' || card.type === 'cell')
        .map((card) => card.id),
    [evidenceCards]
  );

  const {
    progress: caseProgress,
    cooldownRemainingMs,
    setDraftField,
    toggleDraftEvidenceCard,
    recordFailedAttempt,
    markCaseSolved,
    resetCaseProgress,
  } = useCaseProgressStore(activeCaseId, validDataBackedCardIds);

  // Quiet 1-second elapsed timer tick strictly while an unsolved Daily Micro-Case is active
  const [dailyNowTick, setDailyNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!activeCase.isDaily || caseProgress.status === 'solved') return;
    setDailyNowTick(Date.now());
    const interval = window.setInterval(() => {
      setDailyNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCase.isDaily, activeCaseId, caseProgress.status, caseProgress.startedAt]);

  const dailyElapsedMs = useMemo(() => {
    if (!activeCase.isDaily) return 0;
    if (caseProgress.status === 'solved') {
      return (
        caseProgress.solvedSnapshot?.elapsedMs ??
        Math.max(0, (caseProgress.solvedAt ?? dailyNowTick) - caseProgress.startedAt)
      );
    }
    return Math.max(0, dailyNowTick - caseProgress.startedAt);
  }, [
    activeCase.isDaily,
    caseProgress.status,
    caseProgress.solvedSnapshot?.elapsedMs,
    caseProgress.solvedAt,
    caseProgress.startedAt,
    dailyNowTick,
  ]);

  // Reset editor/transient UI state when active case switches
  useEffect(() => {
    setSql(activeCase.defaultQuery);
    setActiveQuery(activeCase.defaultQuery);
    setExecutedSourceTable(inferPrimarySourceTable(activeCase.defaultQuery));
    setSelectedDispatchId(activeCase.initialDispatches[0]?.id ?? '');
    setCompareMode(false);
    setSnapshot(null);
    setAccusationFeedback(null);
    setDebriefModalOpen(false);
    setLayout((prev) =>
      prev.accuseModalOpen ? { ...prev, accuseModalOpen: false } : prev
    );
    initialHistoryRecordedForCaseRef.current = null;
  }, [activeCase]);

  // Ensure selectedDispatchId always points to a valid dispatch in the active case
  useEffect(() => {
    if (
      dispatches.length > 0 &&
      !dispatches.some((d) => d.id === selectedDispatchId)
    ) {
      setSelectedDispatchId(dispatches[0].id);
    }
  }, [dispatches, selectedDispatchId]);

  // If the case is already solved on mount/switch, ensure the accusation form modal stays closed
  useEffect(() => {
    if (caseProgress.status === 'solved' && layout.accuseModalOpen) {
      setLayout((prev) => ({ ...prev, accuseModalOpen: false }));
    }
  }, [caseProgress.status, layout.accuseModalOpen]);

  // Record the initial auto-executed query once per case if history is empty
  useEffect(() => {
    if (
      isReady &&
      result &&
      initialHistoryRecordedForCaseRef.current !== activeCaseId
    ) {
      initialHistoryRecordedForCaseRef.current = activeCaseId;
      if (history.length === 0) {
        recordExecution({
          sql: activeCase.defaultQuery,
          status: 'success',
          rowCount: result.rowCount,
          executionTimeMs: result.executionTimeMs,
        });
      }
    }
  }, [
    isReady,
    result,
    activeCaseId,
    activeCase.defaultQuery,
    history.length,
    recordExecution,
  ]);

  // Automatically evaluate `evidence_pinned` stage triggers when data-backed cards change
  const hasLockedEvidenceStage = useMemo(() => {
    const unlockedSet = new Set(unlockedStageIds);
    return activeCase.stages.some(
      (s) => !unlockedSet.has(s.id) && s.trigger.type === 'evidence_pinned'
    );
  }, [activeCase.stages, unlockedStageIds]);

  useEffect(() => {
    if (!isReady || !hasLockedEvidenceStage || evidenceCards.length === 0) {
      return;
    }
    void evaluatePinnedEvidence(evidenceCards);
  }, [isReady, hasLockedEvidenceStage, evidenceCards, evaluatePinnedEvidence]);

  // Persist layout state (including editorSplitPercent) to versioned localStorage
  useEffect(() => {
    writeStorage(LAYOUT_STORAGE_KEY, layout);
  }, [layout]);

  // Global keyboard shortcuts for SQL Field Manual: Cmd/Ctrl + / or ? outside editable fields
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        setErViewOpen(false);
        setCaseSelectorOpen(false);
        setFieldManualOpen((prev) => !prev);
        return;
      }

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const isEditable = Boolean(
          target &&
            (target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.tagName === 'SELECT' ||
              target.isContentEditable ||
              target.closest('.cm-editor'))
        );
        if (!isEditable) {
          e.preventDefault();
          setErViewOpen(false);
          setCaseSelectorOpen(false);
          setFieldManualOpen((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  const handleToggleDrawerTab = useCallback((tab: DrawerTab) => {
    setLayout((prev) => {
      if (prev.drawerOpen && prev.drawerTab === tab) {
        return { ...prev, drawerOpen: false };
      }
      return { ...prev, drawerOpen: true, drawerTab: tab };
    });
  }, []);

  const handleSelectDrawerTab = useCallback((tab: DrawerTab) => {
    setLayout((prev) => ({ ...prev, drawerOpen: true, drawerTab: tab }));
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setLayout((prev) => ({ ...prev, drawerOpen: false }));
  }, []);

  const handleViewModeChange = useCallback((mode: WorkspaceViewMode) => {
    setLayout((prev) => ({ ...prev, viewMode: mode }));
  }, []);

  const handleSplitPercentChange = useCallback((percent: number) => {
    setLayout((prev) => ({
      ...prev,
      editorSplitPercent: clampSplitPercent(percent),
    }));
  }, []);

  const handleSelectDispatch = useCallback(
    (dispatchId: string) => {
      setSelectedDispatchId(dispatchId);
      markDispatchRead(dispatchId);
    },
    [markDispatchRead]
  );

  const executeSqlStatement = useCallback(
    async (queryToRun: string) => {
      const trimmed = queryToRun.trim();
      const inferredTable = inferPrimarySourceTable(queryToRun);
      const outcome = await runQueryDetailed(queryToRun);

      if (outcome.result) {
        playSound('queryRun');
        setActiveQuery(trimmed);
        setExecutedSourceTable(inferredTable);
        setResultSequence((seq) => seq + 1);
        recordExecution({
          sql: trimmed,
          status: 'success',
          rowCount: outcome.result.rowCount,
          executionTimeMs: outcome.result.executionTimeMs,
        });
        // Check for mid-case query_fingerprint stage unlocks
        void evaluateQueryResult(outcome.result);
      } else if (outcome.error && trimmed) {
        playSound('error');
        setActiveQuery(trimmed);
        recordExecution({
          sql: trimmed,
          status: 'error',
          errorTitle: outcome.error.title,
        });
      }
    },
    [runQueryDetailed, recordExecution, evaluateQueryResult, playSound]
  );

  const handleRunQuery = useCallback(() => {
    void executeSqlStatement(sql);
  }, [executeSqlStatement, sql]);

  const handleInsertSql = useCallback((snippet: string) => {
    setSql(snippet);
    setLayout((prev) =>
      prev.viewMode === 'board' ? { ...prev, viewMode: 'workspace' } : prev
    );
    requestAnimationFrame(() => {
      editorHandleRef.current?.focus();
    });
  }, []);

  const handleInsertIdentifier = useCallback((identifier: string) => {
    setLayout((prev) =>
      prev.viewMode === 'board' ? { ...prev, viewMode: 'workspace' } : prev
    );
    if (editorHandleRef.current) {
      editorHandleRef.current.insertAtCursor(identifier);
    } else {
      setSql((prev) => {
        const trimmed = prev.trimEnd();
        return trimmed ? `${trimmed} ${identifier}` : identifier;
      });
    }
  }, []);

  const handleInsertJoinClause = useCallback((joinClause: string) => {
    setSql((prev) => insertJoinClauseIntoSql(prev, joinClause));
    setLayout((prev) =>
      prev.viewMode === 'board' ? { ...prev, viewMode: 'workspace' } : prev
    );
    requestAnimationFrame(() => {
      editorHandleRef.current?.focus();
    });
  }, []);

  const handleClearQuery = useCallback(() => {
    setSql('');
  }, []);

  const handleHoldSnapshot = useCallback(() => {
    if (!result || error) return;
    setSnapshot({
      sql: activeQuery,
      columns: [...result.columns],
      rows: [...result.rows],
      rowCount: result.rowCount,
      executionTimeMs: result.executionTimeMs,
      truncated: result.truncated,
      rowCap: result.rowCap,
      capturedAt: Date.now(),
    });
    setSnapshotSequence((seq) => seq + 1);
  }, [result, error, activeQuery]);

  const handleClearSnapshot = useCallback(() => {
    setSnapshot(null);
  }, []);

  const handleLoadAsCompareSnapshot = useCallback(
    async (targetSql: string, label?: string) => {
      const outcome = await runSnapshotQuery(targetSql);
      if (outcome.result) {
        setSnapshot({
          sql: targetSql.trim(),
          label,
          columns: [...outcome.result.columns],
          rows: [...outcome.result.rows],
          rowCount: outcome.result.rowCount,
          executionTimeMs: outcome.result.executionTimeMs,
          truncated: outcome.result.truncated,
          rowCap: outcome.result.rowCap,
          capturedAt: Date.now(),
        });
        setSnapshotSequence((seq) => seq + 1);
        setCompareMode(true);
      }
    },
    [runSnapshotQuery]
  );

  const handleSelectAccusationField = useCallback(
    (field: 'suspectId' | 'motiveId' | 'methodId', value: string) => {
      setDraftField(field, value);
      setAccusationFeedback(null);
    },
    [setDraftField]
  );

  const handleToggleAccusationEvidence = useCallback(
    (cardId: string) => {
      toggleDraftEvidenceCard(cardId);
      setAccusationFeedback(null);
    },
    [toggleDraftEvidenceCard]
  );

  const handleGoToTerminalFromAccusation = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      accuseModalOpen: false,
      viewMode: prev.viewMode === 'board' ? 'workspace' : prev.viewMode,
    }));
    requestAnimationFrame(() => {
      editorHandleRef.current?.focus();
    });
  }, []);

  const handleSubmitAccusation = useCallback(async () => {
    if (
      isVerifyingAccusation ||
      cooldownRemainingMs > 0 ||
      caseProgress.status === 'solved'
    ) {
      return;
    }

    setIsVerifyingAccusation(true);
    try {
      const verification = await verifyAccusation(
        activeCase.accusation,
        caseProgress.draft,
        evidenceCards
      );

      if (verification.isSolved) {
        const solvedNow = Date.now();
        const cardMap = new Map(evidenceCards.map((c) => [c.id, c]));
        const attachedCards = caseProgress.draft.evidenceCardIds
          .map((id) => cardMap.get(id))
          .filter(
            (card): card is (typeof evidenceCards)[number] & {
              type: 'row' | 'cell';
            } => Boolean(card && (card.type === 'row' || card.type === 'cell'))
          );

        const attachedEvidence = attachedCards.map((card) => ({
          id: card.id,
          title: card.title,
          type: card.type,
          preview: formatEvidenceCardPreview(card),
        }));

        const elapsedMs = Math.max(0, solvedNow - caseProgress.startedAt);
        const finalAttempts = caseProgress.attempts + 1;
        const executedQueries = history.map((entry) => entry.sql);
        const evidenceQueries = attachedCards
          .map((card) => card.sourceQuery)
          .filter((q): q is string => typeof q === 'string' && q.trim().length > 0);

        const scoreBreakdown = computeCaseScore({
          caseTier: activeCase.tier,
          isDaily: activeCase.isDaily,
          estimatedMinutes: activeCase.estimatedMinutes,
          parQueries: activeCase.parQueries,
          queriesRun: history.length,
          elapsedMs,
          attempts: finalAttempts,
          hintSummary: hintUsageSummary,
          executedQueries,
          evidenceQueries,
        });

        const isCommunity = Boolean(activeCase.isCommunity);
        const rankBefore = detectiveRank.currentRank.title;
        let rankAfter = rankBefore;
        let rankedUp = false;

        if (!isCommunity) {
          const projectedBestScores: Record<string, number> = {
            ...campaign.bestScoresByCaseId,
            [activeCase.id]: Math.max(
              campaign.bestScoresByCaseId[activeCase.id] ?? 0,
              scoreBreakdown.totalScore
            ),
          };
          const projectedPoints = computeCareerTotalPoints(
            projectedBestScores,
            dailyState.resultsByDate
          );
          rankAfter = getDetectiveRank(projectedPoints).currentRank.title;
          rankedUp = rankAfter !== rankBefore;
        }

        markCaseSolved({
          queriesRun: history.length,
          evidencePinned: evidenceCards.filter((c) => c.type !== 'note').length,
          hintSummary: hintUsageSummary,
          scoreBreakdown,
          rankBefore,
          rankAfter,
          rankedUp,
          attachedEvidence,
        });

        // Community cases stay completely isolated from Campaign Cases 01–04,
        // Detective Rank points, and Daily Streaks.
        if (!isCommunity) {
          recordBestCaseScore(activeCase.id, scoreBreakdown.totalScore);

          if (activeCase.isDaily && activeCase.dailyDateKey) {
            recordDailySolve({
              dateKey: activeCase.dailyDateKey,
              caseId: activeCase.id,
              caseCode: activeCase.code,
              caseTitle: activeCase.title,
              score: scoreBreakdown.totalScore,
              grade: scoreBreakdown.grade,
              queriesRun: history.length,
              hintsUsed: hintUsageSummary.totalRevealed,
              elapsedMs,
              attempts: finalAttempts,
              cleanSqlBonusCount: scoreBreakdown.bonuses.length,
              solvedAt: solvedNow,
            });
          } else {
            handleCaseSolved(activeCase.id);
          }
        }

        setAccusationFeedback(null);
        setLayout((prev) => ({ ...prev, accuseModalOpen: false }));
        setDebriefModalOpen(true);
        playSound('caseSolved');
      } else {
        recordFailedAttempt();
        setAccusationFeedback(verification);
        playSound('error');
      }
    } finally {
      setIsVerifyingAccusation(false);
    }
  }, [
    isVerifyingAccusation,
    cooldownRemainingMs,
    caseProgress.status,
    caseProgress.draft,
    caseProgress.startedAt,
    caseProgress.attempts,
    activeCase,
    campaign.bestScoresByCaseId,
    dailyState.resultsByDate,
    detectiveRank.currentRank.title,
    evidenceCards,
    history,
    hintUsageSummary,
    markCaseSolved,
    recordBestCaseScore,
    recordDailySolve,
    handleCaseSolved,
    recordFailedAttempt,
    playSound,
  ]);

  const handleResetCase = useCallback(
    (targetCaseId: string) => {
      resetCase(targetCaseId, () => {
        clearBoard();
        resetQueryStore();
        resetCaseProgress();
        setSql(activeCase.defaultQuery);
        setActiveQuery(activeCase.defaultQuery);
        setExecutedSourceTable(inferPrimarySourceTable(activeCase.defaultQuery));
        setSelectedDispatchId(activeCase.initialDispatches[0]?.id ?? '');
        setSnapshot(null);
        setCompareMode(false);
        setAccusationFeedback(null);
        setDebriefModalOpen(false);
        initialHistoryRecordedForCaseRef.current = null;
      });
    },
    [
      resetCase,
      clearBoard,
      resetQueryStore,
      resetCaseProgress,
      activeCase.defaultQuery,
      activeCase.initialDispatches,
    ]
  );

  const handleImportCommunityJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      const parsed = parseCommunityCaseJsonFile(jsonText);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      const def = communityPayloadToCaseDefinition(parsed.payload);
      loadCommunityCase(def);
      return { ok: true };
    },
    [loadCommunityCase]
  );

  const handleJumpToNextCase = useMemo(() => {
    if (!nextCase) return undefined;
    return () => {
      setDebriefModalOpen(false);
      switchCase(nextCase.id);
    };
  }, [nextCase, switchCase]);

  const handleToggleCompareMode = useCallback(() => {
    setCompareMode((prev) => !prev);
  }, []);

  const handleToggleBookmarkCb = useCallback(
    (targetSql: string) => {
      toggleBookmark(targetSql);
    },
    [toggleBookmark]
  );

  const handleSaveBookmarkShortcutCb = useCallback(
    (targetSql: string) => {
      saveBookmark(targetSql);
    },
    [saveBookmark]
  );

  const handleLoadAsCompareSnapshotCb = useCallback(
    (targetSql: string, label?: string) => {
      void handleLoadAsCompareSnapshot(targetSql, label);
    },
    [handleLoadAsCompareSnapshot]
  );

  const handleTogglePinRowWithSound = useCallback(
    (input: Parameters<typeof togglePinRow>[0]) => {
      playSound('evidencePin');
      return togglePinRow(input);
    },
    [playSound, togglePinRow]
  );

  const handleTogglePinCellWithSound = useCallback(
    (input: Parameters<typeof togglePinCell>[0]) => {
      playSound('evidencePin');
      return togglePinCell(input);
    },
    [playSound, togglePinCell]
  );

  const hasOpenModal =
    caseBuilderOpen ||
    caseSelectorOpen ||
    erViewOpen ||
    fieldManualOpen ||
    (layout.accuseModalOpen && caseProgress.status !== 'solved') ||
    (debriefModalOpen && caseProgress.status === 'solved');

  const effectiveViewMode: WorkspaceViewMode =
    isCompactViewport && layout.viewMode === 'split'
      ? 'workspace'
      : layout.viewMode;

  const showTerminalPane =
    effectiveViewMode === 'workspace' || effectiveViewMode === 'split';
  const showBoardPane =
    effectiveViewMode === 'board' || effectiveViewMode === 'split';

  return (
    <div
      data-testid="workstation-shell"
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0D10] text-[#E6EDF3]"
    >
      <TopBar
        caseCode={activeCase.code}
        caseTitle={activeCase.title}
        isDaily={activeCase.isDaily}
        isCommunity={activeCase.isCommunity}
        dailyElapsedMs={dailyElapsedMs}
        dailyTargetMinutes={activeCase.estimatedMinutes}
        onReturnHome={onReturnHome}
        onOpenCaseSelector={() => {
          setErViewOpen(false);
          setFieldManualOpen(false);
          setCaseBuilderOpen(false);
          setCaseSelectorOpen(true);
        }}
        viewMode={effectiveViewMode}
        onViewModeChange={handleViewModeChange}
        drawerOpen={layout.drawerOpen}
        drawerTab={layout.drawerTab}
        unreadBriefingCount={unreadDispatchCount}
        unseenTableCount={unseenTableNames.length}
        onToggleDrawerTab={handleToggleDrawerTab}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        caseStatus={caseProgress.status}
        onOpenAccuseModal={() => {
          setErViewOpen(false);
          setFieldManualOpen(false);
          setCaseSelectorOpen(false);
          setCaseBuilderOpen(false);
          if (caseProgress.status === 'solved') {
            setDebriefModalOpen(true);
          } else {
            setLayout((prev) => ({ ...prev, accuseModalOpen: true }));
          }
        }}
        onOpenDebriefModal={() => {
          setErViewOpen(false);
          setFieldManualOpen(false);
          setCaseSelectorOpen(false);
          setCaseBuilderOpen(false);
          setDebriefModalOpen(true);
        }}
      />

      {!mobileBannerDismissed && (
        <div
          role="note"
          data-testid="mobile-workstation-banner"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-[#222831] bg-[#0F1319] px-3 py-1.5 text-[11px] text-[#8B949E] md:hidden"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Monitor
              className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
              strokeWidth={1.6}
            />
            <span className="truncate">
              Best on desktop for multi-pane SQL &amp; Evidence Board.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileBannerDismissed(true)}
            aria-label="Dismiss desktop recommendation"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#656E78] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        </div>
      )}

      {communityLoadError && (
        <div
          role="alert"
          data-testid="community-hash-error-banner"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-[#F85149]/35 bg-[#1C1215] px-4 py-2 text-xs text-[#F85149]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
            <span className="truncate">
              Unable to load shared case link: {communityLoadError} Returned to active campaign dossier.
            </span>
          </div>
          <button
            type="button"
            onClick={dismissCommunityLoadError}
            aria-label="Dismiss shared case link error"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#F85149]/80 transition-colors hover:bg-[#F85149]/15 hover:text-[#F85149]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Collapsible Drawer: Briefing Inbox & Schema Drawer */}
        <CollapsibleDrawer
          isOpen={layout.drawerOpen}
          activeTab={layout.drawerTab}
          unreadBriefingCount={unreadDispatchCount}
          unseenTableCount={unseenTableNames.length}
          onSelectTab={handleSelectDrawerTab}
          onClose={handleCloseDrawer}
          briefingContent={
            <BriefingInbox
              dispatches={dispatches}
              selectedDispatchId={selectedDispatchId}
              readDispatchIds={readDispatchIds}
              isCommunity={activeCase.isCommunity}
              communityAuthor={activeCase.author}
              stages={activeCase.stages}
              unlockedStageIds={unlockedStageIds}
              onSelectDispatch={handleSelectDispatch}
              onSubmitPassphrase={submitStagePassphrase}
            />
          }
          schemaContent={
            <SchemaDrawer
              tables={schema}
              isLoading={!isReady}
              newlyUnlockedTables={unseenTableNames}
              onAcknowledgeTable={acknowledgeTable}
              onPreviewTable={handleInsertSql}
              onInsertIdentifier={handleInsertIdentifier}
              onOpenErView={() => {
                setFieldManualOpen(false);
                setErViewOpen(true);
              }}
              onOpenFieldManual={() => {
                setErViewOpen(false);
                setFieldManualOpen(true);
              }}
            />
          }
        />

        {/* Main Center Area */}
        <main className="flex min-w-0 flex-1 overflow-hidden">
          {showTerminalPane && (
            <div
              className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${
                effectiveViewMode === 'split'
                  ? 'w-1/2 border-r border-[#222831]'
                  : 'flex-1'
              }`}
            >
              <SqlTerminal
                sql={sql}
                onSqlChange={setSql}
                schema={schema}
                editorHandleRef={editorHandleRef}
                onRunQuery={handleRunQuery}
                onClearQuery={handleClearQuery}
                activeQuery={activeQuery}
                activeResult={result}
                sourceTable={executedSourceTable}
                resultSequence={resultSequence}
                isReady={isReady}
                isRunning={isRunning}
                error={error}
                splitPercent={layout.editorSplitPercent}
                onSplitPercentChange={handleSplitPercentChange}
                history={history}
                bookmarks={bookmarks}
                historyOpen={historyOpen}
                onHistoryOpenChange={handleHistoryOpenChange}
                hintsOpen={hintsOpen}
                hintsUsedCount={hintUsageSummary.totalRevealed}
                onToggleHintsDrawer={handleToggleHintsDrawer}
                escapeDisabled={hasOpenModal}
                isBookmarked={isBookmarked}
                onToggleBookmark={handleToggleBookmarkCb}
                onSaveBookmarkShortcut={handleSaveBookmarkShortcutCb}
                onRenameBookmark={renameBookmark}
                onDeleteBookmark={removeBookmark}
                snapshot={snapshot}
                snapshotSequence={snapshotSequence}
                compareMode={compareMode}
                onToggleCompareMode={handleToggleCompareMode}
                onHoldSnapshot={handleHoldSnapshot}
                onClearSnapshot={handleClearSnapshot}
                onLoadAsCompareSnapshot={handleLoadAsCompareSnapshotCb}
                isRowPinned={isRowPinned}
                onTogglePin={handleTogglePinRowWithSound}
                isCellPinned={isCellPinned}
                onTogglePinCell={handleTogglePinCellWithSound}
              />
            </div>
          )}

          {showBoardPane && (
            <div
              className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${
                effectiveViewMode === 'split' ? 'w-1/2' : 'flex-1'
              }`}
            >
              <EvidenceBoard
                cards={evidenceCards}
                groups={evidenceGroups}
                links={evidenceLinks}
                viewport={boardViewport}
                onAddNote={addNoteCard}
                onUpdateCard={updateCard}
                onMoveCards={moveCards}
                onRemoveCards={removeCards}
                onCreateGroup={createGroup}
                onUpdateGroup={updateGroup}
                onMoveGroupWithMembers={moveGroupWithMembers}
                onUngroup={ungroup}
                onAddLink={addLink}
                onUpdateLink={updateLink}
                onReverseLink={reverseLink}
                onRemoveLinks={removeLinks}
                onViewportChange={setViewport}
                shortcutsDisabled={hasOpenModal}
              />
            </div>
          )}
        </main>

        {/* Right Collapsible Progressive Hint Drawer (mutually exclusive with HistoryDrawer) */}
        <HintDrawer
          isOpen={hintsOpen}
          escapeDisabled={hasOpenModal}
          caseId={activeCaseId}
          topics={visibleHintTopics}
          getRevealedTiers={getRevealedHintTiers}
          summary={hintUsageSummary}
          onRevealNextTier={revealNextHintTier}
          onInsertSql={handleInsertSql}
          onClose={() => setHintsOpen(false)}
        />
      </div>

      {/* Quiet Mid-Case Stage Unlock Toast */}
      <UnlockToast
        notification={unlockToast}
        onViewSchema={() => {
          setLayout((prev) => ({
            ...prev,
            drawerOpen: true,
            drawerTab: 'schema',
          }));
        }}
        onReadDispatch={(dispatchId) => {
          setSelectedDispatchId(dispatchId);
          markDispatchRead(dispatchId);
          setLayout((prev) => ({
            ...prev,
            drawerOpen: true,
            drawerTab: 'briefing',
          }));
        }}
        onDismiss={dismissUnlockToast}
      />

      <CaseSelectorModal
        isOpen={caseSelectorOpen}
        cases={cases}
        activeCaseId={activeCase.id}
        activeCommunityCase={activeCase.isCommunity ? activeCase : null}
        unlockedCaseIds={campaign.unlockedCaseIds}
        solvedCaseIds={campaign.solvedCaseIds}
        unlockedStageIdsByCase={campaign.unlockedStageIds}
        detectiveRank={detectiveRank}
        dailyStreak={dailyState.currentStreak}
        todayDailyCase={todayDailyCase}
        todayDailyResult={todayDailyResult}
        bestScoresByCaseId={campaign.bestScoresByCaseId}
        onSelectCase={(caseId) => {
          switchCase(caseId);
        }}
        onResetCase={handleResetCase}
        onOpenCaseBuilder={() => {
          setCaseSelectorOpen(false);
          setCaseBuilderOpen(true);
        }}
        onImportCommunityJson={handleImportCommunityJson}
        onClose={() => setCaseSelectorOpen(false)}
      />

      {caseBuilderOpen && (
        <Suspense fallback={null}>
          <CaseBuilderModal
            isOpen={caseBuilderOpen}
            onValidateSql={validateSql}
            onTestPlayCase={(caseDef) => {
              loadCommunityCase(caseDef);
            }}
            onClose={() => setCaseBuilderOpen(false)}
          />
        </Suspense>
      )}

      {erViewOpen && (
        <Suspense fallback={null}>
          <ErDiagramModal
            isOpen={erViewOpen}
            tables={schema}
            onClose={() => setErViewOpen(false)}
            onInsertJoin={handleInsertJoinClause}
          />
        </Suspense>
      )}

      {fieldManualOpen && (
        <Suspense fallback={null}>
          <SqlFieldManualModal
            isOpen={fieldManualOpen}
            onClose={() => setFieldManualOpen(false)}
            onInsertSql={handleInsertSql}
          />
        </Suspense>
      )}

      <AccusationModal
        isOpen={layout.accuseModalOpen && caseProgress.status !== 'solved'}
        config={activeCase.accusation}
        draft={caseProgress.draft}
        attempts={caseProgress.attempts}
        cooldownRemainingMs={cooldownRemainingMs}
        evidenceCards={evidenceCards}
        evidenceLinks={evidenceLinks}
        feedback={accusationFeedback}
        isVerifying={isVerifyingAccusation}
        onSelectField={handleSelectAccusationField}
        onToggleEvidenceCard={handleToggleAccusationEvidence}
        onSubmit={() => {
          void handleSubmitAccusation();
        }}
        onGoToTerminal={handleGoToTerminalFromAccusation}
        onClose={() =>
          setLayout((prev) => ({ ...prev, accuseModalOpen: false }))
        }
      />

      {debriefModalOpen && caseProgress.status === 'solved' && (
        <Suspense fallback={null}>
          <CaseDebriefModal
            isOpen={debriefModalOpen && caseProgress.status === 'solved'}
            config={activeCase.accusation}
            isMetaFinale={activeCase.tier === 'finale'}
            isDaily={activeCase.isDaily}
            isCommunity={activeCase.isCommunity}
            dailyDateKey={activeCase.dailyDateKey}
            detectiveRank={detectiveRank}
            dailyStreak={dailyState.currentStreak}
            solvedAt={caseProgress.solvedAt}
            snapshot={caseProgress.solvedSnapshot}
            onNextCase={handleJumpToNextCase}
            onClose={() => setDebriefModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
