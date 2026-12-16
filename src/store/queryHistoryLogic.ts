import { caseBookmarksKey, caseHistoryKey } from './storage';

export const MAX_HISTORY_ENTRIES = 50;

export interface QueryHistoryItem {
  id: string;
  caseId: string;
  sql: string;
  executedAt: number;
  status: 'success' | 'error';
  rowCount?: number;
  executionTimeMs?: number;
  errorTitle?: string;
}

export interface SavedQueryBookmark {
  id: string;
  caseId: string;
  sql: string;
  label: string;
  savedAt: number;
}

export interface RecordHistoryInput {
  caseId: string;
  sql: string;
  status: 'success' | 'error';
  rowCount?: number;
  executionTimeMs?: number;
  errorTitle?: string;
  executedAt?: number;
  id?: string;
}

export function legacyHistoryStorageKey(caseId: string): string {
  return `going-dark.query-history.${caseId}.v1`;
}

export function legacyBookmarksStorageKey(caseId: string): string {
  return `going-dark.query-bookmarks.${caseId}.v1`;
}

export function historyStorageKey(caseId: string): string {
  return caseHistoryKey(caseId);
}

export function bookmarksStorageKey(caseId: string): string {
  return caseBookmarksKey(caseId);
}

export function normalizeSqlForCompare(sql: string): string {
  return sql.trim();
}

/**
 * Records an executed query into history:
 * - Skips empty / whitespace-only queries.
 * - Deduplicates consecutive identical SQL strings by updating the most recent entry in place.
 * - Caps total history at MAX_HISTORY_ENTRIES (50).
 */
export function recordQueryHistory(
  current: readonly QueryHistoryItem[],
  input: RecordHistoryInput
): QueryHistoryItem[] {
  const normalized = normalizeSqlForCompare(input.sql);
  if (!normalized) {
    return [...current];
  }

  const now = input.executedAt ?? Date.now();
  const nextEntry: QueryHistoryItem = {
    id: input.id ?? `qh-${now}-${Math.random().toString(36).slice(2, 7)}`,
    caseId: input.caseId,
    sql: normalized,
    executedAt: now,
    status: input.status,
    rowCount: input.rowCount,
    executionTimeMs: input.executionTimeMs,
    errorTitle: input.errorTitle,
  };

  if (current.length > 0 && normalizeSqlForCompare(current[0].sql) === normalized) {
    const updatedHead: QueryHistoryItem = {
      ...nextEntry,
      id: current[0].id,
    };
    return [updatedHead, ...current.slice(1, MAX_HISTORY_ENTRIES)];
  }

  return [nextEntry, ...current].slice(0, MAX_HISTORY_ENTRIES);
}

/**
 * Generates a concise default bookmark label from a SQL string.
 */
export function deriveDefaultBookmarkLabel(sql: string): string {
  const normalized = sql.replace(/\s+/g, ' ').trim();
  const fromMatch = normalized.match(/\bfrom\s+["`\[]?([a-zA-Z_][a-zA-Z0-9_]*)["`\]]?/i);
  if (fromMatch) {
    return `Query · ${fromMatch[1]}`;
  }
  return normalized.length > 28 ? `${normalized.slice(0, 28)}…` : normalized || 'Saved query';
}

export function findBookmarkBySql(
  bookmarks: readonly SavedQueryBookmark[],
  sql: string
): SavedQueryBookmark | undefined {
  const normalized = normalizeSqlForCompare(sql);
  if (!normalized) return undefined;
  return bookmarks.find((item) => normalizeSqlForCompare(item.sql) === normalized);
}

/**
 * Toggles bookmark status for a SQL query (adds if absent, removes if already bookmarked).
 */
export function toggleQueryBookmark(
  current: readonly SavedQueryBookmark[],
  input: {
    caseId: string;
    sql: string;
    label?: string;
    savedAt?: number;
    id?: string;
  }
): { bookmarks: SavedQueryBookmark[]; bookmarked: boolean; item?: SavedQueryBookmark } {
  const normalized = normalizeSqlForCompare(input.sql);
  if (!normalized) {
    return { bookmarks: [...current], bookmarked: false };
  }

  const existing = findBookmarkBySql(current, normalized);
  if (existing) {
    return {
      bookmarks: current.filter((b) => b.id !== existing.id),
      bookmarked: false,
    };
  }

  const now = input.savedAt ?? Date.now();
  const created: SavedQueryBookmark = {
    id: input.id ?? `qb-${now}-${Math.random().toString(36).slice(2, 7)}`,
    caseId: input.caseId,
    sql: normalized,
    label: input.label?.trim() || deriveDefaultBookmarkLabel(normalized),
    savedAt: now,
  };

  return {
    bookmarks: [created, ...current],
    bookmarked: true,
    item: created,
  };
}

/**
 * Ensures a query is bookmarked (idempotent add — used for Cmd/Ctrl+S).
 */
export function saveQueryBookmark(
  current: readonly SavedQueryBookmark[],
  input: {
    caseId: string;
    sql: string;
    label?: string;
    savedAt?: number;
    id?: string;
  }
): { bookmarks: SavedQueryBookmark[]; alreadySaved: boolean; item?: SavedQueryBookmark } {
  const normalized = normalizeSqlForCompare(input.sql);
  if (!normalized) {
    return { bookmarks: [...current], alreadySaved: false };
  }

  const existing = findBookmarkBySql(current, normalized);
  if (existing) {
    return { bookmarks: [...current], alreadySaved: true, item: existing };
  }

  const res = toggleQueryBookmark(current, input);
  return { bookmarks: res.bookmarks, alreadySaved: false, item: res.item };
}

export function updateBookmarkLabel(
  current: readonly SavedQueryBookmark[],
  bookmarkId: string,
  nextLabel: string
): SavedQueryBookmark[] {
  const trimmed = nextLabel.trim();
  return current.map((item) => {
    if (item.id !== bookmarkId) return item;
    return {
      ...item,
      label: trimmed || deriveDefaultBookmarkLabel(item.sql),
    };
  });
}

export function deleteQueryBookmark(
  current: readonly SavedQueryBookmark[],
  bookmarkId: string
): SavedQueryBookmark[] {
  return current.filter((item) => item.id !== bookmarkId);
}

export function parsePersistedHistory(raw: string | null, caseId: string): QueryHistoryItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is QueryHistoryItem =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.sql === 'string' &&
              item.sql.trim().length > 0 &&
              typeof item.executedAt === 'number' &&
              (item.status === 'success' || item.status === 'error')
          )
      )
      .map((item) => ({ ...item, caseId: item.caseId || caseId }))
      .slice(0, MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function parsePersistedBookmarks(
  raw: string | null,
  caseId: string
): SavedQueryBookmark[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedQueryBookmark =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.sql === 'string' &&
              item.sql.trim().length > 0 &&
              typeof item.savedAt === 'number'
          )
      )
      .map((item) => ({
        ...item,
        caseId: item.caseId || caseId,
        label:
          typeof item.label === 'string' && item.label.trim()
            ? item.label.trim()
            : deriveDefaultBookmarkLabel(item.sql),
      }));
  } catch {
    return [];
  }
}

export function formatRelativeTime(timestamp: number, now: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
