import { describe, expect, it } from 'vitest';
import {
  MAX_HISTORY_ENTRIES,
  type QueryHistoryItem,
  deleteQueryBookmark,
  formatRelativeTime,
  parsePersistedBookmarks,
  parsePersistedHistory,
  recordQueryHistory,
  saveQueryBookmark,
  toggleQueryBookmark,
  updateBookmarkLabel,
} from './queryHistoryLogic';

describe('recordQueryHistory', () => {
  it('skips empty and whitespace-only queries', () => {
    const initial: QueryHistoryItem[] = [];
    expect(
      recordQueryHistory(initial, { caseId: 'case-01', sql: '   \n\t  ', status: 'success' })
    ).toEqual([]);
  });

  it('deduplicates consecutive identical SQL strings while preserving non-consecutive repeats', () => {
    let history: QueryHistoryItem[] = [];

    history = recordQueryHistory(history, {
      caseId: 'case-01',
      sql: 'SELECT * FROM suspects;',
      status: 'success',
      rowCount: 5,
      executedAt: 1000,
      id: 'q1',
    });

    // Running identical SQL consecutively updates the head item without duplicating
    history = recordQueryHistory(history, {
      caseId: 'case-01',
      sql: '  SELECT * FROM suspects;  ',
      status: 'success',
      rowCount: 6,
      executedAt: 2000,
      id: 'q2',
    });

    expect(history).toHaveLength(1);
    expect(history[0].id).toBe('q1');
    expect(history[0].rowCount).toBe(6);
    expect(history[0].executedAt).toBe(2000);

    // Different SQL adds a new entry at index 0
    history = recordQueryHistory(history, {
      caseId: 'case-01',
      sql: 'SELECT * FROM call_logs;',
      status: 'error',
      errorTitle: 'Syntax Error',
      executedAt: 3000,
      id: 'q3',
    });
    expect(history).toHaveLength(2);
    expect(history[0].status).toBe('error');

    // Re-running the first query after an intervening query records a new entry
    history = recordQueryHistory(history, {
      caseId: 'case-01',
      sql: 'SELECT * FROM suspects;',
      status: 'success',
      rowCount: 6,
      executedAt: 4000,
      id: 'q4',
    });
    expect(history).toHaveLength(3);
    expect(history[0].id).toBe('q4');
  });

  it('caps history at MAX_HISTORY_ENTRIES (50)', () => {
    let history: QueryHistoryItem[] = [];
    for (let i = 1; i <= 65; i += 1) {
      history = recordQueryHistory(history, {
        caseId: 'case-01',
        sql: `SELECT ${i};`,
        status: 'success',
        rowCount: 1,
        executedAt: i * 1000,
      });
    }

    expect(history).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(history[0].sql).toBe('SELECT 65;');
    expect(history[history.length - 1].sql).toBe('SELECT 16;');
  });
});

describe('query bookmarks and persistence', () => {
  it('toggles, saves idempotently, renames, and deletes bookmarks', () => {
    const first = toggleQueryBookmark([], {
      caseId: 'case-01',
      sql: 'SELECT * FROM access_events WHERE exit_at IS NULL;',
      savedAt: 1000,
      id: 'bm-1',
    });
    expect(first.bookmarked).toBe(true);
    expect(first.bookmarks).toHaveLength(1);
    expect(first.bookmarks[0].label).toBe('Query · access_events');

    // saveQueryBookmark is idempotent for already-saved SQL
    const second = saveQueryBookmark(first.bookmarks, {
      caseId: 'case-01',
      sql: '  SELECT * FROM access_events WHERE exit_at IS NULL; ',
      savedAt: 2000,
    });
    expect(second.alreadySaved).toBe(true);
    expect(second.bookmarks).toHaveLength(1);

    // Rename inline label
    const renamed = updateBookmarkLabel(second.bookmarks, 'bm-1', 'Night shift access');
    expect(renamed[0].label).toBe('Night shift access');

    // Delete cleanly
    const deleted = deleteQueryBookmark(renamed, 'bm-1');
    expect(deleted).toHaveLength(0);
  });

  it('safely parses persisted history and bookmarks and ignores corrupt JSON', () => {
    expect(parsePersistedHistory(null, 'case-01')).toEqual([]);
    expect(parsePersistedHistory('{corrupt', 'case-01')).toEqual([]);
    expect(parsePersistedBookmarks('{corrupt', 'case-01')).toEqual([]);

    const rawHistory = JSON.stringify([
      {
        id: 'h1',
        caseId: 'case-01',
        sql: 'SELECT 1;',
        executedAt: 5000,
        status: 'success',
        rowCount: 1,
      },
      { id: 'bad', sql: '   ', executedAt: 5000, status: 'success' },
    ]);
    const parsedHistory = parsePersistedHistory(rawHistory, 'case-01');
    expect(parsedHistory).toHaveLength(1);
    expect(parsedHistory[0].id).toBe('h1');

    const rawBookmarks = JSON.stringify([
      {
        id: 'b1',
        caseId: 'case-01',
        sql: 'SELECT * FROM suspects;',
        label: 'All suspects',
        savedAt: 9000,
      },
    ]);
    const parsedBookmarks = parsePersistedBookmarks(rawBookmarks, 'case-01');
    expect(parsedBookmarks).toHaveLength(1);
    expect(parsedBookmarks[0].label).toBe('All suspects');
  });

  it('formats relative timestamps concisely', () => {
    const now = 1_000_000;
    expect(formatRelativeTime(now - 3_000, now)).toBe('just now');
    expect(formatRelativeTime(now - 35_000, now)).toBe('35s ago');
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatRelativeTime(now - 3 * 3600_000, now)).toBe('3h ago');
  });
});
