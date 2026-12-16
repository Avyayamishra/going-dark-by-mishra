import { describe, expect, it } from 'vitest';
import {
  STORAGE_PREFIX,
  STORAGE_VERSION,
  buildStorageKey,
  caseBoardKey,
  caseHistoryKey,
  clearCaseStorageKeys,
  exportWorkspaceState,
  importWorkspaceState,
  readStorage,
  writeStorage,
  type StorageBackend,
} from './storage';

function createMemoryBackend(
  options: { throwOnSet?: boolean; throwOnGet?: boolean } = {}
): StorageBackend & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      if (options.throwOnGet) throw new Error('SecurityError');
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.throwOnSet) throw new Error('QuotaExceededError');
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

describe('versioned storage layer', () => {
  it('reads and writes JSON safely under going-dark:v1:* keys and falls back on corrupted JSON', () => {
    const store = createMemoryBackend();
    const key = buildStorageKey('test-record');

    expect(key).toBe(`${STORAGE_PREFIX}test-record`);
    expect(readStorage(key, { count: 0 }, store)).toEqual({ count: 0 });

    expect(writeStorage(key, { count: 42 }, store)).toBe(true);
    expect(readStorage(key, { count: 0 }, store)).toEqual({ count: 42 });

    // Corrupted JSON falls back cleanly without throwing
    store.setItem(key, '{broken-json');
    expect(readStorage(key, { count: 7 }, store)).toEqual({ count: 7 });
  });

  it('handles QuotaExceededError and SecurityError gracefully without throwing', () => {
    const fullStore = createMemoryBackend({ throwOnSet: true });
    expect(writeStorage(buildStorageKey('x'), { a: 1 }, fullStore)).toBe(false);

    const lockedStore = createMemoryBackend({ throwOnGet: true });
    expect(readStorage(buildStorageKey('x'), 'fallback', lockedStore)).toBe(
      'fallback'
    );
  });

  it('clears storage keys for only the targeted caseId', () => {
    const store = createMemoryBackend();
    writeStorage(caseBoardKey('case-01-vanishing'), { cards: ['a'] }, store);
    writeStorage(caseHistoryKey('case-01-vanishing'), ['q1'], store);
    writeStorage(caseBoardKey('case-02-dead-drop'), { cards: ['b'] }, store);

    clearCaseStorageKeys('case-02-dead-drop', store);

    expect(readStorage(caseBoardKey('case-02-dead-drop'), null, store)).toBeNull();
    expect(readStorage(caseBoardKey('case-01-vanishing'), null, store)).toEqual({
      cards: ['a'],
    });
    expect(readStorage(caseHistoryKey('case-01-vanishing'), null, store)).toEqual([
      'q1',
    ]);
  });

  it('exports and imports going-dark:v1:* entries while rejecting invalid payloads', () => {
    const source = createMemoryBackend();
    source.setItem('unrelated-app-key', 'ignore-me');
    writeStorage(buildStorageKey('campaign'), { activeCaseId: 'case-02-dead-drop' }, source);
    writeStorage(caseHistoryKey('case-01-vanishing'), ['SELECT 1;'], source);

    const snapshot = exportWorkspaceState(source);
    const parsed = JSON.parse(snapshot) as {
      version: number;
      entries: Record<string, string>;
    };
    expect(parsed.version).toBe(STORAGE_VERSION);
    expect(Object.keys(parsed.entries)).not.toContain('unrelated-app-key');

    const target = createMemoryBackend();
    const res = importWorkspaceState(snapshot, target);
    expect(res.ok).toBe(true);
    expect(res.importedCount).toBe(2);
    expect(readStorage(buildStorageKey('campaign'), null, target)).toEqual({
      activeCaseId: 'case-02-dead-drop',
    });

    // Reject malformed JSON and wrong schema versions
    expect(importWorkspaceState('not-json', target).ok).toBe(false);
    expect(
      importWorkspaceState(JSON.stringify({ version: 99, entries: {} }), target).ok
    ).toBe(false);
  });
});
