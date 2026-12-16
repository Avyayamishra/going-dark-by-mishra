import { describe, expect, it } from 'vitest';
import type { HintUsageSummary } from '../types/hints';
import {
  ATTEMPT_PENALTY_CAP,
  ATTEMPT_PENALTY_PER_WRONG,
  BONUS_EXPLICIT_COLUMNS,
  BONUS_FIRST_TRY,
  BONUS_SURGICAL_SQL,
  BONUS_ZERO_HINTS,
  HINT_PENALTY_CAP,
  HINT_PENALTY_UNIT,
  QUERY_PENALTY_CAP,
  QUERY_PENALTY_PER_OVER,
  SCORE_BASE,
  SCORE_MIN_FLOOR,
  TIME_PENALTY_CAP,
  TIME_PENALTY_PER_MINUTE_OVER,
  computeCaseScore,
  getDefaultParQueries,
  getScoreGrade,
  isExplicitColumnQuery,
  isTargetedAnalyticalSql,
} from './scoring';

function makeHintSummary(
  overrides: Partial<HintUsageSummary> = {}
): HintUsageSummary {
  const tier1Count = overrides.tier1Count ?? 0;
  const tier2Count = overrides.tier2Count ?? 0;
  const tier3Count = overrides.tier3Count ?? 0;
  const totalRevealed =
    overrides.totalRevealed ?? tier1Count + tier2Count + tier3Count;
  const penaltyPoints =
    overrides.penaltyPoints ?? tier1Count * 1 + tier2Count * 2 + tier3Count * 4;
  return {
    totalRevealed,
    tier1Count,
    tier2Count,
    tier3Count,
    penaltyPoints,
    cleanSolve: overrides.cleanSolve ?? totalRevealed === 0,
  };
}

