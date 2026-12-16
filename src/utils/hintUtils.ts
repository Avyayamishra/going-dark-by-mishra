import type {
  CaseHintTopic,
  HintTier,
  HintUsageSummary,
  RevealedHintRecord,
} from '../types/hints';

export const HINT_TIER_WEIGHTS = {
  1: 1,
  2: 2,
  3: 4,
} as const satisfies Record<HintTier, number>;

export const HINT_TIER_LABELS: Record<HintTier, string> = {
  1: 'Nudge',
  2: 'Schema',
  3: 'SQL',
};

/**
 * Computes deduplicated per-tier counts, weighted efficiency penalty, and
 * clean-solve status from a list of revealed hint records.
 */
export function computeHintUsageSummary(
  records: readonly RevealedHintRecord[]
): HintUsageSummary {
  const seen = new Set<string>();
  let tier1Count = 0;
  let tier2Count = 0;
  let tier3Count = 0;

  for (const record of records) {
    if (record.tier !== 1 && record.tier !== 2 && record.tier !== 3) continue;
    const key = `${record.topicId}::${record.tier}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (record.tier === 1) tier1Count += 1;
    else if (record.tier === 2) tier2Count += 1;
    else if (record.tier === 3) tier3Count += 1;
  }

  const totalRevealed = tier1Count + tier2Count + tier3Count;
  const penaltyPoints =
    tier1Count * HINT_TIER_WEIGHTS[1] +
    tier2Count * HINT_TIER_WEIGHTS[2] +
    tier3Count * HINT_TIER_WEIGHTS[3];

  return {
    totalRevealed,
    tier1Count,
    tier2Count,
    tier3Count,
    penaltyPoints,
    cleanSolve: totalRevealed === 0,
  };
}

/**
 * Filters out stage-gated hint topics whose required mid-case stage has not
 * yet been unlocked, preventing spoilers for undiscovered tables.
 */
export function getVisibleHintTopics(
  topics: readonly CaseHintTopic[],
  unlockedStageIds: readonly string[]
): CaseHintTopic[] {
  const unlockedSet = new Set(unlockedStageIds);
  return topics.filter(
    (topic) => !topic.requiresStageId || unlockedSet.has(topic.requiresStageId)
  );
}

/**
 * Formats a compact breakdown string for debrief sublabels/tooltips
 * (e.g., "1×Nudge · 1×Schema"). Returns empty string for clean solves.
 */
export function formatHintBreakdown(summary: HintUsageSummary): string {
  const parts: string[] = [];
  if (summary.tier1Count > 0) parts.push(`${summary.tier1Count}×Nudge`);
  if (summary.tier2Count > 0) parts.push(`${summary.tier2Count}×Schema`);
  if (summary.tier3Count > 0) parts.push(`${summary.tier3Count}×SQL`);
  return parts.join(' · ');
}
