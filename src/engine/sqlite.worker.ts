/// <reference lib="webworker" />

import initSqlJs from 'sql.js';
import type { Database, SqlJsStatic, Statement } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type { CellValue } from '../types/workspace';
import { translateSqliteError } from './errorTranslator';
import { introspectAllSchemas, mountCaseDatabases } from './multiDbLoader';
import { validateReadOnlyQuery } from './queryGuard';
import type {
  AttachedDatabaseSource,
  DatabaseSource,
  FriendlySqlError,
  SqliteQueryResult,
  TableSchema,
  WorkerRequest,
  WorkerResponse,
} from './types';

let sqlStaticPromise: Promise<SqlJsStatic> | null = null;
let activeDb: Database | null = null;

function getSqlStatic(): Promise<SqlJsStatic> {
  if (!sqlStaticPromise) {
    const initializer =
      typeof initSqlJs === 'function'
        ? initSqlJs
        : (initSqlJs as unknown as { default: typeof initSqlJs }).default;

    sqlStaticPromise = initializer({
      locateFile: () => wasmUrl,
    });
  }
  return sqlStaticPromise;
}

function normalizeCellValue(raw: unknown): CellValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' || typeof raw === 'string') return raw;
  if (raw instanceof Uint8Array) {
    return `[BLOB ${raw.byteLength} bytes]`;
  }
  return String(raw);
}

function makeUniqueColumnNames(rawColumns: string[]): string[] {
  const counts = new Map<string, number>();
  return rawColumns.map((col) => {
    const seen = counts.get(col) ?? 0;
    counts.set(col, seen + 1);
    return seen === 0 ? col : `${col}_${seen + 1}`;
  });
}

async function handleLoadDb(source: DatabaseSource): Promise<{ tableCount: number }> {
  const SQL = await getSqlStatic();

  if (activeDb) {
    try {
      activeDb.close();
    } catch {
      // Ignore close errors on previous db handle
    }
    activeDb = null;
  }

  const db: Database =
    source.kind === 'binary' ? new SQL.Database(source.data) : new SQL.Database();

  try {
    if (source.kind === 'sql') {
      db.exec(source.sql);
    }
    // Defense in depth: lock database connection to strictly read-only mode
    db.run('PRAGMA query_only = ON;');
  } catch (err) {
    try {
      db.close();
    } catch {
      // Ignore cleanup error on failed load
    }
    throw err;
  }
  activeDb = db;

  const countStmt = db.prepare(
    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';"
  );
  let tableCount = 0;
  try {
    if (countStmt.step()) {
      const val = countStmt.get()[0];
      tableCount = typeof val === 'number' ? val : 0;
    }
  } finally {
    countStmt.free();
  }

  return { tableCount };
}

async function handleLoadCase(
  baseSource: DatabaseSource,
  stageSqls: string[],
  attachedSources: AttachedDatabaseSource[] = []
): Promise<{ tables: TableSchema[] }> {
  const SQL = await getSqlStatic();

  if (activeDb) {
    try {
      activeDb.close();
    } catch {
      // Ignore close errors on previous db handle
    }
    activeDb = null;
  }

  activeDb = mountCaseDatabases(SQL, baseSource, stageSqls, attachedSources);
  return handleGetSchema();
}

function handleApplyStageSql(sql: string): { tables: TableSchema[] } {
  if (!activeDb) {
    const err: FriendlySqlError = {
      title: 'Database Not Loaded',
      message: 'Cannot apply a stage unlock before a case database is loaded.',
      hint: 'Reload the active case dossier and retry.',
      rawError: 'activeDb is null during APPLY_STAGE_SQL',
      code: 'ENGINE_ERROR',
    };
    throw err;
  }

  const trimmed = sql.trim();
  if (!trimmed) {
    return handleGetSchema();
  }

  activeDb.run('PRAGMA query_only = OFF;');
  try {
    activeDb.run('BEGIN TRANSACTION;');
    activeDb.exec(trimmed);
    activeDb.run('COMMIT;');
  } catch (err) {
    try {
      activeDb.run('ROLLBACK;');
    } catch {
      // Ignore rollback failure if transaction was already aborted
    }
    throw err;
  } finally {
    // Always restore strict read-only safety even if stage SQL fails
    activeDb.run('PRAGMA query_only = ON;');
  }

  return handleGetSchema();
}

