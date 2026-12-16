import { validateReadOnlyQuery } from './queryGuard';
import type {
  AttachedDatabaseSource,
  DatabaseSource,
  ExecuteQueryOptions,
  FriendlySqlError,
  SqliteQueryResult,
  TableSchema,
  WorkerRequest,
  WorkerResponse,
} from './types';

export interface AttachedCaseLoadInput {
  schemaName: string;
  baseSource: string | Uint8Array;
  stageSqls?: string[];
}

export const DEFAULT_MAX_ROWS = 500;
export const DEFAULT_TIMEOUT_MS = 3000;

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (error: FriendlySqlError) => void;
  timer?: ReturnType<typeof setTimeout>;
}

function formatTimeoutSeconds(ms: number): string {
  const sec = ms / 1000;
  return Number.isInteger(sec) ? `${sec}s` : `${sec.toFixed(1)}s`;
}

export class SqliteClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();
  private lastCaseState: {
    baseSource: DatabaseSource;
    stageSqls: string[];
    attachedSources: AttachedDatabaseSource[];
  } | null = null;
  private recoveryPromise: Promise<void> | null = null;
  private disposed = false;

  constructor() {
    this.spawnWorker();
  }

  private spawnWorker(): void {
    const worker = new Worker(new URL('./sqlite.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const entry = this.pending.get(response.id);
      if (!entry) return;

      if (entry.timer) {
        clearTimeout(entry.timer);
      }
      this.pending.delete(response.id);

      if (response.ok) {
        entry.resolve(response.payload);
      } else {
        entry.reject(response.error);
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      const error: FriendlySqlError = {
        title: 'SQLite Worker Error',
        message: 'The client-side database worker encountered an unexpected failure.',
        hint: 'Re-run your query; the worker will recover automatically.',
        rawError: event.message || 'Worker crashed unexpectedly',
        code: 'ENGINE_ERROR',
      };
      this.rejectAllPending(error);
      this.terminateAndRecover();
    };

    this.worker = worker;
  }

  private rejectAllPending(error: FriendlySqlError, skipId?: number): void {
    for (const [id, entry] of this.pending.entries()) {
      if (id === skipId) continue;
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(error);
      this.pending.delete(id);
    }
  }

  private terminateAndRecover(): void {
    if (this.disposed) return;

    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }

    this.spawnWorker();

    if (this.lastCaseState) {
      const { baseSource, stageSqls, attachedSources } = this.lastCaseState;
      const recovery = this.postToWorker<{ tables: TableSchema[] }>(
        {
          id: this.nextId++,
          type: 'LOAD_CASE',
          baseSource,
          stageSqls: [...stageSqls],
          attachedSources: attachedSources.map((src) => ({
            schemaName: src.schemaName,
            baseSource: src.baseSource,
            stageSqls: [...src.stageSqls],
          })),
        },
        15000
      )
        .then(() => undefined)
        .catch(() => {
          // Swallow background recovery errors here; subsequent user actions will retry cleanly
        })
        .finally(() => {
          if (this.recoveryPromise === recovery) {
            this.recoveryPromise = null;
          }
        });
      this.recoveryPromise = recovery;
    }
  }

  private async ensureRecovered(): Promise<void> {
    if (this.recoveryPromise) {
      await this.recoveryPromise;
    }
    if (!this.worker && !this.disposed) {
      this.spawnWorker();
    }
  }

  private postToWorker<T>(request: WorkerRequest, timeoutMs?: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (!this.worker) {
        reject({
          title: 'Engine Unavailable',
          message: 'The SQLite worker has been shut down.',
          rawError: 'Worker instance is null',
          code: 'ENGINE_ERROR',
        } satisfies FriendlySqlError);
        return;
      }

      const entry: PendingCall = {
        resolve: resolve as (value: unknown) => void,
        reject,
      };

      if (timeoutMs && timeoutMs > 0) {
        entry.timer = setTimeout(() => {
          if (!this.pending.has(request.id)) return;
          this.pending.delete(request.id);

          const timeoutError: FriendlySqlError = {
            title: 'Query Timed Out',
            message: `Query timed out after ${formatTimeoutSeconds(timeoutMs)}. Check for unintended cross-joins or infinite loops, or narrow your WHERE clause.`,
            hint: 'Ensure recursive CTEs have a terminating WHERE condition and JOINs specify ON clauses.',
            rawError: `Execution exceeded ${timeoutMs}ms watchdog limit; worker terminated and respawned.`,
            code: 'TIMEOUT',
          };

          // Cancel any other queued requests on the doomed worker
          this.rejectAllPending(timeoutError, request.id);
          // Immediately terminate runaway WASM thread and auto-respawn + reload DB
          this.terminateAndRecover();

          reject(timeoutError);
        }, timeoutMs);
      }

      this.pending.set(request.id, entry);
      this.worker.postMessage(request);
    });
  }

  private toDatabaseSource(source: string | Uint8Array): DatabaseSource {
    return typeof source === 'string'
      ? { kind: 'sql', sql: source }
      : { kind: 'binary', data: new Uint8Array(source) };
  }

  async loadDatabase(source: string | Uint8Array): Promise<{ tableCount: number }> {
    if (this.disposed) {
      throw {
        title: 'Engine Disposed',
        message: 'Cannot load a database into a disposed SQLite client.',
        rawError: 'Client already disposed',
        code: 'ENGINE_ERROR',
      } satisfies FriendlySqlError;
    }

    const dbSource = this.toDatabaseSource(source);
    this.lastCaseState = {
      baseSource: dbSource,
      stageSqls: [],
      attachedSources: [],
    };

    await this.ensureRecovered();

    return this.postToWorker<{ tableCount: number }>(
      {
        id: this.nextId++,
        type: 'LOAD_DB',
        source: dbSource,
      },
      15000
    );
  }

  async loadCase(
    baseSource: string | Uint8Array,
    stageSqls: string[] = [],
    attachedInputs: AttachedCaseLoadInput[] = []
  ): Promise<TableSchema[]> {
    if (this.disposed) {
      throw {
        title: 'Engine Disposed',
        message: 'Cannot load a case database into a disposed SQLite client.',
        rawError: 'Client already disposed',
        code: 'ENGINE_ERROR',
      } satisfies FriendlySqlError;
    }

    const dbSource = this.toDatabaseSource(baseSource);
    const normalizedStages = stageSqls.filter((sql) => sql.trim().length > 0);
    const normalizedAttached: AttachedDatabaseSource[] = attachedInputs.map((item) => ({
      schemaName: item.schemaName,
      baseSource: this.toDatabaseSource(item.baseSource),
      stageSqls: (item.stageSqls ?? []).filter((sql) => sql.trim().length > 0),
    }));

    this.lastCaseState = {
      baseSource: dbSource,
      stageSqls: [...normalizedStages],
      attachedSources: normalizedAttached,
    };

    await this.ensureRecovered();

    const response = await this.postToWorker<{ tables: TableSchema[] }>(
      {
        id: this.nextId++,
        type: 'LOAD_CASE',
        baseSource: dbSource,
        stageSqls: normalizedStages,
        attachedSources: normalizedAttached,
      },
      15000
    );
    return response.tables;
  }

  async applyStageSql(sql: string): Promise<TableSchema[]> {
    if (this.disposed) {
      throw {
        title: 'Engine Disposed',
        message: 'Cannot unlock a stage on a disposed SQLite client.',
        rawError: 'Client already disposed',
        code: 'ENGINE_ERROR',
      } satisfies FriendlySqlError;
    }

    await this.ensureRecovered();

    const response = await this.postToWorker<{ tables: TableSchema[] }>(
      {
        id: this.nextId++,
        type: 'APPLY_STAGE_SQL',
        sql,
      },
      15000
    );

    if (this.lastCaseState && sql.trim().length > 0) {
      if (!this.lastCaseState.stageSqls.includes(sql)) {
        this.lastCaseState = {
          ...this.lastCaseState,
          stageSqls: [...this.lastCaseState.stageSqls, sql],
        };
      }
    }

    return response.tables;
  }

  async executeQuery(
    sql: string,
    options: ExecuteQueryOptions = {}
  ): Promise<SqliteQueryResult> {
    const guard = validateReadOnlyQuery(sql);
    if (!guard.allowed && guard.error) {
      throw guard.error;
    }

    await this.ensureRecovered();

    const maxRows = options.maxRows ?? DEFAULT_MAX_ROWS;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    return this.postToWorker<SqliteQueryResult>(
      {
        id: this.nextId++,
        type: 'EXECUTE_QUERY',
        sql: guard.normalizedSql,
        maxRows,
      },
      timeoutMs
    );
  }

  async getSchema(): Promise<TableSchema[]> {
    await this.ensureRecovered();

    const response = await this.postToWorker<{ tables: TableSchema[] }>(
      {
        id: this.nextId++,
        type: 'GET_SCHEMA',
      },
      10000
    );
    return response.tables;
  }

  async validateSql(sql: string): Promise<{
    valid: boolean;
    tableCount: number;
    totalRows: number;
    fkViolations: string[];
    error?: string;
  }> {
    await this.ensureRecovered();

    return this.postToWorker(
      {
        id: this.nextId++,
        type: 'VALIDATE_SQL',
        sql,
      },
      10000
    );
  }

  dispose(): void {
    this.disposed = true;
    const shutdownError: FriendlySqlError = {
      title: 'Session Closed',
      message: 'The SQLite workspace session was closed.',
      rawError: 'SqliteClient disposed',
      code: 'ENGINE_ERROR',
    };
    this.rejectAllPending(shutdownError);
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    this.recoveryPromise = null;
    this.lastCaseState = null;
  }
}
