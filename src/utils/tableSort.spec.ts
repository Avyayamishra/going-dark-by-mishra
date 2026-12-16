import { describe, expect, it } from 'vitest';
import {
  compareCellValues,
  cycleSortState,
  sortRowsByColumn,
} from './tableSort';

describe('cycleSortState', () => {
  it('cycles none -> asc -> desc -> none for the same column', () => {
    const s1 = cycleSortState(null, 'event_id');
    expect(s1).toEqual({ column: 'event_id', direction: 'asc' });

    const s2 = cycleSortState(s1, 'event_id');
    expect(s2).toEqual({ column: 'event_id', direction: 'desc' });

    const s3 = cycleSortState(s2, 'event_id');
    expect(s3).toBeNull();
  });

  it('resets to asc when switching to a different column', () => {
    const current = { column: 'event_id', direction: 'desc' as const };
    expect(cycleSortState(current, 'full_name')).toEqual({
      column: 'full_name',
      direction: 'asc',
    });
  });
});

describe('compareCellValues & sortRowsByColumn', () => {
  it('sorts numeric values numerically rather than lexicographically', () => {
    const rows = [{ id: 100 }, { id: 2 }, { id: 15 }, { id: -4 }, { id: 3.5 }];
    const asc = sortRowsByColumn(rows, { column: 'id', direction: 'asc' }, (r, c) => r[c as 'id']);
    expect(asc.map((r) => r.id)).toEqual([-4, 2, 3.5, 15, 100]);

    const desc = sortRowsByColumn(rows, { column: 'id', direction: 'desc' }, (r, c) => r[c as 'id']);
    expect(desc.map((r) => r.id)).toEqual([100, 15, 3.5, 2, -4]);
  });

  it('always places NULL and undefined values at the bottom regardless of sort direction', () => {
    const rows: Array<{ label: string | null | undefined; score: number | null }> = [
      { label: 'charlie', score: null },
      { label: null, score: 10 },
      { label: 'Alpha', score: 2 },
      { label: undefined, score: 50 },
      { label: 'beta', score: null },
    ];

    const ascScore = sortRowsByColumn(rows, { column: 'score', direction: 'asc' }, (r) => r.score);
    expect(ascScore.map((r) => r.score)).toEqual([2, 10, 50, null, null]);

    const descScore = sortRowsByColumn(rows, { column: 'score', direction: 'desc' }, (r) => r.score);
    expect(descScore.map((r) => r.score)).toEqual([50, 10, 2, null, null]);

    const ascLabel = sortRowsByColumn(rows, { column: 'label', direction: 'asc' }, (r) => r.label);
    expect(ascLabel.map((r) => r.label)).toEqual(['Alpha', 'beta', 'charlie', null, undefined]);

    const descLabel = sortRowsByColumn(rows, { column: 'label', direction: 'desc' }, (r) => r.label);
    expect(descLabel.map((r) => r.label)).toEqual(['charlie', 'beta', 'Alpha', null, undefined]);
  });

  it('sorts ISO timestamps and strings lexicographically (case-insensitive)', () => {
    const rows = [
      { ts: '2026-11-15 00:04:11', name: 'sora' },
      { ts: '2026-11-14 23:34:12', name: 'Elena' },
      { ts: '2026-11-14 23:46:55', name: 'julian' },
      { ts: null, name: 'Aris' },
    ];

    const ascTs = sortRowsByColumn(rows, { column: 'ts', direction: 'asc' }, (r) => r.ts);
    expect(ascTs.map((r) => r.ts)).toEqual([
      '2026-11-14 23:34:12',
      '2026-11-14 23:46:55',
      '2026-11-15 00:04:11',
      null,
    ]);

    const ascName = sortRowsByColumn(rows, { column: 'name', direction: 'asc' }, (r) => r.name);
    expect(ascName.map((r) => r.name)).toEqual(['Aris', 'Elena', 'julian', 'sora']);
  });

  it('handles mixed numeric and non-numeric values predictably', () => {
    const values: unknown[] = ['Vault C', 42, null, '10', 3, 'Archive'];
    const asc = [...values].sort((a, b) => compareCellValues(a, b, 'asc'));
    expect(asc).toEqual([3, '10', 42, 'Archive', 'Vault C', null]);

    const desc = [...values].sort((a, b) => compareCellValues(a, b, 'desc'));
    expect(desc).toEqual(['Vault C', 'Archive', 42, '10', 3, null]);
  });

  it('does not mutate the input array and returns a copy when sort is null', () => {
    const original = [{ v: 3 }, { v: 1 }, { v: 2 }];
    const unsorted = sortRowsByColumn(original, null, (r) => r.v);
    expect(unsorted).toEqual(original);
    expect(unsorted).not.toBe(original);

    const sorted = sortRowsByColumn(original, { column: 'v', direction: 'asc' }, (r) => r.v);
    expect(sorted.map((r) => r.v)).toEqual([1, 2, 3]);
    expect(original.map((r) => r.v)).toEqual([3, 1, 2]);
  });
});
