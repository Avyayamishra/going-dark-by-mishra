import type { CaseTier } from '../types/case';
import type {
  CaseScoreBreakdown,
  CleanSqlBonus,
  ScoreGrade,
  ScoreInput,
} from '../types/scoring';
import { HINT_TIER_WEIGHTS } from './hintUtils';

export const SCORE_BASE = 1000;
export const SCORE_MIN_FLOOR = 100;

export const QUERY_PENALTY_PER_OVER = 20;
export const QUERY_PENALTY_CAP = 200;

export const HINT_PENALTY_UNIT = 35; // Tier 1 = -35, Tier 2 = -70, Tier 3 = -140
export const HINT_PENALTY_CAP = 420;

export const TIME_PENALTY_PER_MINUTE_OVER = 10;
export const TIME_PENALTY_CAP = 120;

export const ATTEMPT_PENALTY_PER_WRONG = 60;
export const ATTEMPT_PENALTY_CAP = 240;

export const BONUS_ZERO_HINTS = 50;
export const BONUS_FIRST_TRY = 50;
export const BONUS_EXPLICIT_COLUMNS = 25;
export const BONUS_SURGICAL_SQL = 25;

/**
 * Derives a fair par query count for any case tier or daily micro-case
 * when `caseDef.parQueries` is not explicitly specified.
 */
export function getDefaultParQueries(
  tier: CaseTier,
  estimatedMinutes: number,
  isDaily = false
): number {
  if (isDaily || estimatedMinutes <= 6) {
    return 5;
  }
  switch (tier) {
    case 'rookie':
      return 8;
    case 'detective':
      return 12;
    case 'master':
      return 16;
    case 'finale':
      return 20;
    default:
      return 10;
  }
}

/**
 * Maps a final efficiency score to a crisp letter grade.
 * S (>= 950), A (>= 820), B (>= 680), C (>= 520), D (< 520)
 */
export function getScoreGrade(totalScore: number): ScoreGrade {
  if (totalScore >= 950) return 'S';
  if (totalScore >= 820) return 'A';
  if (totalScore >= 680) return 'B';
  if (totalScore >= 520) return 'C';
  return 'D';
}

function stripSqlCommentsAndStrings(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''");
}

/**
 * Returns true if the SQL statement selects explicit column expressions rather
 * than relying solely on `SELECT *` or `SELECT alias.*`.
 */
export function isExplicitColumnQuery(sql: string): boolean {
  const cleaned = stripSqlCommentsAndStrings(sql).trim();
  if (!cleaned) return false;

  // Match the primary/final SELECT projection list before FROM
  const selectMatches = Array.from(
    cleaned.matchAll(/\bselect\s+(?:distinct\s+)?([\s\S]*?)\bfrom\b/gi)
  );
  if (selectMatches.length === 0) return false;

  // Inspect the outermost (last) SELECT ... FROM projection in CTE or simple queries
  const projection = selectMatches[selectMatches.length - 1][1]?.trim() ?? '';
  if (!projection) return false;

  // Reject pure wildcard projections like "*" or "a.*" or "a.*, b.*"
  const parts = projection
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;

  const hasWildcardOnly = parts.every((part) =>
    /^(?:[a-zA-Z_][a-zA-Z0-9_]*\.)?\*$/.test(part)
  );
  return !hasWildcardOnly;
}

/**
 * Returns true if the SQL statement uses targeted investigative clauses
 * (`WHERE`, `JOIN`, `GROUP BY`, `HAVING`, `WITH`, or aggregate functions).
 */
