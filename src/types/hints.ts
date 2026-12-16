export type HintTier = 1 | 2 | 3;

export interface HintTierContent {
  tier: HintTier;
  kind: 'nudge' | 'schema' | 'syntax';
  /** Concise investigative guidance */
  text: string;
  /** Used for Tier 3 (structural SQL template, never hardcoding the culprit) */
  sqlExample?: string;
  /** Optional table/column names highlighted in Tier 2 */
  highlightTables?: string[];
}

export interface CaseHintTopic {
  id: string;
  /** Short, spoiler-free lead title */
  title: string;
  /** Only visible once this mid-case stage is unlocked */
  requiresStageId?: string;
  tiers: [HintTierContent, HintTierContent, HintTierContent];
}

export interface RevealedHintRecord {
  topicId: string;
  tier: HintTier;
  revealedAt: number;
}

export interface HintUsageSummary {
  totalRevealed: number;
  tier1Count: number;
  tier2Count: number;
  tier3Count: number;
  /** Weighted efficiency penalty (Tier 1 = 1, Tier 2 = 2, Tier 3 = 4) for downstream scoring */
  penaltyPoints: number;
  /** True when totalRevealed === 0 */
  cleanSolve: boolean;
}
