import { useCallback, useEffect, useState } from 'react';
import {
  type QueryHistoryItem,
  type RecordHistoryInput,
  type SavedQueryBookmark,
  bookmarksStorageKey,
  deleteQueryBookmark,
  findBookmarkBySql,
  historyStorageKey,
  legacyBookmarksStorageKey,
  legacyHistoryStorageKey,
  parsePersistedBookmarks,
  parsePersistedHistory,
  recordQueryHistory,
  saveQueryBookmark,
  toggleQueryBookmark,
  updateBookmarkLabel,
} from './queryHistoryLogic';
import { readStorageRaw, writeStorage } from './storage';

export type { QueryHistoryItem, SavedQueryBookmark } from './queryHistoryLogic';

function loadHistory(caseId: string): QueryHistoryItem[] {
  return parsePersistedHistory(
    readStorageRaw(historyStorageKey(caseId), undefined, [
      legacyHistoryStorageKey(caseId),
    ]),
    caseId
  );
}

function loadBookmarks(caseId: string): SavedQueryBookmark[] {
  return parsePersistedBookmarks(
    readStorageRaw(bookmarksStorageKey(caseId), undefined, [
      legacyBookmarksStorageKey(caseId),
    ]),
    caseId
  );
}

export interface UseQueryHistoryStoreReturn {
  history: QueryHistoryItem[];
  bookmarks: SavedQueryBookmark[];
  recordExecution: (input: Omit<RecordHistoryInput, 'caseId'>) => void;
  isBookmarked: (sql: string) => boolean;
  toggleBookmark: (sql: string, label?: string) => boolean;
  saveBookmark: (sql: string, label?: string) => { alreadySaved: boolean };
  renameBookmark: (bookmarkId: string, label: string) => void;
  removeBookmark: (bookmarkId: string) => void;
  clearHistory: () => void;
  clearBookmarks: () => void;
  resetQueryStore: () => void;
}

export function useQueryHistoryStore(caseId: string): UseQueryHistoryStoreReturn {
  const [storeState, setStoreState] = useState<{
    caseId: string;
    history: QueryHistoryItem[];
    bookmarks: SavedQueryBookmark[];
  }>(() => ({
    caseId,
    history: loadHistory(caseId),
    bookmarks: loadBookmarks(caseId),
  }));

  const history =
    storeState.caseId === caseId ? storeState.history : loadHistory(caseId);
  const bookmarks =
    storeState.caseId === caseId ? storeState.bookmarks : loadBookmarks(caseId);

  // Reload if caseId changes
  useEffect(() => {
    setStoreState({
      caseId,
      history: loadHistory(caseId),
      bookmarks: loadBookmarks(caseId),
    });
  }, [caseId]);

  useEffect(() => {
    if (storeState.caseId !== caseId) return;
    writeStorage(historyStorageKey(caseId), storeState.history);
  }, [caseId, storeState.caseId, storeState.history]);

  useEffect(() => {
    if (storeState.caseId !== caseId) return;
    writeStorage(bookmarksStorageKey(caseId), storeState.bookmarks);
  }, [caseId, storeState.caseId, storeState.bookmarks]);

  const recordExecution = useCallback(
    (input: Omit<RecordHistoryInput, 'caseId'>) => {
      setStoreState((prev) => {
        const baseHistory =
          prev.caseId === caseId ? prev.history : loadHistory(caseId);
        const baseBookmarks =
          prev.caseId === caseId ? prev.bookmarks : loadBookmarks(caseId);
        return {
          caseId,
          history: recordQueryHistory(baseHistory, { ...input, caseId }),
          bookmarks: baseBookmarks,
        };
      });
    },
    [caseId]
  );

  const isBookmarked = useCallback(
    (sql: string) => Boolean(findBookmarkBySql(bookmarks, sql)),
    [bookmarks]
  );

  const toggleBookmark = useCallback(
    (sql: string, label?: string): boolean => {
      let didBookmark = false;
      setStoreState((prev) => {
        const baseHistory =
          prev.caseId === caseId ? prev.history : loadHistory(caseId);
        const baseBookmarks =
          prev.caseId === caseId ? prev.bookmarks : loadBookmarks(caseId);
        const res = toggleQueryBookmark(baseBookmarks, { caseId, sql, label });
        didBookmark = res.bookmarked;
        return {
          caseId,
          history: baseHistory,
          bookmarks: res.bookmarks,
        };
      });
      return didBookmark;
    },
    [caseId]
  );

  const saveBookmark = useCallback(
    (sql: string, label?: string): { alreadySaved: boolean } => {
      let alreadySaved = false;
      setStoreState((prev) => {
        const baseHistory =
          prev.caseId === caseId ? prev.history : loadHistory(caseId);
        const baseBookmarks =
          prev.caseId === caseId ? prev.bookmarks : loadBookmarks(caseId);
        const res = saveQueryBookmark(baseBookmarks, { caseId, sql, label });
        alreadySaved = res.alreadySaved;
        return {
          caseId,
          history: baseHistory,
          bookmarks: res.bookmarks,
        };
      });
      return { alreadySaved };
    },
    [caseId]
  );

  const renameBookmark = useCallback(
    (bookmarkId: string, label: string) => {
      setStoreState((prev) => ({
        ...prev,
        caseId,
        bookmarks: updateBookmarkLabel(
          prev.caseId === caseId ? prev.bookmarks : loadBookmarks(caseId),
          bookmarkId,
          label
        ),
      }));
    },
    [caseId]
  );

  const removeBookmark = useCallback(
    (bookmarkId: string) => {
      setStoreState((prev) => ({
        ...prev,
        caseId,
        bookmarks: deleteQueryBookmark(
          prev.caseId === caseId ? prev.bookmarks : loadBookmarks(caseId),
          bookmarkId
        ),
      }));
    },
    [caseId]
  );

  const clearHistory = useCallback(() => {
    setStoreState((prev) => ({
      caseId,
      history: [],
      bookmarks: prev.caseId === caseId ? prev.bookmarks : loadBookmarks(caseId),
    }));
  }, [caseId]);

  const clearBookmarks = useCallback(() => {
    setStoreState((prev) => ({
      caseId,
      history: prev.caseId === caseId ? prev.history : loadHistory(caseId),
      bookmarks: [],
    }));
  }, [caseId]);

  const resetQueryStore = useCallback(() => {
    setStoreState({
      caseId,
      history: [],
      bookmarks: [],
    });
  }, [caseId]);

  return {
    history,
    bookmarks,
    recordExecution,
    isBookmarked,
    toggleBookmark,
    saveBookmark,
    renameBookmark,
    removeBookmark,
    clearHistory,
    clearBookmarks,
    resetQueryStore,
  };
}
