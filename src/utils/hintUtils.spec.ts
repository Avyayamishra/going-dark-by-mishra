import { describe, expect, it } from 'vitest';
import { CASE_01_HINTS } from '../cases/case01/hints';
import { CASE_02_HINTS } from '../cases/case02/hints';
import { CASE_03_HINTS } from '../cases/case03/hints';
import type { RevealedHintRecord } from '../types/hints';
import {
  HINT_TIER_WEIGHTS,
  computeHintUsageSummary,
  formatHintBreakdown,
  getVisibleHintTopics,
} from './hintUtils';

describe('hintUtils', () => {
  it('defines canonical tier weights (1, 2, 4)', () => {
    expect(HINT_TIER_WEIGHTS).toEqual({ 1: 1, 2: 2, 3: 4 });
  });

  it('returns cleanSolve: true and zero penalty when no hints are revealed', () => {
    const summary = computeHintUsageSummary([]);
    expect(summary).toEqual({
      totalRevealed: 0,
      tier1Count: 0,
      tier2Count: 0,
      tier3Count: 0,
      penaltyPoints: 0,
      cleanSolve: true,
    });
    expect(formatHintBreakdown(summary)).toBe('');
  });

  it('calculates weighted efficiency penalties accurately across tiers', () => {
    const records: RevealedHintRecord[] = [
      { topicId: 't1', tier: 1, revealedAt: 100 },
      { topicId: 't1', tier: 2, revealedAt: 200 },
      { topicId: 't1', tier: 3, revealedAt: 300 },
      { topicId: 't2', tier: 1, revealedAt: 400 },
    ];

    const summary = computeHintUsageSummary(records);
    expect(summary).toEqual({
      totalRevealed: 4,
      tier1Count: 2,
      tier2Count: 1,
      tier3Count: 1,
      penaltyPoints: 2 * 1 + 1 * 2 + 1 * 4,
      cleanSolve: false,
    });
    expect(formatHintBreakdown(summary)).toBe('2×Nudge · 1×Schema · 1×SQL');
  });

  it('deduplicates repeated (topicId, tier) records and ignores invalid tiers', () => {
    const records = [
      { topicId: 'c01-vault-overrides', tier: 1, revealedAt: 100 },
      { topicId: 'c01-vault-overrides', tier: 1, revealedAt: 150 },
      { topicId: 'c01-vault-overrides', tier: 2, revealedAt: 200 },
      { topicId: 'c01-vault-overrides', tier: 2, revealedAt: 250 },
      { topicId: 'c01-vault-overrides', tier: 99 as unknown as 1, revealedAt: 300 },
    ] satisfies RevealedHintRecord[];

    const summary = computeHintUsageSummary(records);
    expect(summary.totalRevealed).toBe(2);
    expect(summary.tier1Count).toBe(1);
    expect(summary.tier2Count).toBe(1);
    expect(summary.tier3Count).toBe(0);
    expect(summary.penaltyPoints).toBe(3);
    expect(summary.cleanSolve).toBe(false);
    expect(formatHintBreakdown(summary)).toBe('1×Nudge · 1×Schema');
  });

  it('hides stage-gated Case 01 hints until stage-01-comms is unlocked', () => {
    const initial = getVisibleHintTopics(CASE_01_HINTS, []);
    expect(initial.map((t) => t.id)).toEqual([
      'c01-vault-overrides',
      'c01-timezone-and-nulls',
      'c01-burner-calls',
    ]);

    const afterUnlock = getVisibleHintTopics(CASE_01_HINTS, [
      'stage-01-comms',
    ]);
    expect(afterUnlock.map((t) => t.id)).toEqual([
      'c01-vault-overrides',
      'c01-timezone-and-nulls',
      'c01-burner-calls',
      'c01-decrypted-handles',
    ]);
  });

  it('hides stage-gated Case 02 hints until stage-02-wire-ledger is unlocked', () => {
    const initial = getVisibleHintTopics(CASE_02_HINTS, []);
    expect(initial.map((t) => t.id)).toEqual([
      'c02-split-invoices',
      'c02-typo-vendors',
      'c02-bid-timezone',
    ]);

    const afterUnlock = getVisibleHintTopics(CASE_02_HINTS, [
      'stage-02-wire-ledger',
    ]);
    expect(afterUnlock.map((t) => t.id)).toEqual([
      'c02-split-invoices',
      'c02-typo-vendors',
      'c02-bid-timezone',
      'c02-wire-payout',
    ]);
  });

  it('hides stage-gated Case 03 hints until stage-03-relay-dump is unlocked', () => {
    const initial = getVisibleHintTopics(CASE_03_HINTS, []);
    expect(initial.map((t) => t.id)).toEqual([
      'c03-missing-checkin',
      'c03-impossible-travel',
      'c03-cloned-serial',
    ]);

    const afterUnlock = getVisibleHintTopics(CASE_03_HINTS, [
      'stage-03-relay-dump',
    ]);
    expect(afterUnlock.map((t) => t.id)).toEqual([
      'c03-missing-checkin',
      'c03-impossible-travel',
      'c03-cloned-serial',
      'c03-verify-intercept',
    ]);
  });

  it('ensures Tier 3 SQL examples never hardcode culprit names across all 3 cases', () => {
    const allTopics = [...CASE_01_HINTS, ...CASE_02_HINTS, ...CASE_03_HINTS];
    for (const topic of allTopics) {
      const tier3 = topic.tiers[2];
      expect(tier3.tier).toBe(3);
      expect(tier3.kind).toBe('syntax');
      expect(tier3.sqlExample).toBeTruthy();
      const lower = tier3.sqlExample!.toLowerCase();
      expect(lower).not.toContain('marcus');
      expect(lower).not.toContain('vance');
      expect(lower).not.toContain('nadia');
      expect(lower).not.toContain('okafor');
      expect(lower).not.toContain('soren');
      expect(lower).not.toContain('halvorsen');
      expect(lower).not.toContain('kestrel');
    }
  });
});
