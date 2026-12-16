import type { CellValue } from '../types/workspace';

export interface ForeignKeyReference {
  targetTable: string;
  targetColumn: string;
}

export interface ColumnSchema {
  name: string;
  type: string;
  isPrimaryKey: boolean;
  isNotNull: boolean;
  foreignKey?: ForeignKeyReference;
}

export interface TableSchema {
  name: string;
  /** SQLite schema/database namespace ("main" by default, or attached alias like "case01") */
  schemaName?: string;
  rowCount: number;
  columns: ColumnSchema[];
  description?: string;
}

export type DatabaseSource =
  | { kind: 'sql'; sql: string }
  | { kind: 'binary'; data: Uint8Array };

export interface AttachedDatabaseSource {
  schemaName: string;
  baseSource: DatabaseSource;
  stageSqls: string[];
}

export interface FriendlySqlError {
  title: string;
  message: string;
  hint?: string;
  rawError: string;
  code?: 'READ_ONLY' | 'MULTI_STATEMENT' | 'EMPTY_QUERY' | 'TIMEOUT' | 'SQLITE_ERROR' | 'ENGINE_ERROR';
}

export interface SqliteQueryResult {
  columns: string[];
  rows: Record<string, CellValue>[];
  rowCount: number;
  truncated: boolean;
  rowCap: number;
  executionTimeMs: number;
}

export interface ExecuteQueryOptions {
  maxRows?: number;
  timeoutMs?: number;
}

// Worker RPC Protocol
export type WorkerRequest =
  | {
      id: number;
      type: 'LOAD_DB';
      source: DatabaseSource;
    }
  | {
      id: number;
      type: 'LOAD_CASE';
      baseSource: DatabaseSource;
      stageSqls: string[];
      attachedSources?: AttachedDatabaseSource[];
    }
  | {
      id: number;
      type: 'APPLY_STAGE_SQL';
      sql: string;
    }
  | {
      id: number;
      type: 'EXECUTE_QUERY';
      sql: string;
      maxRows: number;
    }
  | {
      id: number;
      type: 'GET_SCHEMA';
    }
  | {
      id: number;
      type: 'VALIDATE_SQL';
      sql: string;
    };

export interface SqlValidationPayload {
  valid: boolean;
  tableCount: number;
  totalRows: number;
  fkViolations: string[];
  error?: string;
}

export type WorkerResponse =
  | {
      id: number;
      ok: true;
      type: 'LOAD_DB';
      payload: {
        tableCount: number;
      };
    }
  | {
      id: number;
      ok: true;
      type: 'LOAD_CASE';
      payload: {
        tables: TableSchema[];
      };
    }
  | {
      id: number;
      ok: true;
      type: 'APPLY_STAGE_SQL';
      payload: {
        tables: TableSchema[];
      };
    }
  | {
      id: number;
      ok: true;
      type: 'EXECUTE_QUERY';
      payload: SqliteQueryResult;
    }
  | {
      id: number;
      ok: true;
      type: 'GET_SCHEMA';
      payload: {
        tables: TableSchema[];
      };
    }
  | {
      id: number;
      ok: true;
      type: 'VALIDATE_SQL';
      payload: SqlValidationPayload;
    }
  | {
      id: number;
      ok: false;
      type: WorkerRequest['type'];
      error: FriendlySqlError;
    };