export function isTargetedAnalyticalSql(sql: string): boolean {
  const cleaned = stripSqlCommentsAndStrings(sql);
  if (!cleaned.trim()) return false;

  const hasWhere = /\bwhere\b/i.test(cleaned);
  const hasJoin = /\bjoin\b/i.test(cleaned);
  const hasGroup = /\bgroup\s+by\b/i.test(cleaned);
  const hasHaving = /\bhaving\b/i.test(cleaned);
  const hasCte = /\bwith\b[\s\S]*?\bas\s*\(/i.test(cleaned);
  const hasAggregate = /\b(?:count|sum|avg|min|max)\s*\(/i.test(cleaned);

  return hasWhere || hasJoin || hasGroup || hasHaving || hasCte || hasAggregate;
}

/**
 * Pure, deterministic efficiency score calculator for both campaign cases
 * and 5-minute daily micro-cases.
 */
export function computeCaseScore(input: ScoreInput): CaseScoreBreakdown {
  const parQueries = Math.max(
    1,
    Math.floor(
      input.parQueries ??
        getDefaultParQueries(input.caseTier, input.estimatedMinutes, input.isDaily)
    )
  );
  const parMinutes = Math.max(1, Math.round(input.estimatedMinutes));

  const queriesRun = Math.max(0, Math.floor(input.queriesRun));
  const elapsedMs = Math.max(0, Math.floor(input.elapsedMs));
  const attempts = Math.max(1, Math.floor(input.attempts));

  // 1. Query penalty for queries exceeding parQueries
  const overQueries = Math.max(0, queriesRun - parQueries);
  const queryPenalty = Math.min(
    QUERY_PENALTY_CAP,
    overQueries * QUERY_PENALTY_PER_OVER
  );

  // 2. Hint penalty derived strictly from HINT_TIER_WEIGHTS
  const hintSummary = input.hintSummary;
  const weightedHintUnits = hintSummary
    ? hintSummary.tier1Count * HINT_TIER_WEIGHTS[1] +
      hintSummary.tier2Count * HINT_TIER_WEIGHTS[2] +
      hintSummary.tier3Count * HINT_TIER_WEIGHTS[3]
    : 0;
  const hintPenalty = Math.min(
    HINT_PENALTY_CAP,
    weightedHintUnits * HINT_PENALTY_UNIT
  );

  // 3. Gentle time penalty for full minutes elapsed past parMinutes
  const elapsedMinutes = elapsedMs / 60000;
  const overMinutes = Math.max(0, Math.floor(elapsedMinutes - parMinutes));
  const timePenalty = Math.min(
    TIME_PENALTY_CAP,
    overMinutes * TIME_PENALTY_PER_MINUTE_OVER
  );

  // 4. Failed accusation attempt penalty
  const wrongAttempts = Math.max(0, attempts - 1);
  const attemptPenalty = Math.min(
    ATTEMPT_PENALTY_CAP,
    wrongAttempts * ATTEMPT_PENALTY_PER_WRONG
  );

  // 5. Clean SQL Bonuses (up to +150)
  const bonuses: CleanSqlBonus[] = [];

  const isCleanHints = hintSummary
    ? hintSummary.cleanSolve && hintSummary.totalRevealed === 0
    : true;
  if (isCleanHints) {
    bonuses.push({
      id: 'zero-hints',
      label: 'Zero Hints',
      points: BONUS_ZERO_HINTS,
    });
  }

  if (attempts === 1) {
    bonuses.push({
      id: 'first-try',
      label: 'First-Try Accusation',
      points: BONUS_FIRST_TRY,
    });
  }

  const evidenceSqlPool = (input.evidenceQueries ?? []).filter(
    (q): q is string => typeof q === 'string' && q.trim().length > 0
  );
  const executedSqlPool = (input.executedQueries ?? []).filter(
    (q): q is string => typeof q === 'string' && q.trim().length > 0
  );
  const inspectionPool =
    evidenceSqlPool.length > 0 ? evidenceSqlPool : executedSqlPool;

  if (
    inspectionPool.length > 0 &&
    inspectionPool.some((q) => isExplicitColumnQuery(q))
  ) {
    bonuses.push({
      id: 'explicit-columns',
      label: 'Explicit Columns',
      points: BONUS_EXPLICIT_COLUMNS,
    });
  }

  const surgicalPool =
    executedSqlPool.length > 0 ? executedSqlPool : evidenceSqlPool;
  if (
    queriesRun > 0 &&
    queriesRun <= parQueries &&
    surgicalPool.some((q) => isTargetedAnalyticalSql(q))
  ) {
    bonuses.push({
      id: 'surgical-sql',
      label: 'Surgical SQL',
      points: BONUS_SURGICAL_SQL,
    });
  }

  const bonusTotal = bonuses.reduce((acc, b) => acc + b.points, 0);
  const rawScore =
    SCORE_BASE -
    queryPenalty -
    hintPenalty -
    timePenalty -
    attemptPenalty +
    bonusTotal;

  const totalScore = Math.max(SCORE_MIN_FLOOR, Math.round(rawScore));
  const grade = getScoreGrade(totalScore);

  return {
    baseScore: SCORE_BASE,
    queryPenalty,
    hintPenalty,
    timePenalty,
    attemptPenalty,
    parQueries,
    parMinutes,
    bonuses,
    totalScore,
    grade,
  };
}
