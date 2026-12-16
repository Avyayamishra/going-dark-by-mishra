import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HintTier,
  HintUsageSummary,
  RevealedHintRecord,
} from '../types/hints';
import { computeHintUsageSummary } from '../utils/hintUtils';
import {
  hintsStorageKey,
  readStorageRaw,
  writeStorage,
  type StorageBackend,
} from './storage';

export type RevealedHintsByCase = Record<string, RevealedHintRecord[]>;

function isValidTier(value: unknown): value is HintTier {
  return value === 1 || value === 2 || value === 3;
}

/**
 * Safely parses persisted hint records from `going-dark:v1:hints`,
 * deduplicating any duplicate (topicId, tier) entries and filtering invalid rows.
 */
export function parsePersistedHints(raw: string | null): RevealedHintsByCase {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const result: RevealedHintsByCase = {};
    for (const [caseId, list] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (!caseId || !Array.isArray(list)) continue;
      const seen = new Set<string>();
      const cleaned: RevealedHintRecord[] = [];

      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Partial<RevealedHintRecord>;
        if (typeof rec.topicId !== 'string' || !rec.topicId.trim()) continue;
        if (!isValidTier(rec.tier)) continue;

        const key = `${rec.topicId}::${rec.tier}`;
        if (seen.has(key)) continue;
        seen.add(key);

        cleaned.push({
          topicId: rec.topicId,
          tier: rec.tier,
          revealedAt:
            typeof rec.revealedAt === 'number' && Number.isFinite(rec.revealedAt)
              ? rec.revealedAt
              : 0,
        });
      }

      if (cleaned.length > 0) {
        result[caseId] = cleaned;
      }
    }

    return result;
  } catch {
    return {};
  }
}

/**
 * Returns the sorted list of revealed tiers (e.g., [1], [1, 2], [1, 2, 3])
 * for a given case and topic.
 */
export function getRevealedTiersInState(
  state: RevealedHintsByCase,
  caseId: string,
  topicId: string
): HintTier[] {
  const records = state[caseId];
  if (!records || records.length === 0) return [];

  const tiers = new Set<HintTier>();
  for (const rec of records) {
    if (rec.topicId === topicId && isValidTier(rec.tier)) {
      tiers.add(rec.tier);
    }
  }

  return Array.from(tiers).sort((a, b) => a - b) as HintTier[];
}

/**
 * Strictly enforces sequential tier unlocks (1 -> 2 -> 3).
 * Idempotent: never duplicates an existing (topicId, tier) record and returns
 * `revealedTier: null` once all 3 tiers have been revealed.
 */
export function revealNextTierInState(
  state: RevealedHintsByCase,
  caseId: string,
  topicId: string,
  now: number = Date.now()
): { state: RevealedHintsByCase; revealedTier: HintTier | null } {
  if (!caseId || !topicId) {
    return { state, revealedTier: null };
  }

  const revealed = getRevealedTiersInState(state, caseId, topicId);
  let nextTier: HintTier | null = null;
  if (!revealed.includes(1)) nextTier = 1;
  else if (!revealed.includes(2)) nextTier = 2;
  else if (!revealed.includes(3)) nextTier = 3;

  if (nextTier === null) {
    return { state, revealedTier: null };
  }

  const existing = state[caseId] ?? [];
  const nextRecord: RevealedHintRecord = {
    topicId,
    tier: nextTier,
    revealedAt: now,
  };

  return {
    state: {
      ...state,
      [caseId]: [...existing, nextRecord],
    },
    revealedTier: nextTier,
  };
}

export function getHintUsageSummaryInState(
  state: RevealedHintsByCase,
  caseId: string
): HintUsageSummary {
  return computeHintUsageSummary(state[caseId] ?? []);
}

export function clearCaseHintsInState(
  state: RevealedHintsByCase,
  caseId: string
): RevealedHintsByCase {
  if (!(caseId in state)) return state;
  const next = { ...state };
  delete next[caseId];
  return next;
}

export function loadHintsState(backend?: StorageBackend): RevealedHintsByCase {
  return parsePersistedHints(readStorageRaw(hintsStorageKey(), backend));
}

export interface UseHintStoreReturn {
  revealedByCase: RevealedHintsByCase;
  revealNextTier: (caseId: string, topicId: string) => HintTier | null;
  getRevealedTiers: (caseId: string, topicId: string) => HintTier[];
  getHintUsageSummary: (caseId: string) => HintUsageSummary;
  clearCaseHints: (caseId: string) => void;
}

export function useHintStore(): UseHintStoreReturn {
  const [revealedByCase, setRevealedByCase] = useState<RevealedHintsByCase>(() =>
    loadHintsState()
  );
  const stateRef = useRef(revealedByCase);
  stateRef.current = revealedByCase;

  useEffect(() => {
    writeStorage(hintsStorageKey(), revealedByCase);
  }, [revealedByCase]);

  const revealNextTier = useCallback(
    (caseId: string, topicId: string): HintTier | null => {
      const outcome = revealNextTierInState(stateRef.current, caseId, topicId);
      if (outcome.revealedTier !== null) {
        stateRef.current = outcome.state;
        setRevealedByCase(outcome.state);
      }
      return outcome.revealedTier;
    },
    []
  );

  const getRevealedTiers = useCallback(
    (caseId: string, topicId: string): HintTier[] =>
      getRevealedTiersInState(revealedByCase, caseId, topicId),
    [revealedByCase]
  );

  const getHintUsageSummary = useCallback(
    (caseId: string): HintUsageSummary =>
      getHintUsageSummaryInState(revealedByCase, caseId),
    [revealedByCase]
  );

  const clearCaseHints = useCallback((caseId: string) => {
    const next = clearCaseHintsInState(stateRef.current, caseId);
    stateRef.current = next;
    setRevealedByCase(next);
  }, []);

  return {
    revealedByCase,
    revealNextTier,
    getRevealedTiers,
    getHintUsageSummary,
    clearCaseHints,
  };
}
