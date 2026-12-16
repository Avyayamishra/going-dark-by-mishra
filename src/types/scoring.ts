import type { CaseTier } from './case';
import type { HintUsageSummary } from './hints';

export type ScoreGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface CleanSqlBonus {
  id: string;
  label: string;
  points: number;
}

export interface CaseScoreBreakdown {
  baseScore: number;
  queryPenalty: number;
  hintPenalty: number;
  timePenalty: number;
  attemptPenalty: number;
  parQueries: number;
  parMinutes: number;
  bonuses: CleanSqlBonus[];
  totalScore: number;
  grade: ScoreGrade;
}

export interface ScoreInput {
  caseTier: CaseTier;
  isDaily?: boolean;
  estimatedMinutes: number;
  parQueries?: number;
  queriesRun: number;
  elapsedMs: number;
  attempts: number;
  hintSummary?: HintUsageSummary;
  /** SQL strings executed during this case (from query history) */
  executedQueries?: readonly string[];
  /** SQL strings that produced pinned/attached evidence cards */
  evidenceQueries?: readonly string[];
}

export interface DetectiveRankDefinition {
  id: string;
  title: string;
  minPoints: number;
}

export interface DetectiveRankProgress {
  currentRank: DetectiveRankDefinition;
  nextRank: DetectiveRankDefinition | null;
  totalPoints: number;
  pointsToNext: number;
  progressPercent: number;
}

export interface DailySolveRecord {
  dateKey: string;
  caseId: string;
  caseCode: string;
  caseTitle: string;
  score: number;
  grade: ScoreGrade;
  queriesRun: number;
  hintsUsed: number;
  elapsedMs: number;
  attempts: number;
  cleanSqlBonusCount: number;
  solvedAt: number;
}

export interface DailyStoreState {
  solvedDates: string[];
  resultsByDate: Record<string, DailySolveRecord>;
  currentStreak: number;
  bestStreak: number;
}

export interface StreakComputation {
  currentStreak: number;
  bestStreak: number;
  solvedToday: boolean;
}
