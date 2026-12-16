import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DailySolveRecord, DailyStoreState, ScoreGrade } from '../types/scoring';
import { computeStreak, dateKeyToDayNumber, getLocalDateKey } from '../utils/streakUtils';
import {
  dailyStorageKey,
  readStorageRaw,
  writeStorage,
  type StorageBackend,
} from './storage';

const VALID_GRADES = new Set<ScoreGrade>(['S', 'A', 'B', 'C', 'D']);

export function createInitialDailyState(): DailyStoreState {
  return {
    solvedDates: [],
    resultsByDate: {},
    currentStreak: 0,
    bestStreak: 0,
  };
}

function sanitizeDailySolveRecord(
  dateKey: string,
  raw: unknown
): DailySolveRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<DailySolveRecord>;
  if (
    typeof obj.score !== 'number' ||
    !Number.isFinite(obj.score) ||
    typeof obj.grade !== 'string' ||
    !VALID_GRADES.has(obj.grade as ScoreGrade)
  ) {
    return null;
  }

  return {
    dateKey,
    caseId:
      typeof obj.caseId === 'string' && obj.caseId.length > 0
        ? obj.caseId
        : `daily-${dateKey}`,
    caseCode:
      typeof obj.caseCode === 'string' && obj.caseCode.length > 0
        ? obj.caseCode
        : 'DAILY',
    caseTitle:
      typeof obj.caseTitle === 'string' && obj.caseTitle.length > 0
        ? obj.caseTitle
        : 'DAILY MICRO-CASE',
    score: Math.max(0, Math.round(obj.score)),
    grade: obj.grade as ScoreGrade,
    queriesRun:
      typeof obj.queriesRun === 'number' && Number.isFinite(obj.queriesRun)
        ? Math.max(0, Math.round(obj.queriesRun))
        : 0,
    hintsUsed:
      typeof obj.hintsUsed === 'number' && Number.isFinite(obj.hintsUsed)
        ? Math.max(0, Math.round(obj.hintsUsed))
        : 0,
    elapsedMs:
      typeof obj.elapsedMs === 'number' && Number.isFinite(obj.elapsedMs)
        ? Math.max(0, Math.round(obj.elapsedMs))
        : 0,
    attempts:
      typeof obj.attempts === 'number' && Number.isFinite(obj.attempts)
        ? Math.max(1, Math.round(obj.attempts))
        : 1,
    cleanSqlBonusCount:
      typeof obj.cleanSqlBonusCount === 'number' &&
      Number.isFinite(obj.cleanSqlBonusCount)
        ? Math.max(0, Math.round(obj.cleanSqlBonusCount))
        : 0,
    solvedAt:
      typeof obj.solvedAt === 'number' && Number.isFinite(obj.solvedAt)
        ? obj.solvedAt
        : Date.now(),
  };
}

export function parsePersistedDailyState(
  raw: string | null,
  todayKey: string = getLocalDateKey()
): DailyStoreState {
  const initial = createInitialDailyState();
  if (!raw) return initial;

  try {
    const parsed = JSON.parse(raw) as Partial<DailyStoreState>;
    if (!parsed || typeof parsed !== 'object') return initial;

    const resultsByDate: Record<string, DailySolveRecord> = {};
    if (
      parsed.resultsByDate &&
      typeof parsed.resultsByDate === 'object' &&
      !Array.isArray(parsed.resultsByDate)
    ) {
      for (const [dateKey, val] of Object.entries(parsed.resultsByDate)) {
        if (dateKeyToDayNumber(dateKey) === null) continue;
        const clean = sanitizeDailySolveRecord(dateKey, val);
        if (clean) {
          resultsByDate[dateKey] = clean;
        }
      }
    }

    const rawDates = Array.isArray(parsed.solvedDates)
      ? parsed.solvedDates.filter(
          (d): d is string => typeof d === 'string' && dateKeyToDayNumber(d) !== null
        )
      : [];

    const mergedDates = Array.from(
      new Set([...rawDates, ...Object.keys(resultsByDate)])
    ).sort();

    const streak = computeStreak(mergedDates, todayKey);
    const storedBest =
      typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak)
        ? Math.max(0, Math.floor(parsed.bestStreak))
        : 0;

    return {
      solvedDates: mergedDates,
      resultsByDate,
      currentStreak: streak.currentStreak,
      bestStreak: Math.max(streak.bestStreak, storedBest),
    };
  } catch {
    return initial;
  }
}

export function recordDailySolveInState(
  state: DailyStoreState,
  record: DailySolveRecord,
  todayKey: string = record.dateKey
): DailyStoreState {
  const dateKey = record.dateKey;
  if (dateKeyToDayNumber(dateKey) === null) return state;

  const existing = state.resultsByDate[dateKey];
  // Never demote best score for a date if replayed
  const preservedBestRecord: DailySolveRecord =
    existing && existing.score > record.score
      ? existing
      : { ...record };

  const nextResultsByDate: Record<string, DailySolveRecord> = {
    ...state.resultsByDate,
    [dateKey]: preservedBestRecord,
  };

  const nextSolvedDates = Array.from(
    new Set([...state.solvedDates, dateKey])
  ).sort();

  const streak = computeStreak(nextSolvedDates, todayKey);

  return {
    solvedDates: nextSolvedDates,
    resultsByDate: nextResultsByDate,
    currentStreak: streak.currentStreak,
    bestStreak: Math.max(state.bestStreak, streak.bestStreak),
  };
}

export function loadDailyState(
  todayKey: string = getLocalDateKey(),
  backend?: StorageBackend
): DailyStoreState {
  const raw = readStorageRaw(dailyStorageKey(), backend);
  return parsePersistedDailyState(raw, todayKey);
}

export interface UseDailyStoreReturn {
  todayDateKey: string;
  dailyState: DailyStoreState;
  todayResult: DailySolveRecord | undefined;
  solvedToday: boolean;
  recordDailySolve: (record: DailySolveRecord) => DailyStoreState;
  getDailyResult: (dateKey: string) => DailySolveRecord | undefined;
}

export function useDailyStore(): UseDailyStoreReturn {
  const todayDateKey = useMemo(() => getLocalDateKey(), []);
  const [dailyState, setDailyState] = useState<DailyStoreState>(() =>
    loadDailyState(todayDateKey)
  );

  useEffect(() => {
    writeStorage(dailyStorageKey(), dailyState);
  }, [dailyState]);

  const recordDailySolve = useCallback(
    (record: DailySolveRecord): DailyStoreState => {
      const next = recordDailySolveInState(dailyState, record, todayDateKey);
      setDailyState((prev) =>
        recordDailySolveInState(prev, record, todayDateKey)
      );
      return next;
    },
    [dailyState, todayDateKey]
  );

  const getDailyResult = useCallback(
    (dateKey: string) => dailyState.resultsByDate[dateKey],
    [dailyState.resultsByDate]
  );

  const todayResult = dailyState.resultsByDate[todayDateKey];
  const solvedToday = Boolean(todayResult);

  return {
    todayDateKey,
    dailyState,
    todayResult,
    solvedToday,
    recordDailySolve,
    getDailyResult,
  };
}
