import { useCallback, useEffect, useState } from 'react';
import {
  CASE_REGISTRY,
  DEFAULT_CASE_ID,
  getCaseById,
  getCasePrerequisites,
  getUnlockedCasesForSolvedSet,
} from '../cases/registry';
import { isDailyCaseId } from '../utils/dailyCase';
import {
  campaignStorageKey,
  readStorageRaw,
  writeStorage,
  type StorageBackend,
} from './storage';

export interface CampaignState {
  activeCaseId: string;
  unlockedCaseIds: string[];
  solvedCaseIds: string[];
  unlockedStageIds: Record<string, string[]>;
  readDispatchIds: Record<string, string[]>;
  unseenTableNames: Record<string, string[]>;
  /** Highest score achieved per case ID — preserved even if a case is reset */
  bestScoresByCaseId: Record<string, number>;
}

const VALID_CASE_IDS = new Set(CASE_REGISTRY.map((c) => c.id));

function uniqueStrings(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}

export function createInitialCampaignState(): CampaignState {
  const initiallyUnlocked = CASE_REGISTRY.filter(
    (c) => getCasePrerequisites(c).length === 0
  ).map((c) => c.id);
  return {
    activeCaseId: DEFAULT_CASE_ID,
    unlockedCaseIds:
      initiallyUnlocked.length > 0 ? initiallyUnlocked : [DEFAULT_CASE_ID],
    solvedCaseIds: [],
    unlockedStageIds: {},
    readDispatchIds: {},
    unseenTableNames: {},
    bestScoresByCaseId: {},
  };
}

function sanitizeScoreMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (
      key.length > 0 &&
      typeof val === 'number' &&
      Number.isFinite(val) &&
      val > 0
    ) {
      result[key] = Math.round(val);
    }
  }
  return result;
}

function sanitizeStringListMap(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string[]> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(val)) {
      const cleaned = uniqueStrings(
        val.filter((item): item is string => typeof item === 'string' && item.length > 0)
      );
      if (cleaned.length > 0) {
        result[key] = cleaned;
      }
    }
  }
  return result;
}

export function parsePersistedCampaignState(raw: string | null): CampaignState {
  const initial = createInitialCampaignState();
  if (!raw) return initial;

  try {
    const parsed = JSON.parse(raw) as Partial<CampaignState>;
    if (!parsed || typeof parsed !== 'object') return initial;

    const solvedCaseIds = Array.isArray(parsed.solvedCaseIds)
      ? uniqueStrings(
          parsed.solvedCaseIds.filter(
            (id): id is string => typeof id === 'string' && VALID_CASE_IDS.has(id)
          )
        )
      : [];

    const rawUnlocked = Array.isArray(parsed.unlockedCaseIds)
      ? parsed.unlockedCaseIds.filter(
          (id): id is string => typeof id === 'string' && VALID_CASE_IDS.has(id)
        )
      : [];

    // Ensure default base cases and cases whose prerequisites are met are always unlocked
    const satisfiedUnlocks = getUnlockedCasesForSolvedSet(solvedCaseIds).map(
      (c) => c.id
    );
    const unlockedCaseIds = uniqueStrings([
      ...initial.unlockedCaseIds,
      ...rawUnlocked,
      ...satisfiedUnlocks,
    ]);

    const activeCaseId =
      typeof parsed.activeCaseId === 'string' &&
      (unlockedCaseIds.includes(parsed.activeCaseId) ||
        isDailyCaseId(parsed.activeCaseId))
        ? parsed.activeCaseId
        : initial.activeCaseId;

    return {
      activeCaseId,
      unlockedCaseIds,
      solvedCaseIds,
      unlockedStageIds: sanitizeStringListMap(parsed.unlockedStageIds),
      readDispatchIds: sanitizeStringListMap(parsed.readDispatchIds),
      unseenTableNames: sanitizeStringListMap(parsed.unseenTableNames),
      bestScoresByCaseId: sanitizeScoreMap(parsed.bestScoresByCaseId),
    };
  } catch {
    return initial;
  }
}

export function setActiveCaseInCampaign(
  state: CampaignState,
  caseId: string
): CampaignState {
  const isAllowed =
    (VALID_CASE_IDS.has(caseId) && state.unlockedCaseIds.includes(caseId)) ||
    isDailyCaseId(caseId);
  if (!isAllowed) {
    return state;
  }
  if (state.activeCaseId === caseId) return state;
  return {
    ...state,
    activeCaseId: caseId,
  };
}

