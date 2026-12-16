import { describe, expect, it } from 'vitest';
import {
  clearCaseHintsInState,
  getHintUsageSummaryInState,
  getRevealedTiersInState,
  loadHintsState,
  parsePersistedHints,
  revealNextTierInState,
  type RevealedHintsByCase,
} from './useHintStore';
import {
  hintsStorageKey,
  writeStorage,
  type StorageBackend,
} from './storage';

function createMemoryStorage(): StorageBackend {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('useHintStore pure reducers & persistence', () => {
  it('enforces strictly sequential 1 -> 2 -> 3 reveals and idempotency after tier 3', () => {
    let state: RevealedHintsByCase = {};
    const caseId = 'case-01-vanishing';
    const topicId = 'c01-vault-overrides';

    expect(getRevealedTiersInState(state, caseId, topicId)).toEqual([]);

    const step1 = revealNextTierInState(state, caseId, topicId, 1000);
    expect(step1.revealedTier).toBe(1);
    state = step1.state;
    expect(getRevealedTiersInState(state, caseId, topicId)).toEqual([1]);

    const step2 = revealNextTierInState(state, caseId, topicId, 2000);
    expect(step2.revealedTier).toBe(2);
    state = step2.state;
    expect(getRevealedTiersInState(state, caseId, topicId)).toEqual([1, 2]);

    const step3 = revealNextTierInState(state, caseId, topicId, 3000);
    expect(step3.revealedTier).toBe(3);
    state = step3.state;
    expect(getRevealedTiersInState(state, caseId, topicId)).toEqual([1, 2, 3]);

    // 4th attempt is idempotent: returns null and does not mutate or duplicate records
    const step4 = revealNextTierInState(state, caseId, topicId, 4000);
    expect(step4.revealedTier).toBeNull();
    expect(step4.state).toBe(state);
    expect(state[caseId]).toHaveLength(3);

    const summary = getHintUsageSummaryInState(state, caseId);
    expect(summary).toEqual({
      totalRevealed: 3,
      tier1Count: 1,
      tier2Count: 1,
      tier3Count: 1,
      penaltyPoints: 7,
      cleanSolve: false,
    });
  });

  it('isolates hint usage per case and clears only the target case on reset', () => {
    let state: RevealedHintsByCase = {};
    state = revealNextTierInState(state, 'case-01-vanishing', 'c01-vault-overrides', 100).state;
    state = revealNextTierInState(state, 'case-01-vanishing', 'c01-vault-overrides', 200).state;
    state = revealNextTierInState(state, 'case-02-dead-drop', 'c02-manifest-diversion', 300).state;

    expect(getHintUsageSummaryInState(state, 'case-01-vanishing').totalRevealed).toBe(2);
    expect(getHintUsageSummaryInState(state, 'case-02-dead-drop').totalRevealed).toBe(1);

    const afterClear = clearCaseHintsInState(state, 'case-02-dead-drop');
    expect(getHintUsageSummaryInState(afterClear, 'case-02-dead-drop')).toEqual({
      totalRevealed: 0,
      tier1Count: 0,
      tier2Count: 0,
      tier3Count: 0,
      penaltyPoints: 0,
      cleanSolve: true,
    });
    expect(getHintUsageSummaryInState(afterClear, 'case-01-vanishing').totalRevealed).toBe(2);
    expect(getRevealedTiersInState(afterClear, 'case-01-vanishing', 'c01-vault-overrides')).toEqual([1, 2]);
  });

  it('persists and restores cleanly under going-dark:v1:hints', () => {
    const backend = createMemoryStorage();
    expect(hintsStorageKey()).toBe('going-dark:v1:hints');

    let state: RevealedHintsByCase = {};
    state = revealNextTierInState(state, 'case-01-vanishing', 'c01-burner-tower', 1234).state;
    writeStorage(hintsStorageKey(), state, backend);

    const reloaded = loadHintsState(backend);
    expect(reloaded).toEqual({
      'case-01-vanishing': [
        { topicId: 'c01-burner-tower', tier: 1, revealedAt: 1234 },
      ],
    });
  });

  it('safely recovers from corrupted JSON, invalid tiers, and duplicates', () => {
    expect(parsePersistedHints(null)).toEqual({});
    expect(parsePersistedHints('{broken-json')).toEqual({});
    expect(parsePersistedHints('[]')).toEqual({});

    const noisy = JSON.stringify({
      'case-01-vanishing': [
        { topicId: 'c01-vault-overrides', tier: 1, revealedAt: 10 },
        { topicId: 'c01-vault-overrides', tier: 1, revealedAt: 20 },
        { topicId: 'c01-vault-overrides', tier: 4, revealedAt: 30 },
        { topicId: '', tier: 2, revealedAt: 40 },
        null,
        { topicId: 'c01-vault-overrides', tier: 2, revealedAt: 'bad' },
      ],
      'case-bad': 'not-an-array',
    });

    const parsed = parsePersistedHints(noisy);
    expect(parsed).toEqual({
      'case-01-vanishing': [
        { topicId: 'c01-vault-overrides', tier: 1, revealedAt: 10 },
        { topicId: 'c01-vault-overrides', tier: 2, revealedAt: 0 },
      ],
    });
  });
});
