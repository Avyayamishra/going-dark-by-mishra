import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CASE_REGISTRY,
  getCaseById,
  getCaseOrDefault,
  getNextCaseFor,
} from '../cases/registry';
import {
  evaluatePassphraseStage,
  evaluatePinnedEvidenceStages,
  evaluateQueryStages,
} from '../engine/stageEvaluator';
import type { AttachedCaseLoadInput } from '../engine/sqliteClient';
import type { SqliteQueryResult } from '../engine/types';
import { clearCaseStorageKeys } from '../store/storage';
import {
  useCampaignStore,
  type CampaignState,
} from '../store/useCampaignStore';
import { useDailyStore } from '../store/useDailyStore';
import type { EvidenceCard } from '../store/useEvidenceStore';
import { useHintStore } from '../store/useHintStore';
import type {
  CaseDefinition,
  CaseDispatch,
  CaseStageUnlock,
} from '../types/case';
import type {
  CaseHintTopic,
  HintTier,
  HintUsageSummary,
} from '../types/hints';
import type {
  DailySolveRecord,
  DailyStoreState,
  DetectiveRankProgress,
} from '../types/scoring';
import {
  CASE_HASH_PREFIX,
  PLAY_HASH_PREFIX,
  communityPayloadToCaseDefinition,
  decodeCaseFromUrlHash,
  isCommunityCaseId,
} from '../utils/caseShareCodec';
import {
  getDailyCaseForDate,
  isDailyCaseId,
  resolveDailyCaseById,
} from '../utils/dailyCase';
import { getVisibleHintTopics } from '../utils/hintUtils';
import { computeCareerTotalPoints, getDetectiveRank } from '../utils/ranks';
import {
  useSqliteEngine,
  type UseSqliteEngineReturn,
} from './useSqliteEngine';

export interface StageUnlockNotification {
  id: string;
  caseId: string;
  stageId: string;
  title: string;
  newTables: string[];
  dispatchId: string;
  dispatchSubject: string;
}

export interface PassphraseSubmitOutcome {
  ok: boolean;
  stage?: CaseStageUnlock;
  error?: string;
}

export interface UseCaseEngineReturn {
  cases: readonly CaseDefinition[];
  activeCase: CaseDefinition;
  nextCase: CaseDefinition | undefined;
  campaign: CampaignState;
  todayDateKey: string;
  todayDailyCase: CaseDefinition;
  dailyState: DailyStoreState;
  todayDailyResult: DailySolveRecord | undefined;
  careerTotalPoints: number;
  detectiveRank: DetectiveRankProgress;
  engine: UseSqliteEngineReturn;
  dispatches: CaseDispatch[];
  readDispatchIds: string[];
  unreadDispatchCount: number;
  unlockedStageIds: string[];
  unseenTableNames: string[];
  unlockToast: StageUnlockNotification | null;
  visibleHintTopics: CaseHintTopic[];
  hintUsageSummary: HintUsageSummary;
  getRevealedHintTiers: (topicId: string) => HintTier[];
  revealNextHintTier: (topicId: string) => HintTier | null;
  clearCaseHints: (caseId: string) => void;
  isCaseUnlocked: (caseId: string) => boolean;
  isCaseSolved: (caseId: string) => boolean;
  dismissUnlockToast: () => void;
  markDispatchRead: (dispatchId: string) => void;
  acknowledgeTable: (tableName: string) => void;
  evaluateQueryResult: (result: SqliteQueryResult) => Promise<CaseStageUnlock[]>;
  evaluatePinnedEvidence: (cards: readonly EvidenceCard[]) => Promise<CaseStageUnlock[]>;
  submitStagePassphrase: (
    stageId: string,
    input: string
  ) => Promise<PassphraseSubmitOutcome>;
  handleCaseSolved: (caseId: string) => string[];
  recordBestCaseScore: (caseId: string, score: number) => void;
  recordDailySolve: (record: DailySolveRecord) => DailyStoreState;
  switchCase: (caseId: string) => boolean;
  loadCommunityCase: (caseDef: CaseDefinition, syncUrlHash?: string) => void;
  exitCommunityCase: () => void;
  communityLoadError: string | null;
  dismissCommunityLoadError: () => void;
  resetCase: (caseId: string, onResetActiveCaseStores?: () => void) => void;
}

