import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccusationDraft,
  CaseProgressState,
  CaseSolvedSnapshot,
} from '../types/accusation';
import type { HintUsageSummary } from '../types/hints';
import type { CaseScoreBreakdown, CleanSqlBonus, ScoreGrade } from '../types/scoring';
import { caseProgressKey, readStorageRaw, writeStorage } from './storage';

export const ATTEMPT_COOLDOWN_MS = 3000;

export function legacyCaseProgressStorageKey(caseId: string): string {
  return `going-dark.case-progress.${caseId}.v1`;
}

export function caseProgressStorageKey(caseId: string): string {
  return caseProgressKey(caseId);
}

export function createEmptyDraft(): AccusationDraft {
  return {
    suspectId: '',
    motiveId: '',
    methodId: '',
    evidenceCardIds: [],
  };
}

export function createInitialCaseProgress(
  caseId: string,
  now: number = Date.now()
): CaseProgressState {
  return {
    caseId,
    status: 'open',
    startedAt: now,
    attempts: 0,
    draft: createEmptyDraft(),
  };
}

function sanitizeDraft(raw: unknown): AccusationDraft {
  if (!raw || typeof raw !== 'object') return createEmptyDraft();
  const obj = raw as Partial<AccusationDraft>;
  const rawIds = Array.isArray(obj.evidenceCardIds)
    ? obj.evidenceCardIds.filter((id): id is string => typeof id === 'string')
    : [];
  return {
    suspectId: typeof obj.suspectId === 'string' ? obj.suspectId : '',
    motiveId: typeof obj.motiveId === 'string' ? obj.motiveId : '',
    methodId: typeof obj.methodId === 'string' ? obj.methodId : '',
    evidenceCardIds: Array.from(new Set(rawIds)),
  };
}

function sanitizeHintSummary(raw: unknown): HintUsageSummary | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<HintUsageSummary>;
  if (
    typeof obj.totalRevealed !== 'number' ||
    typeof obj.tier1Count !== 'number' ||
    typeof obj.tier2Count !== 'number' ||
    typeof obj.tier3Count !== 'number' ||
    typeof obj.penaltyPoints !== 'number'
  ) {
    return undefined;
  }

  const tier1Count = Math.max(0, Math.floor(obj.tier1Count));
  const tier2Count = Math.max(0, Math.floor(obj.tier2Count));
  const tier3Count = Math.max(0, Math.floor(obj.tier3Count));
  const totalRevealed = Math.max(0, Math.floor(obj.totalRevealed));

  return {
    totalRevealed,
    tier1Count,
    tier2Count,
    tier3Count,
    penaltyPoints: Math.max(0, Math.floor(obj.penaltyPoints)),
    cleanSolve:
      typeof obj.cleanSolve === 'boolean'
        ? obj.cleanSolve
        : totalRevealed === 0,
  };
}

const VALID_SCORE_GRADES = new Set<ScoreGrade>(['S', 'A', 'B', 'C', 'D']);

function sanitizeScoreBreakdown(raw: unknown): CaseScoreBreakdown | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<CaseScoreBreakdown>;
  if (
    typeof obj.baseScore !== 'number' ||
    typeof obj.queryPenalty !== 'number' ||
    typeof obj.hintPenalty !== 'number' ||
    typeof obj.timePenalty !== 'number' ||
    typeof obj.attemptPenalty !== 'number' ||
    typeof obj.totalScore !== 'number' ||
    typeof obj.grade !== 'string' ||
    !VALID_SCORE_GRADES.has(obj.grade as ScoreGrade)
  ) {
    return undefined;
  }

  const bonuses: CleanSqlBonus[] = Array.isArray(obj.bonuses)
    ? obj.bonuses
        .filter(
          (b): b is CleanSqlBonus =>
            Boolean(
              b &&
                typeof b === 'object' &&
                typeof b.id === 'string' &&
                typeof b.label === 'string' &&
                typeof b.points === 'number' &&
                Number.isFinite(b.points)
            )
        )
        .map((b) => ({
          id: b.id,
          label: b.label,
          points: Math.max(0, Math.round(b.points)),
        }))
    : [];

  return {
    baseScore: Math.max(0, Math.round(obj.baseScore)),
    queryPenalty: Math.max(0, Math.round(obj.queryPenalty)),
    hintPenalty: Math.max(0, Math.round(obj.hintPenalty)),
    timePenalty: Math.max(0, Math.round(obj.timePenalty)),
    attemptPenalty: Math.max(0, Math.round(obj.attemptPenalty)),
    parQueries:
      typeof obj.parQueries === 'number' && Number.isFinite(obj.parQueries)
        ? Math.max(1, Math.round(obj.parQueries))
        : 8,
    parMinutes:
      typeof obj.parMinutes === 'number' && Number.isFinite(obj.parMinutes)
        ? Math.max(1, Math.round(obj.parMinutes))
        : 15,
    bonuses,
    totalScore: Math.max(0, Math.round(obj.totalScore)),
    grade: obj.grade as ScoreGrade,
  };
}

