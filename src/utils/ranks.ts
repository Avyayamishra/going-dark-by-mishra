import type {
  DailySolveRecord,
  DetectiveRankDefinition,
  DetectiveRankProgress,
} from '../types/scoring';

export const DETECTIVE_RANKS: readonly DetectiveRankDefinition[] = [
  { id: 'junior-analyst', title: 'Junior Analyst', minPoints: 0 },
  { id: 'field-investigator', title: 'Field Investigator', minPoints: 900 },
  { id: 'senior-detective', title: 'Senior Detective', minPoints: 2200 },
  { id: 'lead-inspector', title: 'Lead Inspector', minPoints: 3600 },
  { id: 'chief-inspector', title: 'Chief Inspector', minPoints: 5000 },
] as const;

/**
 * Calculates the player's current Detective Rank, next rank milestone,
 * remaining points, and percentage progress toward the next rank.
 */
export function getDetectiveRank(totalPoints: number): DetectiveRankProgress {
  const safePoints =
    typeof totalPoints === 'number' && Number.isFinite(totalPoints)
      ? Math.max(0, Math.floor(totalPoints))
      : 0;

  let currentIndex = 0;
  for (let i = DETECTIVE_RANKS.length - 1; i >= 0; i -= 1) {
    if (safePoints >= DETECTIVE_RANKS[i].minPoints) {
      currentIndex = i;
      break;
    }
  }

  const currentRank = DETECTIVE_RANKS[currentIndex];
  const nextRank =
    currentIndex + 1 < DETECTIVE_RANKS.length
      ? DETECTIVE_RANKS[currentIndex + 1]
      : null;

  if (!nextRank) {
    return {
      currentRank,
      nextRank: null,
      totalPoints: safePoints,
      pointsToNext: 0,
      progressPercent: 100,
    };
  }

  const span = Math.max(1, nextRank.minPoints - currentRank.minPoints);
  const earnedInTier = Math.max(0, safePoints - currentRank.minPoints);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((earnedInTier / span) * 100))
  );

  return {
    currentRank,
    nextRank,
    totalPoints: safePoints,
    pointsToNext: Math.max(0, nextRank.minPoints - safePoints),
    progressPercent,
  };
}

/**
 * Computes total cumulative career points from each case's highest achieved
 * score (campaign cases + daily micro-cases), deduplicated by caseId so
 * replaying or resetting a case never demotes a player's rank.
 */
export function computeCareerTotalPoints(
  campaignBestScores: Readonly<Record<string, number>>,
  dailyResultsByDate: Readonly<Record<string, DailySolveRecord>>
): number {
  const bestByCaseId = new Map<string, number>();

  for (const [caseId, score] of Object.entries(campaignBestScores)) {
    if (typeof score === 'number' && Number.isFinite(score) && score > 0) {
      const prev = bestByCaseId.get(caseId) ?? 0;
      bestByCaseId.set(caseId, Math.max(prev, Math.floor(score)));
    }
  }

  for (const record of Object.values(dailyResultsByDate)) {
    if (
      record &&
      typeof record.score === 'number' &&
      Number.isFinite(record.score) &&
      record.score > 0
    ) {
      const key = record.caseId || `daily-${record.dateKey}`;
      const prev = bestByCaseId.get(key) ?? 0;
      bestByCaseId.set(key, Math.max(prev, Math.floor(record.score)));
    }
  }

  let total = 0;
  for (const value of bestByCaseId.values()) {
    total += value;
  }
  return total;
}
