import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SqliteClient,
  type AttachedCaseLoadInput,
} from '../engine/sqliteClient';
import type {
  ExecuteQueryOptions,
  FriendlySqlError,
  SqliteQueryResult,
  SqlValidationPayload,
  TableSchema,
} from '../engine/types';

export interface UseSqliteEngineOptions {
  initialSeed?: string | Uint8Array;
  initialQuery?: string;
}

export interface QueryExecutionOutcome {
  result: SqliteQueryResult | null;
  error: FriendlySqlError | null;
}

export interface UseSqliteEngineReturn {
  isReady: boolean;
  isRunning: boolean;
  schema: TableSchema[];
  result: SqliteQueryResult | null;
  error: FriendlySqlError | null;
  runQuery: (sql: string, options?: ExecuteQueryOptions) => Promise<SqliteQueryResult | null>;
  runQueryDetailed: (
    sql: string,
    options?: ExecuteQueryOptions
  ) => Promise<QueryExecutionOutcome>;
  runSnapshotQuery: (
    sql: string,
    options?: ExecuteQueryOptions
  ) => Promise<QueryExecutionOutcome>;
  loadDatabase: (source: string | Uint8Array) => Promise<boolean>;
  loadCase: (
    baseSource: string | Uint8Array,
    stageSqls?: string[],
    initialQuery?: string,
    attachedSources?: AttachedCaseLoadInput[]
  ) => Promise<{ tables: TableSchema[]; initialResult: SqliteQueryResult | null } | null>;
  applyStageSql: (sql: string) => Promise<TableSchema[] | null>;
  validateSql: (sql: string) => Promise<SqlValidationPayload>;
  clearResultState: () => void;
  refreshSchema: () => Promise<TableSchema[]>;
}

function normalizeError(err: unknown): FriendlySqlError {
  if (err && typeof err === 'object' && 'title' in err && 'message' in err && 'rawError' in err) {
    return err as FriendlySqlError;
  }
  const raw = err instanceof Error ? err.message : String(err);
  return {
    title: 'Database Error',
    message: raw,
    rawError: raw,
    code: 'ENGINE_ERROR',
  };
}