export function useCaseEngine(): UseCaseEngineReturn {
  const {
    campaign,
    setActiveCase,
    markCaseSolved,
    recordBestCaseScore,
    unlockStage,
    markDispatchRead: markCampaignDispatchRead,
    acknowledgeTable: acknowledgeCampaignTable,
    resetCaseCampaignState,
    isCaseUnlocked,
    isCaseSolved,
  } = useCampaignStore();

  const {
    todayDateKey,
    dailyState,
    todayResult: todayDailyResult,
    recordDailySolve,
  } = useDailyStore();

  const {
    revealNextTier,
    getRevealedTiers,
    getHintUsageSummary,
    clearCaseHints,
  } = useHintStore();

  const engine = useSqliteEngine();
  const [reloadNonce, setReloadNonce] = useState(0);
  const [activeCommunityCase, setActiveCommunityCase] =
    useState<CaseDefinition | null>(null);
  const [communityReadDispatchIds, setCommunityReadDispatchIds] = useState<
    Record<string, string[]>
  >({});
  const [communityLoadError, setCommunityLoadError] = useState<string | null>(
    null
  );
  const [unlockToast, setUnlockToast] =
    useState<StageUnlockNotification | null>(null);

  const todayDailyCase = useMemo(
    () => getDailyCaseForDate(todayDateKey),
    [todayDateKey]
  );

  const activeCase = useMemo(
    () =>
      activeCommunityCase ??
      getCaseById(campaign.activeCaseId) ??
      resolveDailyCaseById(campaign.activeCaseId) ??
      getCaseOrDefault(campaign.activeCaseId),
    [activeCommunityCase, campaign.activeCaseId]
  );

  const nextCase = useMemo(
    () =>
      activeCase.isDaily || activeCase.isCommunity
        ? undefined
        : getNextCaseFor(activeCase.id),
    [activeCase.id, activeCase.isDaily, activeCase.isCommunity]
  );

  const careerTotalPoints = useMemo(
    () =>
      computeCareerTotalPoints(
        campaign.bestScoresByCaseId,
        dailyState.resultsByDate
      ),
    [campaign.bestScoresByCaseId, dailyState.resultsByDate]
  );

  const detectiveRank = useMemo(
    () => getDetectiveRank(careerTotalPoints),
    [careerTotalPoints]
  );

  const unlockedStageIds = useMemo(
    () =>
      activeCase.isCommunity
        ? []
        : (campaign.unlockedStageIds[activeCase.id] ?? []),
    [campaign.unlockedStageIds, activeCase.id, activeCase.isCommunity]
  );

  const readDispatchIds = useMemo(
    () =>
      activeCase.isCommunity
        ? (communityReadDispatchIds[activeCase.id] ?? [])
        : (campaign.readDispatchIds[activeCase.id] ?? []),
    [
      activeCase.isCommunity,
      activeCase.id,
      communityReadDispatchIds,
      campaign.readDispatchIds,
    ]
  );

  const unseenTableNames = useMemo(
    () =>
      activeCase.isCommunity
        ? []
        : (campaign.unseenTableNames[activeCase.id] ?? []),
    [campaign.unseenTableNames, activeCase.id, activeCase.isCommunity]
  );

  const dispatches = useMemo<CaseDispatch[]>(() => {
    const unlockedSet = new Set(unlockedStageIds);
    const stageDispatches = activeCase.stages
      .filter((stage) => unlockedSet.has(stage.id))
      .map((stage) => stage.unlockDispatch);
    return [...activeCase.initialDispatches, ...stageDispatches];
  }, [activeCase, unlockedStageIds]);

  const unreadDispatchCount = useMemo(() => {
    const readSet = new Set(readDispatchIds);
    return dispatches.filter((d) => !readSet.has(d.id)).length;
  }, [dispatches, readDispatchIds]);

  const visibleHintTopics = useMemo(
    () => getVisibleHintTopics(activeCase.hints, unlockedStageIds),
    [activeCase.hints, unlockedStageIds]
  );

  const hintUsageSummary = useMemo(
    () => getHintUsageSummary(activeCase.id),
    [getHintUsageSummary, activeCase.id]
  );

  const getRevealedHintTiers = useCallback(
    (topicId: string) => getRevealedTiers(activeCase.id, topicId),
    [getRevealedTiers, activeCase.id]
  );

  const revealNextHintTier = useCallback(
    (topicId: string) => revealNextTier(activeCase.id, topicId),
    [revealNextTier, activeCase.id]
  );

  // Keep latest refs so async checkpoint evaluations never read stale state
  const campaignRef = useRef(campaign);
  campaignRef.current = campaign;
  const activeCaseRef = useRef(activeCase);
  activeCaseRef.current = activeCase;
  const inFlightStagesRef = useRef<Set<string>>(new Set());

  const { loadCase, applyStageSql } = engine;

  // Decode shared community case URL hash (#case=<encoded> or #/play/<encoded>) on boot & hashchange
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const handleHashRoute = async () => {
      const hash = window.location.hash.trim();
      if (
        !hash.startsWith(CASE_HASH_PREFIX) &&
        !hash.startsWith(PLAY_HASH_PREFIX)
      ) {
        return;
      }

      const decoded = await decodeCaseFromUrlHash(hash);
      if (cancelled) return;

      if (decoded.ok) {
        const def = communityPayloadToCaseDefinition(decoded.payload);
        setCommunityLoadError(null);
        setUnlockToast(null);
        setActiveCommunityCase(def);
        setReloadNonce((n) => n + 1);
      } else {
        setActiveCommunityCase(null);
        setCommunityLoadError(decoded.error);
      }
    };

    void handleHashRoute();
    const onHashChange = () => {
      void handleHashRoute();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      cancelled = true;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  // Load base SQLite archive + persisted unlocked stage SQLs on case change or reset
  useEffect(() => {
    let cancelled = false;
    const caseDef = activeCase;
    const persistedStages = caseDef.isCommunity
      ? new Set<string>()
      : new Set(campaignRef.current.unlockedStageIds[caseDef.id] ?? []);
    const activeStageSqls = caseDef.stages
      .filter((stage) => persistedStages.has(stage.id))
      .map((stage) => stage.unlockSql);

    inFlightStagesRef.current.clear();

    void (async () => {
      try {
        const baseSql = await caseDef.loadBaseSql();
        const attachedSources: AttachedCaseLoadInput[] = [];

        if (caseDef.attachedCases && caseDef.attachedCases.length > 0) {
          for (const spec of caseDef.attachedCases) {
            const attachedDef = getCaseById(spec.caseId);
            if (!attachedDef) continue;
            const attachedBase = await attachedDef.loadBaseSql();
            const attachedStages = spec.includeAllStages
              ? attachedDef.stages.map((stage) => stage.unlockSql)
              : [];
            attachedSources.push({
              schemaName: spec.schemaName,
              baseSource: attachedBase,
              stageSqls: attachedStages,
            });
          }
        }

        if (cancelled) return;
        await loadCase(
          baseSql,
          activeStageSqls,
          caseDef.defaultQuery,
          attachedSources
        );
      } catch {
        // Error state is handled inside useSqliteEngine
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeCase, reloadNonce, loadCase]);

  const applyAndPersistStage = useCallback(
    async (
      caseDef: CaseDefinition,
      stage: CaseStageUnlock
    ): Promise<boolean> => {
      const lockKey = `${caseDef.id}::${stage.id}`;
      const alreadyUnlocked = (
        campaignRef.current.unlockedStageIds[caseDef.id] ?? []
      ).includes(stage.id);

      if (alreadyUnlocked || inFlightStagesRef.current.has(lockKey)) {
        return false;
      }

      inFlightStagesRef.current.add(lockKey);
      try {
        const updatedSchema = await applyStageSql(stage.unlockSql);
        if (!updatedSchema) {
          return false;
        }
        // Guard against case switch mid-flight
        if (activeCaseRef.current.id !== caseDef.id) {
          return false;
        }

        unlockStage(caseDef.id, stage.id, stage.newTables);
        setUnlockToast({
          id: `${caseDef.id}-${stage.id}-${Date.now()}`,
          caseId: caseDef.id,
          stageId: stage.id,
          title: stage.title,
          newTables: [...stage.newTables],
          dispatchId: stage.unlockDispatch.id,
          dispatchSubject: stage.unlockDispatch.subject,
        });
        return true;
      } finally {
        inFlightStagesRef.current.delete(lockKey);
      }
    },
    [applyStageSql, unlockStage]
  );

  const evaluateQueryResult = useCallback(
    async (result: SqliteQueryResult): Promise<CaseStageUnlock[]> => {
      const caseDef = activeCaseRef.current;
      const unlockedSet = new Set(
        campaignRef.current.unlockedStageIds[caseDef.id] ?? []
      );
      const matched = await evaluateQueryStages(
        caseDef.stages,
        unlockedSet,
        caseDef.accusation.salt,
        result
      );
      const newlyApplied: CaseStageUnlock[] = [];
      for (const stage of matched) {
        const ok = await applyAndPersistStage(caseDef, stage);
        if (ok) {
          newlyApplied.push(stage);
        }
      }
      return newlyApplied;
    },
    [applyAndPersistStage]
  );

  const evaluatePinnedEvidence = useCallback(
    async (cards: readonly EvidenceCard[]): Promise<CaseStageUnlock[]> => {
      const caseDef = activeCaseRef.current;
      const unlockedSet = new Set(
        campaignRef.current.unlockedStageIds[caseDef.id] ?? []
      );
      const matched = await evaluatePinnedEvidenceStages(
        caseDef.stages,
        unlockedSet,
        caseDef.accusation.salt,
        cards
      );
      const newlyApplied: CaseStageUnlock[] = [];
      for (const stage of matched) {
        const ok = await applyAndPersistStage(caseDef, stage);
        if (ok) {
          newlyApplied.push(stage);
        }
      }
      return newlyApplied;
    },
    [applyAndPersistStage]
  );

  const submitStagePassphrase = useCallback(
    async (
      stageId: string,
      input: string
    ): Promise<PassphraseSubmitOutcome> => {
      const caseDef = activeCaseRef.current;
      const unlockedSet = new Set(
        campaignRef.current.unlockedStageIds[caseDef.id] ?? []
      );

      if (unlockedSet.has(stageId)) {
        const existing = caseDef.stages.find((s) => s.id === stageId);
        return { ok: true, stage: existing };
      }

      if (!input.trim()) {
        return {
          ok: false,
          error: 'Enter a cipher tag or passphrase from the case database.',
        };
      }

      const matched = await evaluatePassphraseStage(
        caseDef.stages,
        unlockedSet,
        caseDef.accusation.salt,
        stageId,
        input
      );

      if (!matched) {
        return {
          ok: false,
          error:
            'Decryption key rejected. Verify the exact token in the case records.',
        };
      }

      const applied = await applyAndPersistStage(caseDef, matched);
      if (!applied) {
        return {
          ok: false,
          error: 'Could not mount the decrypted archive. Please retry.',
        };
      }

      return { ok: true, stage: matched };
    },
    [applyAndPersistStage]
  );

  const dismissUnlockToast = useCallback(() => {
    setUnlockToast(null);
  }, []);

  const markDispatchRead = useCallback(
    (dispatchId: string) => {
      if (activeCase.isCommunity) {
        setCommunityReadDispatchIds((prev) => {
          const existing = prev[activeCase.id] ?? [];
          if (existing.includes(dispatchId)) return prev;
          return {
            ...prev,
            [activeCase.id]: [...existing, dispatchId],
          };
        });
        return;
      }
      markCampaignDispatchRead(activeCase.id, dispatchId);
    },
    [activeCase.id, activeCase.isCommunity, markCampaignDispatchRead]
  );

  const acknowledgeTable = useCallback(
    (tableName: string) => {
      if (activeCase.isCommunity) return;
      acknowledgeCampaignTable(activeCase.id, tableName);
    },
    [activeCase.id, activeCase.isCommunity, acknowledgeCampaignTable]
  );

  const handleCaseSolved = useCallback(
    (caseId: string): string[] => {
      if (isCommunityCaseId(caseId)) return [];
      return markCaseSolved(caseId);
    },
    [markCaseSolved]
  );

  const clearCommunityHashIfPresent = useCallback(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash.trim();
    if (
      hash.startsWith(CASE_HASH_PREFIX) ||
      hash.startsWith(PLAY_HASH_PREFIX)
    ) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`
      );
    }
  }, []);

  const loadCommunityCase = useCallback(
    (caseDef: CaseDefinition, syncUrlHash?: string) => {
      setCommunityLoadError(null);
      setUnlockToast(null);
      setActiveCommunityCase(caseDef);
      setReloadNonce((n) => n + 1);
      if (syncUrlHash && typeof window !== 'undefined') {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}${syncUrlHash}`
        );
      }
    },
    []
  );

  const exitCommunityCase = useCallback(() => {
    setActiveCommunityCase(null);
    setCommunityLoadError(null);
    setUnlockToast(null);
    clearCommunityHashIfPresent();
  }, [clearCommunityHashIfPresent]);

  const dismissCommunityLoadError = useCallback(() => {
    setCommunityLoadError(null);
    clearCommunityHashIfPresent();
  }, [clearCommunityHashIfPresent]);

  const switchCase = useCallback(
    (caseId: string): boolean => {
      if (!isDailyCaseId(caseId) && !getCaseById(caseId)) return false;
      setUnlockToast(null);
      setActiveCommunityCase(null);
      setCommunityLoadError(null);
      clearCommunityHashIfPresent();
      return setActiveCase(caseId);
    },
    [setActiveCase, clearCommunityHashIfPresent]
  );

  const resetCase = useCallback(
    (caseId: string, onResetActiveCaseStores?: () => void) => {
      clearCaseStorageKeys(caseId);
      clearCaseHints(caseId);
      if (isCommunityCaseId(caseId)) {
        setCommunityReadDispatchIds((prev) => {
          const next = { ...prev };
          delete next[caseId];
          return next;
        });
      } else {
        // Update ref immediately before reloadNonce triggers so loadCase sees empty unlocked stages
        const nextStages = { ...campaignRef.current.unlockedStageIds };
        delete nextStages[caseId];
        campaignRef.current = {
          ...campaignRef.current,
          unlockedStageIds: nextStages,
        };
        resetCaseCampaignState(caseId);
      }

      if (caseId === activeCaseRef.current.id) {
        setUnlockToast(null);
        onResetActiveCaseStores?.();
        setReloadNonce((n) => n + 1);
      }
    },
    [clearCaseHints, resetCaseCampaignState]
  );

  return {
    cases: CASE_REGISTRY,
    activeCase,
    nextCase,
    campaign,
    todayDateKey,
    todayDailyCase,
    dailyState,
    todayDailyResult,
    careerTotalPoints,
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
    clearCaseHints,
    isCaseUnlocked,
    isCaseSolved,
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
    exitCommunityCase,
    communityLoadError,
    dismissCommunityLoadError,
    resetCase,
  };
}