function sanitizeSolvedSnapshot(raw: unknown): CaseSolvedSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<CaseSolvedSnapshot>;
  if (
    typeof obj.queriesRun !== 'number' ||
    typeof obj.evidencePinned !== 'number' ||
    typeof obj.attempts !== 'number' ||
    typeof obj.elapsedMs !== 'number'
  ) {
    return undefined;
  }

  const attachedEvidence = Array.isArray(obj.attachedEvidence)
    ? obj.attachedEvidence
        .filter(
          (item): item is CaseSolvedSnapshot['attachedEvidence'][number] =>
            Boolean(
              item &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                typeof item.title === 'string' &&
                (item.type === 'row' || item.type === 'cell') &&
                typeof item.preview === 'string'
            )
        )
        .map((item) => ({
          id: item.id,
          title: item.title,
          type: item.type,
          preview: item.preview,
        }))
    : [];

  return {
    draft: sanitizeDraft(obj.draft),
    queriesRun: Math.max(0, Math.round(obj.queriesRun)),
    evidencePinned: Math.max(0, Math.round(obj.evidencePinned)),
    attempts: Math.max(1, Math.round(obj.attempts)),
    elapsedMs: Math.max(0, Math.round(obj.elapsedMs)),
    hintSummary: sanitizeHintSummary(obj.hintSummary),
    scoreBreakdown: sanitizeScoreBreakdown(obj.scoreBreakdown),
    rankBefore: typeof obj.rankBefore === 'string' ? obj.rankBefore : undefined,
    rankAfter: typeof obj.rankAfter === 'string' ? obj.rankAfter : undefined,
    rankedUp: typeof obj.rankedUp === 'boolean' ? obj.rankedUp : undefined,
    attachedEvidence,
  };
}

export function parsePersistedCaseProgress(
  raw: string | null,
  caseId: string,
  now: number = Date.now()
): CaseProgressState {
  if (!raw) return createInitialCaseProgress(caseId, now);
  try {
    const parsed = JSON.parse(raw) as Partial<CaseProgressState>;
    if (!parsed || typeof parsed !== 'object') {
      return createInitialCaseProgress(caseId, now);
    }

    const status = parsed.status === 'solved' ? 'solved' : 'open';
    const startedAt =
      typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
        ? parsed.startedAt
        : now;
    const attempts =
      typeof parsed.attempts === 'number' &&
      Number.isFinite(parsed.attempts) &&
      parsed.attempts >= 0
        ? Math.floor(parsed.attempts)
        : 0;
    const solvedAt =
      typeof parsed.solvedAt === 'number' && Number.isFinite(parsed.solvedAt)
        ? parsed.solvedAt
        : undefined;
    const lastAttemptAt =
      typeof parsed.lastAttemptAt === 'number' &&
      Number.isFinite(parsed.lastAttemptAt)
        ? parsed.lastAttemptAt
        : undefined;

    return {
      caseId,
      status,
      startedAt,
      solvedAt: status === 'solved' ? solvedAt : undefined,
      attempts,
      lastAttemptAt,
      draft: sanitizeDraft(parsed.draft),
      solvedSnapshot:
        status === 'solved'
          ? sanitizeSolvedSnapshot(parsed.solvedSnapshot)
          : undefined,
    };
  } catch {
    return createInitialCaseProgress(caseId, now);
  }
}