export function useSqliteEngine(
  options: UseSqliteEngineOptions = {}
): UseSqliteEngineReturn {
  const { initialSeed, initialQuery } = options;

  const clientRef = useRef<SqliteClient | null>(null);
  const mountedRef = useRef(true);
  const querySeqRef = useRef(0);
  const loadSeqRef = useRef(0);

  const [isReady, setIsReady] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [schema, setSchema] = useState<TableSchema[]>([]);
  const [result, setResult] = useState<SqliteQueryResult | null>(null);
  const [error, setError] = useState<FriendlySqlError | null>(null);

  const clearResultState = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  const refreshSchema = useCallback(async (): Promise<TableSchema[]> => {
    const client = clientRef.current;
    if (!client) return [];
    const introspected = await client.getSchema();
    if (mountedRef.current) {
      setSchema(introspected);
    }
    return introspected;
  }, []);

  const loadDatabase = useCallback(async (source: string | Uint8Array): Promise<boolean> => {
    const client = clientRef.current;
    if (!client) return false;

    const loadSeq = ++loadSeqRef.current;
    setIsReady(false);
    setError(null);

    try {
      await client.loadDatabase(source);
      const introspected = await client.getSchema();
      if (!mountedRef.current || loadSeq !== loadSeqRef.current) return false;
      setSchema(introspected);
      setIsReady(true);
      return true;
    } catch (err) {
      if (!mountedRef.current || loadSeq !== loadSeqRef.current) return false;
      setError(normalizeError(err));
      setIsReady(false);
      return false;
    }
  }, []);

  const loadCase = useCallback(
    async (
      baseSource: string | Uint8Array,
      stageSqls: string[] = [],
      bootQuery?: string,
      attachedSources: AttachedCaseLoadInput[] = []
    ): Promise<{ tables: TableSchema[]; initialResult: SqliteQueryResult | null } | null> => {
      const client = clientRef.current;
      if (!client) return null;

      const loadSeq = ++loadSeqRef.current;
      const querySeq = ++querySeqRef.current;
      setIsReady(false);
      setIsRunning(true);
      setError(null);
      setResult(null);

      try {
        const tables = await client.loadCase(baseSource, stageSqls, attachedSources);
        if (!mountedRef.current || loadSeq !== loadSeqRef.current) return null;
        setSchema(tables);
        setIsReady(true);

        let initialResult: SqliteQueryResult | null = null;
        if (bootQuery && bootQuery.trim().length > 0) {
          initialResult = await client.executeQuery(bootQuery);
          if (
            !mountedRef.current ||
            loadSeq !== loadSeqRef.current ||
            querySeq !== querySeqRef.current
          ) {
            return null;
          }
          setResult(initialResult);
        }

        setError(null);
        setIsRunning(false);
        return { tables, initialResult };
      } catch (err) {
        if (!mountedRef.current || loadSeq !== loadSeqRef.current) return null;
        setError(normalizeError(err));
        setIsRunning(false);
        return null;
      }
    },
    []
  );

  const applyStageSql = useCallback(async (sql: string): Promise<TableSchema[] | null> => {
    const client = clientRef.current;
    if (!client) return null;

    try {
      const updatedTables = await client.applyStageSql(sql);
      if (!mountedRef.current) return null;
      setSchema(updatedTables);
      return updatedTables;
    } catch (err) {
      if (!mountedRef.current) return null;
      setError(normalizeError(err));
      return null;
    }
  }, []);

  const runQueryDetailed = useCallback(
    async (
      sql: string,
      queryOptions?: ExecuteQueryOptions
    ): Promise<QueryExecutionOutcome> => {
      const client = clientRef.current;
      if (!client) {
        return { result: null, error: null };
      }

      const seq = ++querySeqRef.current;
      setIsRunning(true);
      setError(null);

      try {
        const res = await client.executeQuery(sql, queryOptions);
        if (!mountedRef.current || seq !== querySeqRef.current) {
          return { result: null, error: null };
        }
        setResult(res);
        setError(null);
        setIsRunning(false);
        return { result: res, error: null };
      } catch (err) {
        if (!mountedRef.current || seq !== querySeqRef.current) {
          return { result: null, error: null };
        }
        const normalized = normalizeError(err);
        setError(normalized);
        setIsRunning(false);
        return { result: null, error: normalized };
      }
    },
    []
  );

  const runQuery = useCallback(
    async (
      sql: string,
      queryOptions?: ExecuteQueryOptions
    ): Promise<SqliteQueryResult | null> => {
      const outcome = await runQueryDetailed(sql, queryOptions);
      return outcome.result;
    },
    [runQueryDetailed]
  );

  const runSnapshotQuery = useCallback(
    async (
      sql: string,
      queryOptions?: ExecuteQueryOptions
    ): Promise<QueryExecutionOutcome> => {
      const client = clientRef.current;
      if (!client) {
        return { result: null, error: null };
      }
      try {
        const res = await client.executeQuery(sql, queryOptions);
        return { result: res, error: null };
      } catch (err) {
        return { result: null, error: normalizeError(err) };
      }
    },
    []
  );

  const validateSql = useCallback(async (sql: string): Promise<SqlValidationPayload> => {
    const client = clientRef.current;
    if (!client) {
      return {
        valid: false,
        tableCount: 0,
        totalRows: 0,
        fkViolations: [],
        error: 'SQLite engine is still initializing.',
      };
    }
    try {
      return await client.validateSql(sql);
    } catch (err) {
      const normalized = normalizeError(err);
      return {
        valid: false,
        tableCount: 0,
        totalRows: 0,
        fkViolations: [],
        error: normalized.message,
      };
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const client = new SqliteClient();
    clientRef.current = client;

    if (initialSeed) {
      void (async () => {
        setIsRunning(true);
        try {
          await client.loadDatabase(initialSeed);
          const introspected = await client.getSchema();
          if (!mountedRef.current) return;
          setSchema(introspected);
          setIsReady(true);

          if (initialQuery) {
            const initialResult = await client.executeQuery(initialQuery);
            if (!mountedRef.current) return;
            setResult(initialResult);
          }
          setError(null);
        } catch (err) {
          if (!mountedRef.current) return;
          setError(normalizeError(err));
        } finally {
          if (mountedRef.current) {
            setIsRunning(false);
          }
        }
      })();
    }

    return () => {
      mountedRef.current = false;
      client.dispose();
      clientRef.current = null;
    };
  }, [initialSeed, initialQuery]);

  return {
    isReady,
    isRunning,
    schema,
    result,
    error,
    runQuery,
    runQueryDetailed,
    runSnapshotQuery,
    loadDatabase,
    loadCase,
    applyStageSql,
    validateSql,
    clearResultState,
    refreshSchema,
  };
}
