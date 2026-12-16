import { describe, expect, it } from 'vitest';
import {
  ATTEMPT_COOLDOWN_MS,
  createInitialCaseProgress,
  formatElapsedDuration,
  formatOrdinalAttempt,
  getCooldownRemainingMs,
  markCaseSolvedInProgress,
  parsePersistedCaseProgress,
  pruneDraftEvidenceIds,
  recordFailedAttemptInProgress,
  toggleDraftEvidenceCardInProgress,
  updateDraftInProgress,
} from './useCaseProgressStore';

const CASE_ID = 'case-01';

describe('useCaseProgressStore pure state & persistence', () => {
  it('initializes open case progress and persists draft updates cleanly across reloads', () => {
    const startTs = 1700000000000;
    let state = createInitialCaseProgress(CASE_ID, startTs);
    expect(state.status).toBe('open');
    expect(state.startedAt).toBe(startTs);
    expect(state.attempts).toBe(0);

    state = updateDraftInProgress(state, {
      suspectId: 'suspect-102',
      motiveId: 'motive-vault-extraction',
      methodId: 'method-override-blackout',
    });
    state = toggleDraftEvidenceCardInProgress(state, 'ev-1');
    state = toggleDraftEvidenceCardInProgress(state, 'ev-2');
    // Toggling ev-1 again removes it
    state = toggleDraftEvidenceCardInProgress(state, 'ev-1');
    expect(state.draft.evidenceCardIds).toEqual(['ev-2']);

    const restored = parsePersistedCaseProgress(
      JSON.stringify(state),
      CASE_ID,
      startTs + 5000
    );
    expect(restored).toEqual(state);

    // Corrupt localStorage falls back safely
    const fallback = parsePersistedCaseProgress('{broken json', CASE_ID, startTs);
    expect(fallback.status).toBe('open');
    expect(fallback.attempts).toBe(0);
    expect(fallback.draft.suspectId).toBe('');
  });

  it('prunes unpinned evidenceCardIds from the accusation draft automatically', () => {
    let state = createInitialCaseProgress(CASE_ID, 1700000000000);
    state = updateDraftInProgress(state, {
      suspectId: 'suspect-102',
      evidenceCardIds: ['ev-1', 'ev-2', 'ev-3'],
    });

    // When ev-2 is unpinned from the Evidence Board, only ev-1 and ev-3 remain
    const pruned = pruneDraftEvidenceIds(state, new Set(['ev-1', 'ev-3']));
    expect(pruned.draft.evidenceCardIds).toEqual(['ev-1', 'ev-3']);

    // Reference stays stable when nothing needs pruning
    const unchanged = pruneDraftEvidenceIds(pruned, new Set(['ev-1', 'ev-3']));
    expect(unchanged).toBe(pruned);
  });

  it('tracks failed attempts and enforces the 3-second post-failure cooldown', () => {
    const startTs = 1700000000000;
    let state = createInitialCaseProgress(CASE_ID, startTs);
    expect(getCooldownRemainingMs(state, startTs + 100)).toBe(0);

    const failTs = startTs + 12000;
    state = recordFailedAttemptInProgress(state, failTs);
    expect(state.attempts).toBe(1);
    expect(state.lastAttemptAt).toBe(failTs);

    // Immediately after failure: full 3s cooldown
    expect(getCooldownRemainingMs(state, failTs)).toBe(ATTEMPT_COOLDOWN_MS);
    // 1.2s later: 1.8s remaining
    expect(getCooldownRemainingMs(state, failTs + 1200)).toBe(
      ATTEMPT_COOLDOWN_MS - 1200
    );
    // At or past 3s: cooldown expires
    expect(getCooldownRemainingMs(state, failTs + ATTEMPT_COOLDOWN_MS)).toBe(0);
    expect(getCooldownRemainingMs(state, failTs + 5000)).toBe(0);
  });

  it('transitions cleanly to solved state, captures metrics snapshot, and persists across reloads', () => {
    const startTs = 1700000000000;
    let state = createInitialCaseProgress(CASE_ID, startTs);
    state = updateDraftInProgress(state, {
      suspectId: 'suspect-102',
      motiveId: 'motive-vault-extraction',
      methodId: 'method-override-blackout',
      evidenceCardIds: ['ev-402', 'ev-901'],
    });
    // Record one failed attempt first
    state = recordFailedAttemptInProgress(state, startTs + 60_000);

    // Solve 2m 15s after start
    const solveTs = startTs + 135_000;
    state = markCaseSolvedInProgress(state, {
      queriesRun: 6,
      evidencePinned: 3,
      attachedEvidence: [
        {
          id: 'ev-402',
          title: 'Marcus Vance — Meridian Vault C',
          type: 'row',
          preview: 'event_id=402 · swiped_at=2026-11-14 23:38:47',
        },
        {
          id: 'ev-901',
          title: 'Call · +1-555-0194',
          type: 'row',
          preview: 'call_id=901 · called_at=2026-11-14 23:37:52',
        },
      ],
      now: solveTs,
    });

    expect(state.status).toBe('solved');
    expect(state.solvedAt).toBe(solveTs);
    expect(state.attempts).toBe(2);
    expect(getCooldownRemainingMs(state, solveTs)).toBe(0);
    expect(state.solvedSnapshot).toEqual({
      draft: {
        suspectId: 'suspect-102',
        motiveId: 'motive-vault-extraction',
        methodId: 'method-override-blackout',
        evidenceCardIds: ['ev-402', 'ev-901'],
      },
      queriesRun: 6,
      evidencePinned: 3,
      attempts: 2,
      elapsedMs: 135_000,
      attachedEvidence: [
        {
          id: 'ev-402',
          title: 'Marcus Vance — Meridian Vault C',
          type: 'row',
          preview: 'event_id=402 · swiped_at=2026-11-14 23:38:47',
        },
        {
          id: 'ev-901',
          title: 'Call · +1-555-0194',
          type: 'row',
          preview: 'call_id=901 · called_at=2026-11-14 23:37:52',
        },
      ],
    });

    const roundtripped = parsePersistedCaseProgress(
      JSON.stringify(state),
      CASE_ID
    );
    expect(roundtripped).toEqual(state);
  });

  it('formats elapsed durations and ordinal attempt labels accurately', () => {
    expect(formatElapsedDuration(0)).toBe('00:00');
    expect(formatElapsedDuration(65_000)).toBe('01:05');
    expect(formatElapsedDuration(3661_000)).toBe('01:01:01');

    expect(formatOrdinalAttempt(1)).toBe('1st Try');
    expect(formatOrdinalAttempt(2)).toBe('2nd Try');
    expect(formatOrdinalAttempt(3)).toBe('3rd Try');
    expect(formatOrdinalAttempt(4)).toBe('4th Try');
    expect(formatOrdinalAttempt(11)).toBe('11th Try');
    expect(formatOrdinalAttempt(12)).toBe('12th Try');
    expect(formatOrdinalAttempt(21)).toBe('21st Try');
  });
});