export function updateDraftInProgress(
  state: CaseProgressState,
  patch: Partial<AccusationDraft>
): CaseProgressState {
  const nextEvidenceIds =
    patch.evidenceCardIds !== undefined
      ? Array.from(new Set(patch.evidenceCardIds))
      : state.draft.evidenceCardIds;

  return {
    ...state,
    draft: {
      ...state.draft,
      ...patch,
      evidenceCardIds: nextEvidenceIds,
    },
  };
}

export function toggleDraftEvidenceCardInProgress(
  state: CaseProgressState,
  cardId: string
): CaseProgressState {
  const exists = state.draft.evidenceCardIds.includes(cardId);
  const nextIds = exists
    ? state.draft.evidenceCardIds.filter((id) => id !== cardId)
    : [...state.draft.evidenceCardIds, cardId];

  return {
    ...state,
    draft: {
      ...state.draft,
      evidenceCardIds: nextIds,
    },
  };
}

/**
 * Automatically prunes any evidenceCardIds from the draft that are no longer
 * present among valid data-backed cards on the Evidence Board.
 */
export function pruneDraftEvidenceIds(
  state: CaseProgressState,
  validCardIds: ReadonlySet<string>
): CaseProgressState {
  const filtered = state.draft.evidenceCardIds.filter((id) =>
    validCardIds.has(id)
  );
  if (filtered.length === state.draft.evidenceCardIds.length) {
    return state;
  }
  return {
    ...state,
    draft: {
      ...state.draft,
      evidenceCardIds: filtered,
    },
  };
}

export function recordFailedAttemptInProgress(
  state: CaseProgressState,
  now: number = Date.now()
): CaseProgressState {
  return {
    ...state,
    attempts: state.attempts + 1,
    lastAttemptAt: now,
  };
}

export interface MarkSolvedInput {
  queriesRun: number;
  evidencePinned: number;
  hintSummary?: HintUsageSummary;
  scoreBreakdown?: CaseScoreBreakdown;
  rankBefore?: string;
  rankAfter?: string;
  rankedUp?: boolean;
  attachedEvidence: CaseSolvedSnapshot['attachedEvidence'];
  now?: number;
}

export function markCaseSolvedInProgress(
  state: CaseProgressState,
  input: MarkSolvedInput
): CaseProgressState {
  const now = input.now ?? Date.now();
  const nextAttempts = state.attempts + 1;
  const elapsedMs = Math.max(0, now - state.startedAt);

  return {
    ...state,
    status: 'solved',
    solvedAt: now,
    attempts: nextAttempts,
    lastAttemptAt: now,
    solvedSnapshot: {
      draft: {
        ...state.draft,
        evidenceCardIds: [...state.draft.evidenceCardIds],
      },
      queriesRun: Math.max(0, Math.round(input.queriesRun)),
      evidencePinned: Math.max(0, Math.round(input.evidencePinned)),
      attempts: nextAttempts,
      elapsedMs,
      hintSummary: input.hintSummary ? { ...input.hintSummary } : undefined,
      scoreBreakdown: input.scoreBreakdown
        ? {
            ...input.scoreBreakdown,
            bonuses: input.scoreBreakdown.bonuses.map((b) => ({ ...b })),
          }
        : undefined,
      rankBefore: input.rankBefore,
      rankAfter: input.rankAfter,
      rankedUp: input.rankedUp,
      attachedEvidence: input.attachedEvidence.map((item) => ({ ...item })),
    },
  };
}

export function getCooldownRemainingMs(
  state: CaseProgressState,
  now: number = Date.now(),
  cooldownMs: number = ATTEMPT_COOLDOWN_MS
): number {
  if (state.status === 'solved' || !state.lastAttemptAt) return 0;
  const elapsed = now - state.lastAttemptAt;
  if (elapsed < 0 || elapsed >= cooldownMs) return 0;
  return cooldownMs - elapsed;
}

