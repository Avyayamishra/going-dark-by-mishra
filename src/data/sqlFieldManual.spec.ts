import { describe, expect, it } from 'vitest';
import {
  SQL_FIELD_MANUAL_ENTRIES,
  filterFieldManualEntries,
} from './sqlFieldManual';

describe('SQL Field Manual dataset & filtering', () => {
  it('covers all four investigative tiers with concise entries and realistic SQL', () => {
    const tiers = new Set(SQL_FIELD_MANUAL_ENTRIES.map((e) => e.tier));
    expect(tiers).toEqual(new Set(['rookie', 'detective', 'master', 'field-notes']));
    expect(SQL_FIELD_MANUAL_ENTRIES.length).toBeGreaterThanOrEqual(16);
    expect(SQL_FIELD_MANUAL_ENTRIES.every((e) => e.sql.trim().length > 0)).toBe(true);
  });

  it('filters strictly by selected tier', () => {
    const masterOnly = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, '', 'master');
    expect(masterOnly.length).toBe(4);
    expect(masterOnly.every((e) => e.tier === 'master')).toBe(true);

    const trapsOnly = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, '', 'field-notes');
    expect(trapsOnly.length).toBe(4);
    expect(trapsOnly.every((e) => e.tier === 'field-notes')).toBe(true);
  });

  it('searches across title, keywords, explanation, SQL syntax, and watchOut notes', () => {
    const byFunction = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, 'coalesce', 'all');
    expect(byFunction.map((e) => e.id)).toContain('trap-coalesce-nulls');

    const byKeyword = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, 'anti-join', 'all');
    expect(byKeyword.map((e) => e.id)).toContain('master-anti-join');

    const byWatchOut = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, '1-indexed', 'all');
    expect(byWatchOut.map((e) => e.id)).toContain('trap-trim-substr');

    const multiWord = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, 'timezone utc', 'all');
    expect(multiWord.map((e) => e.id)).toContain('trap-datetime-timezone');
  });

  it('combines text search and tier filter together', () => {
    const nullInRookie = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, 'null', 'rookie');
    expect(nullInRookie.every((e) => e.tier === 'rookie')).toBe(true);
    expect(nullInRookie.map((e) => e.id)).toContain('rookie-is-null');

    const noMatch = filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, 'zzzz-no-match', 'all');
    expect(noMatch).toEqual([]);
  });
});