describe('scoring engine (src/utils/scoring.ts)', () => {
  it('derives sensible parQueries across case tiers and daily micro-cases', () => {
    expect(getDefaultParQueries('rookie', 12, false)).toBe(8);
    expect(getDefaultParQueries('detective', 18, false)).toBe(12);
    expect(getDefaultParQueries('master', 25, false)).toBe(16);
    expect(getDefaultParQueries('finale', 30, false)).toBe(20);
    expect(getDefaultParQueries('detective', 5, true)).toBe(5);
    expect(getDefaultParQueries('rookie', 5, false)).toBe(5);
  });

  it('maps score grades accurately at every threshold boundary', () => {
    expect(getScoreGrade(1150)).toBe('S');
    expect(getScoreGrade(950)).toBe('S');
    expect(getScoreGrade(949)).toBe('A');
    expect(getScoreGrade(820)).toBe('A');
    expect(getScoreGrade(819)).toBe('B');
    expect(getScoreGrade(680)).toBe('B');
    expect(getScoreGrade(679)).toBe('C');
    expect(getScoreGrade(520)).toBe('C');
    expect(getScoreGrade(519)).toBe('D');
    expect(getScoreGrade(100)).toBe('D');
  });

  it('detects explicit column projections vs SELECT * wildcards', () => {
    expect(isExplicitColumnQuery('SELECT id, full_name FROM vault_clerks')).toBe(
      true
    );
    expect(
      isExplicitColumnQuery(
        'WITH cte AS (SELECT * FROM a) SELECT cte.id, cte.amount FROM cte'
      )
    ).toBe(true);
    expect(isExplicitColumnQuery('SELECT * FROM vault_clerks LIMIT 10')).toBe(
      false
    );
    expect(isExplicitColumnQuery('SELECT v.* FROM vault_clerks v')).toBe(false);
    expect(
      isExplicitColumnQuery('-- comment SELECT id FROM x\nSELECT * FROM y')
    ).toBe(false);
    expect(isExplicitColumnQuery('   ')).toBe(false);
  });

  it('detects targeted analytical SQL clauses', () => {
    expect(
      isTargetedAnalyticalSql(
        'SELECT id FROM bond_transfers WHERE amount_usd > 100000'
      )
    ).toBe(true);
    expect(
      isTargetedAnalyticalSql(
        'SELECT a.id FROM a JOIN b ON a.id = b.a_id'
      )
    ).toBe(true);
    expect(
      isTargetedAnalyticalSql(
        'SELECT vendor, SUM(amount) FROM payouts GROUP BY vendor HAVING COUNT(*) >= 3'
      )
    ).toBe(true);
    expect(
      isTargetedAnalyticalSql(
        'WITH x AS (SELECT id FROM t) SELECT id FROM x'
      )
    ).toBe(true);
    expect(
      isTargetedAnalyticalSql('SELECT id, full_name FROM vault_clerks LIMIT 20')
    ).toBe(false);
  });

  it('awards perfect S-grade 1,150 pts with all four Clean SQL bonuses', () => {
    const result = computeCaseScore({
      caseTier: 'rookie',
      estimatedMinutes: 5,
      parQueries: 5,
      isDaily: true,
      queriesRun: 3,
      elapsedMs: 140_000,
      attempts: 1,
      hintSummary: makeHintSummary(),
      evidenceQueries: [
        "SELECT b.id, c.full_name FROM bond_transfers b JOIN vault_clerks c ON c.id = b.clerk_id WHERE b.transfer_ref LIKE 'MAN-%'",
      ],
      executedQueries: [
        "SELECT b.id, c.full_name FROM bond_transfers b JOIN vault_clerks c ON c.id = b.clerk_id WHERE b.transfer_ref LIKE 'MAN-%'",
      ],
    });

    expect(result.baseScore).toBe(SCORE_BASE);
    expect(result.queryPenalty).toBe(0);
    expect(result.hintPenalty).toBe(0);
    expect(result.timePenalty).toBe(0);
    expect(result.attemptPenalty).toBe(0);
    expect(result.bonuses.map((b) => b.id)).toEqual([
      'zero-hints',
      'first-try',
      'explicit-columns',
      'surgical-sql',
    ]);
    expect(result.totalScore).toBe(
      SCORE_BASE +
        BONUS_ZERO_HINTS +
        BONUS_FIRST_TRY +
        BONUS_EXPLICIT_COLUMNS +
        BONUS_SURGICAL_SQL
    );
    expect(result.totalScore).toBe(1150);
    expect(result.grade).toBe('S');
  });

  it('applies weighted hint penalties strictly using HINT_TIER_WEIGHTS (1, 2, 4)', () => {
    const result = computeCaseScore({
      caseTier: 'detective',
      estimatedMinutes: 15,
      parQueries: 12,
      queriesRun: 6,
      elapsedMs: 420_000,
      attempts: 1,
      hintSummary: makeHintSummary({
        tier1Count: 1,
        tier2Count: 1,
        tier3Count: 1,
      }),
      evidenceQueries: ['SELECT * FROM payouts'],
      executedQueries: ['SELECT * FROM payouts'],
    });

    // Weighted units: 1*1 + 1*2 + 1*4 = 7 => 7 * 35 = 245
    expect(result.hintPenalty).toBe(7 * HINT_PENALTY_UNIT);
    expect(result.bonuses.map((b) => b.id)).toEqual(['first-try']);
    expect(result.totalScore).toBe(1000 - 245 + 50);
    expect(result.grade).toBe('B');
  });

  it('applies query, gentle time, and failed-attempt penalties with clean caps', () => {
    const mild = computeCaseScore({
      caseTier: 'rookie',
      estimatedMinutes: 10,
      parQueries: 8,
      queriesRun: 11, // 3 over => 60
      elapsedMs: 13.4 * 60_000, // 3 full mins over => 30
      attempts: 3, // 2 wrong => 120
      hintSummary: makeHintSummary(),
      evidenceQueries: ['SELECT * FROM employees'],
      executedQueries: ['SELECT * FROM employees WHERE id = 1'],
    });

    expect(mild.queryPenalty).toBe(3 * QUERY_PENALTY_PER_OVER);
    expect(mild.timePenalty).toBe(3 * TIME_PENALTY_PER_MINUTE_OVER);
    expect(mild.attemptPenalty).toBe(2 * ATTEMPT_PENALTY_PER_WRONG);
    // Over parQueries => no surgical-sql bonus; SELECT * evidence => no explicit-columns; attempts=3 => no first-try
    expect(mild.bonuses.map((b) => b.id)).toEqual(['zero-hints']);
    expect(mild.totalScore).toBe(1000 - 60 - 30 - 120 + 50);
    expect(mild.grade).toBe('A');

    // Extreme penalties must cap cleanly and never dip below SCORE_MIN_FLOOR (100)
    const extreme = computeCaseScore({
      caseTier: 'rookie',
      estimatedMinutes: 5,
      parQueries: 5,
      queriesRun: 80,
      elapsedMs: 120 * 60_000,
      attempts: 12,
      hintSummary: makeHintSummary({
        tier1Count: 5,
        tier2Count: 5,
        tier3Count: 5,
      }),
      evidenceQueries: ['SELECT * FROM t'],
      executedQueries: ['SELECT * FROM t'],
    });

    expect(extreme.queryPenalty).toBe(QUERY_PENALTY_CAP);
    expect(extreme.hintPenalty).toBe(HINT_PENALTY_CAP);
    expect(extreme.timePenalty).toBe(TIME_PENALTY_CAP);
    expect(extreme.attemptPenalty).toBe(ATTEMPT_PENALTY_CAP);
    expect(extreme.totalScore).toBe(SCORE_MIN_FLOOR);
    expect(extreme.grade).toBe('D');
  });
});