function handleExecuteQuery(sql: string, maxRows: number): SqliteQueryResult {
  if (!activeDb) {
    const err: FriendlySqlError = {
      title: 'Database Not Loaded',
      message: 'No case database is currently loaded in the SQLite engine.',
      hint: 'Reload the case archive before running a query.',
      rawError: 'activeDb is null',
      code: 'ENGINE_ERROR',
    };
    throw err;
  }

  const guard = validateReadOnlyQuery(sql);
  if (!guard.allowed && guard.error) {
    throw guard.error;
  }

  const start = performance.now();
  const safeCap = Math.max(1, Math.floor(maxRows));

  let stmt: Statement | null = null;
  try {
    stmt = activeDb.prepare(guard.normalizedSql);
    const rawColumnNames = stmt.getColumnNames();
    const columns = makeUniqueColumnNames(rawColumnNames);
    const rows: Record<string, CellValue>[] = [];
    let truncated = false;

    // Safe stepping: iterate up to safeCap + 1 to detect truncation without rewriting SQL
    while (stmt.step()) {
      if (rows.length >= safeCap) {
        truncated = true;
        break;
      }

      const values = stmt.get();
      const rowObj: Record<string, CellValue> = {};
      for (let i = 0; i < columns.length; i += 1) {
        rowObj[columns[i]] = normalizeCellValue(values[i]);
      }
      rows.push(rowObj);
    }

    const executionTimeMs = Math.max(1, Math.round(performance.now() - start));

    return {
      columns,
      rows,
      rowCount: rows.length,
      truncated,
      rowCap: safeCap,
      executionTimeMs,
    };
  } catch (err) {
    if (err && typeof err === 'object' && 'rawError' in err && 'title' in err) {
      throw err;
    }
    const rawMessage = err instanceof Error ? err.message : String(err);
    throw translateSqliteError(rawMessage, sql);
  } finally {
    if (stmt) {
      stmt.free();
    }
  }
}

function handleGetSchema(): { tables: TableSchema[] } {
  if (!activeDb) {
    return { tables: [] };
  }

  return { tables: introspectAllSchemas(activeDb) };
}

async function handleValidateSql(sql: string): Promise<{
  valid: boolean;
  tableCount: number;
  totalRows: number;
  fkViolations: string[];
  error?: string;
}> {
  const trimmed = sql.trim();
  if (!trimmed) {
    return {
      valid: false,
      tableCount: 0,
      totalRows: 0,
      fkViolations: [],
      error: 'No SQL statements were generated. Add at least one table first.',
    };
  }

  const SQL = await getSqlStatic();
  const tempDb = new SQL.Database();
  try {
    tempDb.exec(trimmed);

    const tables = introspectAllSchemas(tempDb);
    const totalRows = tables.reduce((sum, t) => sum + t.rowCount, 0);

    const fkViolations: string[] = [];
    const fkRes = tempDb.exec('PRAGMA foreign_key_check;');
    if (fkRes && fkRes.length > 0 && fkRes[0].values.length > 0) {
      for (const row of fkRes[0].values.slice(0, 10)) {
        const tbl = String(row[0] ?? 'table');
        const rowId = String(row[1] ?? '?');
        const parent = String(row[2] ?? 'parent');
        fkViolations.push(
          `Row #${rowId} in "${tbl}" references a missing record in "${parent}".`
        );
      }
    }

    if (tables.length === 0) {
      return {
        valid: false,
        tableCount: 0,
        totalRows: 0,
        fkViolations,
        error: 'SQL executed, but no tables were created.',
      };
    }

    return {
      valid: fkViolations.length === 0,
      tableCount: tables.length,
      totalRows,
      fkViolations,
      ...(fkViolations.length > 0
        ? { error: fkViolations[0] }
        : {}),
    };
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    return {
      valid: false,
      tableCount: 0,
      totalRows: 0,
      fkViolations: [],
      error: rawMessage,
    };
  } finally {
    try {
      tempDb.close();
    } catch {
      // Ignore temp DB cleanup errors
    }
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;

  try {
    if (req.type === 'LOAD_DB') {
      const payload = await handleLoadDb(req.source);
      const response: WorkerResponse = {
        id: req.id,
        ok: true,
        type: 'LOAD_DB',
        payload,
      };
      self.postMessage(response);
      return;
    }

    if (req.type === 'LOAD_CASE') {
      const payload = await handleLoadCase(
        req.baseSource,
        req.stageSqls,
        req.attachedSources ?? []
      );
      const response: WorkerResponse = {
        id: req.id,
        ok: true,
        type: 'LOAD_CASE',
        payload,
      };
      self.postMessage(response);
      return;
    }

    if (req.type === 'APPLY_STAGE_SQL') {
      const payload = handleApplyStageSql(req.sql);
      const response: WorkerResponse = {
        id: req.id,
        ok: true,
        type: 'APPLY_STAGE_SQL',
        payload,
      };
      self.postMessage(response);
      return;
    }

    if (req.type === 'EXECUTE_QUERY') {
      const payload = handleExecuteQuery(req.sql, req.maxRows);
      const response: WorkerResponse = {
        id: req.id,
        ok: true,
        type: 'EXECUTE_QUERY',
        payload,
      };
      self.postMessage(response);
      return;
    }

    if (req.type === 'GET_SCHEMA') {
      const payload = handleGetSchema();
      const response: WorkerResponse = {
        id: req.id,
        ok: true,
        type: 'GET_SCHEMA',
        payload,
      };
      self.postMessage(response);
      return;
    }

    if (req.type === 'VALIDATE_SQL') {
      const payload = await handleValidateSql(req.sql);
      const response: WorkerResponse = {
        id: req.id,
        ok: true,
        type: 'VALIDATE_SQL',
        payload,
      };
      self.postMessage(response);
    }
  } catch (err) {
    const friendlyError: FriendlySqlError =
      err && typeof err === 'object' && 'title' in err && 'rawError' in err
        ? (err as FriendlySqlError)
        : translateSqliteError(err instanceof Error ? err.message : String(err));

    const response: WorkerResponse = {
      id: req.id,
      ok: false,
      type: req.type,
      error: friendlyError,
    };
    self.postMessage(response);
  }
};
