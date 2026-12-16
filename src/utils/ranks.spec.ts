import { describe, expect, it } from 'vitest';
import {
  createInitialCampaignState,
  recordBestScoreInCampaign,
  resetCaseInCampaign,
} from '../store/useCampaignStore';
import type { DailySolveRecord } from '../types/scoring';
import {
  DETECTIVE_RANKS,
  computeCareerTotalPoints,
  getDetectiveRank,
} from './ranks';

function makeDailyRecord(
  dateKey: string,
  score: number
): DailySolveRecord {
  return {
    dateKey,
    caseId: `daily-${dateKey}`,
    caseCode: 'DAILY #001',
    caseTitle: 'MIDNIGHT LEDGER',
    score,
    grade: score >= 950 ? 'S' : 'A',
    queriesRun: 3,
    hintsUsed: 0,
    elapsedMs: 120_000,
    attempts: 1,
    cleanSqlBonusCount: 4,
    solvedAt: 1700000000000,
  };
}

describe('detective ranks progression (src/utils/ranks.ts)', () => {
  it('defines all five progression tiers in ascending threshold order', () => {
    expect(DETECTIVE_RANKS.map((r) => [r.title, r.minPoints])).toEqual([
      ['Junior Analyst', 0],
      ['Field Investigator', 900],
      ['Senior Detective', 2200],
      ['Lead Inspector', 3600],
      ['Chief Inspector', 5000],
    ]);
  });

  it('resolves exact boundaries and progress percentages accurately', () => {
    const start = getDetectiveRank(0);
    expect(start.currentRank.title).toBe('Junior Analyst');
    expect(start.nextRank?.title).toBe('Field Investigator');
    expect(start.pointsToNext).toBe(900);
    expect(start.progressPercent).toBe(0);

    const justBelowField = getDetectiveRank(899);
    expect(justBelowField.currentRank.title).toBe('Junior Analyst');
    expect(justBelowField.pointsToNext).toBe(1);

    const atField = getDetectiveRank(900);
    expect(atField.currentRank.title).toBe('Field Investigator');
    expect(atField.nextRank?.title).toBe('Senior Detective');
    expect(atField.pointsToNext).toBe(1300);
    expect(atField.progressPercent).toBe(0);

    const midSenior = getDetectiveRank(2900);
    expect(midSenior.currentRank.title).toBe('Senior Detective');
    expect(midSenior.nextRank?.title).toBe('Lead Inspector');
    expect(midSenior.progressPercent).toBe(50);

    const justBelowChief = getDetectiveRank(4999);
    expect(justBelowChief.currentRank.title).toBe('Lead Inspector');
    expect(justBelowChief.pointsToNext).toBe(1);

    const atChief = getDetectiveRank(5000);
    expect(atChief.currentRank.title).toBe('Chief Inspector');
    expect(atChief.nextRank).toBeNull();
    expect(atChief.pointsToNext).toBe(0);
    expect(atChief.progressPercent).toBe(100);

    const overChief = getDetectiveRank(8400);
    expect(overChief.currentRank.title).toBe('Chief Inspector');
    expect(overChief.progressPercent).toBe(100);
  });

  it('handles negative or NaN totals defensively', () => {
    expect(getDetectiveRank(-50).currentRank.title).toBe('Junior Analyst');
    expect(getDetectiveRank(Number.NaN).totalPoints).toBe(0);
  });

  it('computes cumulative career points across campaign + daily cases without double counting', () => {
    const total = computeCareerTotalPoints(
      {
        'case-01-vanishing': 1020,
        'case-02-dead-drop': 910,
        'daily-2026-12-14': 850, // lower duplicate than daily store
      },
      {
        '2026-12-14': makeDailyRecord('2026-12-14', 1100),
        '2026-12-15': makeDailyRecord('2026-12-15', 980),
      }
    );

    // 1020 + 910 + max(850, 1100) + 980 = 4010
    expect(total).toBe(4010);
    expect(getDetectiveRank(total).currentRank.title).toBe('Lead Inspector');
  });

  it('never demotes best case score on lower replay or case reset', () => {
    let state = createInitialCampaignState();
    state = recordBestScoreInCampaign(state, 'case-01-vanishing', 1080);
    // Lower replay score must NOT overwrite best score
    state = recordBestScoreInCampaign(state, 'case-01-vanishing', 740);
    expect(state.bestScoresByCaseId['case-01-vanishing']).toBe(1080);

    // Resetting the case must preserve bestScoresByCaseId so rank never drops
    state = resetCaseInCampaign(state, 'case-01-vanishing');
    expect(state.bestScoresByCaseId['case-01-vanishing']).toBe(1080);
    expect(computeCareerTotalPoints(state.bestScoresByCaseId, {})).toBe(1080);
    expect(
      getDetectiveRank(computeCareerTotalPoints(state.bestScoresByCaseId, {}))
        .currentRank.title
    ).toBe('Field Investigator');
  });
});
