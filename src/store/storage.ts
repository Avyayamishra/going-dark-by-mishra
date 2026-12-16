export const STORAGE_VERSION = 1;
export const STORAGE_PREFIX = `going-dark:v${STORAGE_VERSION}:`;

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

export interface WorkspaceExportEnvelope {
  version: number;
  exportedAt: string;
  entries: Record<string, string>;
}

export interface ImportWorkspaceResult {
  ok: boolean;
  importedCount: number;
  error?: string;
}

function resolveBackend(backend?: StorageBackend): StorageBackend | null {
  if (backend) return backend;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function buildStorageKey(segment: string): string {
  return `${STORAGE_PREFIX}${segment}`;
}

export function caseBoardKey(caseId: string): string {
  return buildStorageKey(`board:${caseId}`);
}

export function caseHistoryKey(caseId: string): string {
  return buildStorageKey(`history:${caseId}`);
}

export function caseBookmarksKey(caseId: string): string {
  return buildStorageKey(`bookmarks:${caseId}`);
}

export function caseProgressKey(caseId: string): string {
  return buildStorageKey(`progress:${caseId}`);
}

export function campaignStorageKey(): string {
  return buildStorageKey('campaign');
}

export function dailyStorageKey(): string {
  return buildStorageKey('daily');
}

export function hintsStorageKey(): string {
  return buildStorageKey('hints');
}

export function workspaceLayoutKey(): string {
  return buildStorageKey('layout');
}

/**
 * Safely reads a raw string from localStorage, falling back to optional legacy
 * keys if the versioned key is not yet populated.
 */
export function readStorageRaw(
  key: string,
  backend?: StorageBackend,
  legacyKeys: readonly string[] = []
): string | null {
  const store = resolveBackend(backend);
  if (!store) return null;

  try {
    const direct = store.getItem(key);
    if (direct !== null) return direct;

    for (const legacyKey of legacyKeys) {
      const legacyVal = store.getItem(legacyKey);
      if (legacyVal !== null) return legacyVal;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Safely reads and JSON-parses a value from storage, returning `fallback` on
 * missing keys, corrupted JSON, or storage SecurityErrors.
 */
export function readStorage<T>(
  key: string,
  fallback: T,
  backend?: StorageBackend,
  legacyKeys: readonly string[] = []
): T {
  const raw = readStorageRaw(key, backend, legacyKeys);
  if (raw === null) return fallback;

  try {
    const parsed = JSON.parse(raw) as T;
    return parsed === undefined || parsed === null ? fallback : parsed;
  } catch {
    return fallback;
  }
}

/**
 * Safely serializes and writes a value to storage. Handles QuotaExceededError
 * and SecurityError without throwing.
 */
export function writeStorage<T>(
  key: string,
  value: T,
  backend?: StorageBackend
): boolean {
  const store = resolveBackend(backend);
  if (!store) return false;

  try {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    store.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key: string, backend?: StorageBackend): void {
  const store = resolveBackend(backend);
  if (!store) return;

  try {
    store.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Removes all persisted per-case records (Evidence Board, Query History,
 * Bookmarks, Accusation Progress, plus legacy keys) for a single caseId
 * without affecting any other case or campaign progression.
 */
export function clearCaseStorageKeys(
  caseId: string,
  backend?: StorageBackend
): void {
  const keysToRemove = [
    caseBoardKey(caseId),
    caseHistoryKey(caseId),
    caseBookmarksKey(caseId),
    caseProgressKey(caseId),
    // Legacy keys from earlier tasks
    `going-dark.evidence-board.${caseId}.v2`,
    `going-dark.pinned-evidence.${caseId}.v1`,
    `going-dark.query-history.${caseId}.v1`,
    `going-dark.query-bookmarks.${caseId}.v1`,
    `going-dark.case-progress.${caseId}.v1`,
  ];

  for (const key of keysToRemove) {
    removeStorage(key, backend);
  }
}

/**
 * Exports all versioned `going-dark:v1:*` entries as a portable JSON snapshot.
 */
export function exportWorkspaceState(backend?: StorageBackend): string {
  const store = resolveBackend(backend);
  const entries: Record<string, string> = {};

  if (store) {
    try {
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key && key.startsWith(STORAGE_PREFIX)) {
          const val = store.getItem(key);
          if (val !== null) {
            entries[key] = val;
          }
        }
      }
    } catch {
      // Return partial/empty export on restricted storage access
    }
  }

  const envelope: WorkspaceExportEnvelope = {
    version: STORAGE_VERSION,
    exportedAt: new Date().toISOString(),
    entries,
  };

  return JSON.stringify(envelope, null, 2);
}

/**
 * Validates and imports a workspace JSON snapshot exported by
 * `exportWorkspaceState`. Only writes keys matching `going-dark:v1:*`.
 */
export function importWorkspaceState(
  json: string,
  backend?: StorageBackend
): ImportWorkspaceResult {
  const store = resolveBackend(backend);
  if (!store) {
    return {
      ok: false,
      importedCount: 0,
      error: 'Browser storage is unavailable.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return {
      ok: false,
      importedCount: 0,
      error: 'Invalid JSON backup payload.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      importedCount: 0,
      error: 'Backup payload must be a JSON object.',
    };
  }

  const envelope = parsed as Partial<WorkspaceExportEnvelope>;
  if (envelope.version !== STORAGE_VERSION) {
    return {
      ok: false,
      importedCount: 0,
      error: `Unsupported backup version (expected v${STORAGE_VERSION}).`,
    };
  }

  if (
    !envelope.entries ||
    typeof envelope.entries !== 'object' ||
    Array.isArray(envelope.entries)
  ) {
    return {
      ok: false,
      importedCount: 0,
      error: 'Backup payload is missing an entries map.',
    };
  }

  let importedCount = 0;
  for (const [key, value] of Object.entries(envelope.entries)) {
    if (!key.startsWith(STORAGE_PREFIX) || typeof value !== 'string') {
      continue;
    }
    try {
      store.setItem(key, value);
      importedCount += 1;
    } catch {
      return {
        ok: false,
        importedCount,
        error: 'Storage quota exceeded while importing workspace state.',
      };
    }
  }

  return { ok: true, importedCount };
}