export function formatElapsedDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatOrdinalAttempt(attempts: number): string {
  const n = Math.max(1, Math.floor(attempts));
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th Try`;
  switch (n % 10) {
    case 1:
      return `${n}st Try`;
    case 2:
      return `${n}nd Try`;
    case 3:
      return `${n}rd Try`;
    default:
      return `${n}th Try`;
  }
}

function loadCaseProgress(caseId: string): CaseProgressState {
  return parsePersistedCaseProgress(
    readStorageRaw(caseProgressStorageKey(caseId), undefined, [
      legacyCaseProgressStorageKey(caseId),
    ]),
    caseId
  );
}

export interface UseCaseProgressStoreReturn {
  progress: CaseProgressState;
  cooldownRemainingMs: number;
  setDraftField: (
    field: 'suspectId' | 'motiveId' | 'methodId',
    value: string
  ) => void;
  toggleDraftEvidenceCard: (cardId: string) => void;
  recordFailedAttempt: () => void;
  markCaseSolved: (input: Omit<MarkSolvedInput, 'now'>) => void;
  resetCaseProgress: () => void;
}

export function useCaseProgressStore(
  caseId: string,
  validDataBackedCardIds?: readonly string[]
): UseCaseProgressStoreReturn {
  const [progressState, setProgressState] = useState<{
    caseId: string;
    data: CaseProgressState;
  }>(() => ({
    caseId,
    data: loadCaseProgress(caseId),
  }));
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const progress =
    progressState.caseId === caseId
      ? progressState.data
      : loadCaseProgress(caseId);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const setProgress = useCallback(
    (
      updater:
        | CaseProgressState
        | ((prev: CaseProgressState) => CaseProgressState)
    ) => {
      setProgressState((prev) => {
        const base =
          prev.caseId === caseId ? prev.data : loadCaseProgress(caseId);
        const next = typeof updater === 'function' ? updater(base) : updater;
        progressRef.current = next;
        return { caseId, data: next };
      });
    },
    [caseId]
  );

  // Reload if active case changes
  useEffect(() => {
    const loaded = loadCaseProgress(caseId);
    progressRef.current = loaded;
    setProgressState({ caseId, data: loaded });
  }, [caseId]);

  // Persist to localStorage synchronously on change (strictly isolated to active caseId)
  useEffect(() => {
    if (progressState.caseId !== caseId) return;
    writeStorage(caseProgressStorageKey(caseId), progressState.data);
  }, [caseId, progressState]);

  // Automatically prune unpinned evidenceCardIds from draft
  const validIdsKey = useMemo(
    () => (validDataBackedCardIds ? validDataBackedCardIds.join('|') : null),
    [validDataBackedCardIds]
  );

  useEffect(() => {
    if (!validDataBackedCardIds || progressState.caseId !== caseId) return;
    const validSet = new Set(validDataBackedCardIds);
    setProgress((prev) => pruneDraftEvidenceIds(prev, validSet));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validIdsKey, caseId, progressState.caseId]);

  // Lightweight tick strictly while post-failure cooldown is active
  const cooldownRemainingMs = getCooldownRemainingMs(progress, nowTick);

  useEffect(() => {
    if (progress.status === 'solved' || !progress.lastAttemptAt) return;
    const remaining = getCooldownRemainingMs(progress, Date.now());
    if (remaining <= 0) return;

    setNowTick(Date.now());
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowTick(current);
      if (getCooldownRemainingMs(progressRef.current, current) <= 0) {
        window.clearInterval(interval);
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [progress.status, progress.lastAttemptAt]);

  const setDraftField = useCallback(
    (field: 'suspectId' | 'motiveId' | 'methodId', value: string) => {
      setProgress((prev) => updateDraftInProgress(prev, { [field]: value }));
    },
    [setProgress]
  );

  const toggleDraftEvidenceCard = useCallback(
    (cardId: string) => {
      setProgress((prev) => toggleDraftEvidenceCardInProgress(prev, cardId));
    },
    [setProgress]
  );

  const recordFailedAttempt = useCallback(() => {
    const ts = Date.now();
    setNowTick(ts);
    setProgress((prev) => recordFailedAttemptInProgress(prev, ts));
  }, [setProgress]);

  const markCaseSolved = useCallback(
    (input: Omit<MarkSolvedInput, 'now'>) => {
      const ts = Date.now();
      setProgress((prev) =>
        markCaseSolvedInProgress(prev, { ...input, now: ts })
      );
    },
    [setProgress]
  );

  const resetCaseProgress = useCallback(() => {
    setProgress(createInitialCaseProgress(caseId, Date.now()));
  }, [caseId, setProgress]);

  return {
    progress,
    cooldownRemainingMs,
    setDraftField,
    toggleDraftEvidenceCard,
    recordFailedAttempt,
    markCaseSolved,
    resetCaseProgress,
  };
}
