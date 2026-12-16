import type { StreakComputation } from '../types/scoring';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

/**
 * Formats a Date object as a local calendar YYYY-MM-DD key.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converts a YYYY-MM-DD calendar date key into a UTC day index so DST
 * transitions never introduce 23h/25h off-by-one bugs.
 */
export function dateKeyToDayNumber(dateKey: string): number | null {
  if (!DATE_KEY_PATTERN.test(dateKey)) return null;
  const [yStr, mStr, dStr] = dateKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(utcDate.getTime() / MS_PER_DAY);
}

/**
 * Converts a UTC day number back to a YYYY-MM-DD key.
 */
export function dayNumberToDateKey(dayNumber: number): string {
  const d = new Date(dayNumber * MS_PER_DAY);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Pure calendar-day streak calculator:
 * - Counts consecutive solved calendar days accurately.
 * - Preserves an active streak if yesterday was solved and today is still open.
 * - Resets currentStreak to 0 if a full calendar day was missed.
 * - Computes bestStreak across all recorded solved dates.
 */
export function computeStreak(
  solvedDates: readonly string[],
  todayKey: string
): StreakComputation {
  const todayNum = dateKeyToDayNumber(todayKey);
  const validDayNumbers = Array.from(
    new Set(
      solvedDates
        .map((key) => dateKeyToDayNumber(key))
        .filter((n): n is number => n !== null)
    )
  ).sort((a, b) => a - b);

  if (validDayNumbers.length === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      solvedToday: false,
    };
  }

  // Compute all-time best consecutive streak
  let bestStreak = 1;
  let running = 1;
  for (let i = 1; i < validDayNumbers.length; i += 1) {
    if (validDayNumbers[i] === validDayNumbers[i - 1] + 1) {
      running += 1;
      if (running > bestStreak) {
        bestStreak = running;
      }
    } else {
      running = 1;
    }
  }

  if (todayNum === null) {
    return {
      currentStreak: 0,
      bestStreak,
      solvedToday: false,
    };
  }

  const solvedSet = new Set(validDayNumbers);
  const solvedToday = solvedSet.has(todayNum);

  // Active streak anchors on today if solved, or yesterday if today is still pending
  let anchorDay: number | null = null;
  if (solvedToday) {
    anchorDay = todayNum;
  } else if (solvedSet.has(todayNum - 1)) {
    anchorDay = todayNum - 1;
  }

  let currentStreak = 0;
  if (anchorDay !== null) {
    let cursor = anchorDay;
    while (solvedSet.has(cursor)) {
      currentStreak += 1;
      cursor -= 1;
    }
  }

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    solvedToday,
  };
}