/**
 * Records the highest achieved score for any case ID (never lowers an existing high score).
 */
export function recordBestScoreInCampaign(
  state: CampaignState,
  caseId: string,
  score: number
): CampaignState {
  if (!caseId || typeof score !== 'number' || !Number.isFinite(score) || score <= 0) {
    return state;
  }
  const rounded = Math.round(score);
  const existing = state.bestScoresByCaseId[caseId] ?? 0;
  if (rounded <= existing) {
    return state;
  }
  return {
    ...state,
    bestScoresByCaseId: {
      ...state.bestScoresByCaseId,
      [caseId]: rounded,
    },
  };
}

export function markCaseSolvedInCampaign(
  state: CampaignState,
  caseId: string
): { state: CampaignState; newlyUnlockedCaseIds: string[] } {
  if (!VALID_CASE_IDS.has(caseId)) {
    return { state, newlyUnlockedCaseIds: [] };
  }

  const nextSolved = state.solvedCaseIds.includes(caseId)
    ? state.solvedCaseIds
    : [...state.solvedCaseIds, caseId];

  const satisfiedIds = getUnlockedCasesForSolvedSet(nextSolved).map((c) => c.id);
  const newlyUnlockedCaseIds = satisfiedIds.filter(
    (id) => !state.unlockedCaseIds.includes(id)
  );
  const nextUnlocked = uniqueStrings([
    ...state.unlockedCaseIds,
    ...satisfiedIds,
  ]);

  if (
    nextSolved === state.solvedCaseIds &&
    newlyUnlockedCaseIds.length === 0
  ) {
    return { state, newlyUnlockedCaseIds: [] };
  }

  return {
    state: {
      ...state,
      solvedCaseIds: nextSolved,
      unlockedCaseIds: nextUnlocked,
    },
    newlyUnlockedCaseIds,
  };
}

export function unlockStageInCampaign(
  state: CampaignState,
  caseId: string,
  stageId: string,
  newTables: readonly string[] = []
): CampaignState {
  const existingStages = state.unlockedStageIds[caseId] ?? [];
  if (existingStages.includes(stageId)) {
    return state;
  }

  const existingUnseen = state.unseenTableNames[caseId] ?? [];
  const nextUnseen = uniqueStrings([...existingUnseen, ...newTables]);

  return {
    ...state,
    unlockedStageIds: {
      ...state.unlockedStageIds,
      [caseId]: [...existingStages, stageId],
    },
    unseenTableNames:
      nextUnseen.length > 0
        ? {
            ...state.unseenTableNames,
            [caseId]: nextUnseen,
          }
        : state.unseenTableNames,
  };
}

export function markDispatchReadInCampaign(
  state: CampaignState,
  caseId: string,
  dispatchId: string
): CampaignState {
  const existing = state.readDispatchIds[caseId] ?? [];
  if (existing.includes(dispatchId)) return state;

  return {
    ...state,
    readDispatchIds: {
      ...state.readDispatchIds,
      [caseId]: [...existing, dispatchId],
    },
  };
}

export function acknowledgeTableInCampaign(
  state: CampaignState,
  caseId: string,
  tableName: string
): CampaignState {
  const existing = state.unseenTableNames[caseId] ?? [];
  if (!existing.includes(tableName)) return state;

  const filtered = existing.filter((name) => name !== tableName);
  const nextUnseen = { ...state.unseenTableNames };
  if (filtered.length > 0) {
    nextUnseen[caseId] = filtered;
  } else {
    delete nextUnseen[caseId];
  }

  return {
    ...state,
    unseenTableNames: nextUnseen,
  };
}

/**
 * Resets ONLY the targeted case's stages, dispatches, unseen tables, and
 * solved badge while preserving all other cases' state and unlocked status.
 */
export function resetCaseInCampaign(
  state: CampaignState,
  caseId: string
): CampaignState {
  const nextStages = { ...state.unlockedStageIds };
  delete nextStages[caseId];

  const nextDispatches = { ...state.readDispatchIds };
  delete nextDispatches[caseId];

  const nextUnseen = { ...state.unseenTableNames };
  delete nextUnseen[caseId];

  return {
    ...state,
    solvedCaseIds: state.solvedCaseIds.filter((id) => id !== caseId),
    unlockedStageIds: nextStages,
    readDispatchIds: nextDispatches,
    unseenTableNames: nextUnseen,
  };
}

