import { describe, expect, it } from 'vitest';
import {
  createInitialDailyState,
  parsePersistedDailyState,
  recordDailySolveInState,
} from '../store/useDailyStore';
import type { DailySolveRecord } from '../types/scoring';
import {
  computeStreak,
  dateKeyToDayNumber,
  dayNumberToDateKey,
} from './streakUtils';

function makeSolve(dateKey: string, score = 1050): DailySolveRecord {
  return {
    dateKey,
    caseId: `daily-${dateKey}`,
    caseCode: 'DAILY #100',
    caseTitle: 'SPLIT WIRE',
    score,
    grade: score >= 950 ? 'S' : 'A',
    queriesRun: 4,
    hintsUsed: 0,
    elapsedMs: 185_000,
    attempts: 1,
    cleanSqlBonusCount: 4,
    solvedAt: 1700000000000,
  };
}

describe('calendar-day streak calculator (src/utils/streakUtils.ts)', () => {
  it('converts valid calendar dates cleanly across month, year, and leap-year boundaries', () => {
    const feb28 = dateKeyToDayNumber('2024-02-28')!;
    const feb29 = dateKeyToDayNumber('2024-02-29')!;
    const mar01 = dateKeyToDayNumber('2024-03-01')!;
    expect(feb29 - feb28).toBe(1);
    expect(mar01 - feb29).toBe(1);
    expect(dayNumberToDateKey(feb29)).toBe('2024-02-29');

    // Invalid calendar date (non-leap year Feb 29)
    expect(dateKeyToDayNumber('2026-02-29')).toBeNull();
    expect(dateKeyToDayNumber('invalid')).toBeNull();
  });

  it('handles DST spring-forward and fall-back transitions without off-by-one drift', () => {
    const springDates = ['2026-03-07', '2026-03-08', '2026-03-09'];
    expect(computeStreak(springDates, '2026-03-09')).toEqual({
      currentStreak: 3,
      bestStreak: 3,
      solvedToday: true,
    });

    const fallDates = ['2026-10-31', '2026-11-01', '2026-11-02'];
    expect(computeStreak(fallDates, '2026-11-02')).toEqual({
      currentStreak: 3,
      bestStreak: 3,
      solvedToday: true,
    });
  });

  it('preserves an active streak when yesterday was solved and today is still open', () => {
    const result = computeStreak(
      ['2026-12-11', '2026-12-12', '2026-12-13'],
      '2026-12-14'
    );
    expect(result).toEqual({
      currentStreak: 3,
      bestStreak: 3,
      solvedToday: false,
    });
  });

  it('resets currentStreak to 0 when a full calendar day is missed while keeping bestStreak', () => {
    const result = computeStreak(
      [
        '2026-11-01',
        '2026-11-02',
        '2026-11-03',
        '2026-11-04',
        '2026-12-12',
      ],
      '2026-12-14'
    );
    expect(result).toEqual({
      currentStreak: 0,
      bestStreak: 4,
      solvedToday: false,
    });
  });

  it('deduplicates and tolerates unsorted date lists', () => {
    const result = computeStreak(
      ['2026-12-14', '2026-12-12', '2026-12-13', '2026-12-13'],
      '2026-12-14'
    );
    expect(result).toEqual({
      currentStreak: 3,
      bestStreak: 3,
      solvedToday: true,
    });
  });

  it('persists daily solves cleanly and never lowers a date best score on replay', () => {
    let state = createInitialDailyState();
    state = recordDailySolveInState(state, makeSolve('2026-12-13', 1020), '2026-12-13');
    state = recordDailySolveInState(state, makeSolve('2026-12-14', 1100), '2026-12-14');
    // Lower replay on 2026-12-14 should keep 1100
    state = recordDailySolveInState(state, makeSolve('2026-12-14', 780), '2026-12-14');

    expect(state.currentStreak).toBe(2);
    expect(state.bestStreak).toBe(2);
    expect(state.resultsByDate['2026-12-14'].score).toBe(1100);

    // Round-trip through JSON persistence parser
    const hydrated = parsePersistedDailyState(JSON.stringify(state), '2026-12-14');
    expect(hydrated.currentStreak).toBe(2);
    expect(hydrated.bestStreak).toBe(2);
    expect(hydrated.solvedDates).toEqual(['2026-12-13', '2026-12-14']);
    expect(hydrated.resultsByDate['2026-12-14'].score).toBe(1100);

    // Hydrating two days later resets currentStreak while retaining bestStreak
    const missedDay = parsePersistedDailyState(JSON.stringify(state), '2026-12-16');
    expect(missedDay.currentStreak).toBe(0);
    expect(missedDay.bestStreak).toBe(2);
  });
});
