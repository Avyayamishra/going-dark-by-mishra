import { describe, expect, it } from 'vitest';
import { DAILY_MICRO_CASE_POOL } from '../cases/daily/pool';
import type { CaseScoreBreakdown } from '../types/scoring';
import { buildShareableResultCard } from './shareCard';

const SAMPLE_S_BREAKDOWN: CaseScoreBreakdown = {
  baseScore: 1000,
  queryPenalty: 0,
  hintPenalty: 0,
  timePenalty: 0,
  attemptPenalty: 0,
  parQueries: 5,
  parMinutes: 5,
  bonuses: [
    { id: 'zero-hints', label: 'Zero Hints', points: 50 },
    { id: 'first-try', label: 'First-Try Accusation', points: 50 },
    { id: 'explicit-columns', label: 'Explicit Columns', points: 25 },
    { id: 'surgical-sql', label: 'Surgical SQL', points: 25 },
  ],
  totalScore: 1150,
  grade: 'S',
};

describe('spoiler-free shareable result card (src/utils/shareCard.ts)', () => {
  it('formats a daily micro-case result card with date, streak, grade meter, and bonuses', () => {
    const card = buildShareableResultCard({
      caseCode: 'DAILY #348',
      isDaily: true,
      dateKey: '2026-12-14',
      rankTitle: 'Senior Detective',
      scoreBreakdown: SAMPLE_S_BREAKDOWN,
      elapsedMs: 134_000,
      queriesRun: 4,
      hintsUsed: 0,
      streakDays: 6,
    });

    expect(card).toBe(
      [
        'GOING DARK // DAILY #348 (2026-12-14)',
        'Rank: Senior Detective · Grade: S (1,150 pts)',
        'Time: 02:14 · Queries: 4 · Hints: 0 · Streak: 6d',
        '[■ ■ ■ ■ ■] Clean Solve · First Try · Explicit Columns · Surgical SQL',
      ].join('\n')
    );
  });

  it('formats a campaign case result card without daily date or streak', () => {
    const bBreakdown: CaseScoreBreakdown = {
      ...SAMPLE_S_BREAKDOWN,
      bonuses: [],
      totalScore: 710,
      grade: 'B',
    };
    const card = buildShareableResultCard({
      caseCode: 'CASE 02 // DEAD DROP',
      isDaily: false,
      rankTitle: 'Field Investigator',
      scoreBreakdown: bBreakdown,
      elapsedMs: 512_000,
      queriesRun: 11,
      hintsUsed: 2,
      streakDays: 4,
    });

    expect(card).toContain('GOING DARK // CASE 02 // DEAD DROP');
    expect(card).not.toContain('Streak:');
    expect(card).toContain('[■ ■ ■ □ □] Case Closed');
  });

  it('never leaks suspect names, motives, methods, table names, or SQL keywords', () => {
    const card = buildShareableResultCard({
      caseCode: 'DAILY #348',
      isDaily: true,
      dateKey: '2026-12-14',
      rankTitle: 'Chief Inspector',
      scoreBreakdown: SAMPLE_S_BREAKDOWN,
      elapsedMs: 95_000,
      queriesRun: 3,
      hintsUsed: 0,
      streakDays: 3,
    });

    const upper = card.toUpperCase();
    for (const forbidden of [
      'SELECT',
      'WHERE',
      'JOIN',
      'GROUP BY',
      'HAVING',
      'FROM',
      'BOND_TRANSFERS',
      'VAULT_CLERKS',
      'PAYOUTS',
      'PORT_CALLS',
    ]) {
      expect(upper).not.toContain(forbidden);
    }

    for (const template of DAILY_MICRO_CASE_POOL) {
      for (const suspect of template.accusation.suspects) {
        expect(card).not.toContain(suspect.label);
      }
      for (const motive of template.accusation.motives) {
        expect(card).not.toContain(motive.label);
      }
      for (const method of template.accusation.methods) {
        expect(card).not.toContain(method.label);
      }
    }
  });
});