export function loadCampaignState(backend?: StorageBackend): CampaignState {
  const raw = readStorageRaw(campaignStorageKey(), backend);
  const parsed = parsePersistedCampaignState(raw);

  // Sync solved status if any case was already solved in its legacy/per-case progress store
  let synced = parsed;
  for (const def of CASE_REGISTRY) {
    const progressRaw = readStorageRaw(
      `going-dark:v1:progress:${def.id}`,
      backend,
      [`going-dark.case-progress.${def.id}.v1`]
    );
    if (progressRaw) {
      try {
        const progressObj = JSON.parse(progressRaw) as {
          status?: string;
          solvedSnapshot?: { scoreBreakdown?: { totalScore?: number } };
        };
        if (progressObj?.status === 'solved') {
          synced = markCaseSolvedInCampaign(synced, def.id).state;
          const persistedScore = progressObj.solvedSnapshot?.scoreBreakdown?.totalScore;
          if (typeof persistedScore === 'number' && persistedScore > 0) {
            synced = recordBestScoreInCampaign(synced, def.id, persistedScore);
          }
        }
      } catch {
        // Ignore corrupt progress JSON
      }
    }
  }
  return synced;
}

export interface UseCampaignStoreReturn {
  campaign: CampaignState;
  setActiveCase: (caseId: string) => boolean;
  markCaseSolved: (caseId: string) => string[];
  recordBestCaseScore: (caseId: string, score: number) => void;
  unlockStage: (caseId: string, stageId: string, newTables?: readonly string[]) => void;
  markDispatchRead: (caseId: string, dispatchId: string) => void;
  acknowledgeTable: (caseId: string, tableName: string) => void;
  resetCaseCampaignState: (caseId: string) => void;
  isCaseUnlocked: (caseId: string) => boolean;
  isCaseSolved: (caseId: string) => boolean;
}

export function useCampaignStore(): UseCampaignStoreReturn {
  const [campaign, setCampaign] = useState<CampaignState>(() =>
    loadCampaignState()
  );

  useEffect(() => {
    writeStorage(campaignStorageKey(), campaign);
  }, [campaign]);

  const setActiveCase = useCallback((caseId: string): boolean => {
    const isDaily = isDailyCaseId(caseId);
    if (!isDaily && !getCaseById(caseId)) return false;
    let switched = false;
    setCampaign((prev) => {
      if (!isDaily && !prev.unlockedCaseIds.includes(caseId)) return prev;
      switched = true;
      return setActiveCaseInCampaign(prev, caseId);
    });
    return switched;
  }, []);

  const markCaseSolved = useCallback((caseId: string): string[] => {
    let newlyUnlocked: string[] = [];
    setCampaign((prev) => {
      const outcome = markCaseSolvedInCampaign(prev, caseId);
      newlyUnlocked = outcome.newlyUnlockedCaseIds;
      return outcome.state;
    });
    return newlyUnlocked;
  }, []);

  const recordBestCaseScore = useCallback((caseId: string, score: number) => {
    setCampaign((prev) => recordBestScoreInCampaign(prev, caseId, score));
  }, []);

  const unlockStage = useCallback(
    (caseId: string, stageId: string, newTables: readonly string[] = []) => {
      setCampaign((prev) =>
        unlockStageInCampaign(prev, caseId, stageId, newTables)
      );
    },
    []
  );

  const markDispatchRead = useCallback((caseId: string, dispatchId: string) => {
    setCampaign((prev) => markDispatchReadInCampaign(prev, caseId, dispatchId));
  }, []);

  const acknowledgeTable = useCallback((caseId: string, tableName: string) => {
    setCampaign((prev) => acknowledgeTableInCampaign(prev, caseId, tableName));
  }, []);

  const resetCaseCampaignState = useCallback((caseId: string) => {
    setCampaign((prev) => resetCaseInCampaign(prev, caseId));
  }, []);

  const isCaseUnlocked = useCallback(
    (caseId: string) =>
      isDailyCaseId(caseId) || campaign.unlockedCaseIds.includes(caseId),
    [campaign.unlockedCaseIds]
  );

  const isCaseSolved = useCallback(
    (caseId: string) => campaign.solvedCaseIds.includes(caseId),
    [campaign.solvedCaseIds]
  );

  return {
    campaign,
    setActiveCase,
    markCaseSolved,
    recordBestCaseScore,
    unlockStage,
    markDispatchRead,
    acknowledgeTable,
    resetCaseCampaignState,
    isCaseUnlocked,
    isCaseSolved,
  };
}
