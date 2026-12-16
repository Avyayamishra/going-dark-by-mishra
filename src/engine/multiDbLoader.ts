import type { Database, SqlJsStatic } from 'sql.js';
import type {
  AttachedDatabaseSource,
  ColumnSchema,
  DatabaseSource,
  ForeignKeyReference,
  TableSchema,
} from './types';

const VALID_SCHEMA_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function escapeSqlIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

export function assertValidSchemaName(schemaName: string): void {
  const normalized = schemaName.trim();
  if (
    !VALID_SCHEMA_NAME_RE.test(normalized) ||
    normalized.toLowerCase() === 'main' ||
    normalized.toLowerCase() === 'temp'
  ) {
    throw new Error(`Invalid attached SQLite schema name: "${schemaName}"`);
  }
}

/**
 * Splits a SQL script into top-level statements separated by semicolons while
 * preserving single-quoted string literals, quoted identifiers, and comments.
 */
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let start = 0;
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const next = i + 1 < len ? sql[i + 1] : '';

    if (ch === "'" || ch === '"' || ch === '`' || ch === '[') {
      const closeChar = ch === '[' ? ']' : ch;
      i += 1;
      while (i < len) {
        if (sql[i] === closeChar) {
          if (
            (closeChar === "'" || closeChar === '"') &&
            i + 1 < len &&
            sql[i + 1] === closeChar
          ) {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sql[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len) {
        if (sql[i] === '*' && i + 1 < len && sql[i + 1] === '/') {
          i += 2;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (ch === ';') {
      const stmt = sql.slice(start, i).trim();
      if (stmt.length > 0) {
        statements.push(stmt);
      }
      start = i + 1;
    }

    i += 1;
  }

  const tail = sql.slice(start).trim();
  if (tail.length > 0) {
    statements.push(tail);
  }

  return statements;
}

/**
 * Strips leading SQL comments/whitespace from a single statement so DDL/DML
 * prefixes can be matched accurately without touching string literal payloads.
 */
function stripLeadingComments(statement: string): string {
  let i = 0;
  const len = statement.length;

  while (i < len) {
    while (i < len && /\s/.test(statement[i])) i += 1;

    if (statement[i] === '-' && statement[i + 1] === '-') {
      i += 2;
      while (i < len && statement[i] !== '\n') i += 1;
      continue;
    }

    if (statement[i] === '/' && statement[i + 1] === '*') {
      i += 2;
      while (i < len) {
        if (statement[i] === '*' && statement[i + 1] === '/') {
          i += 2;
          break;
        }
        i += 1;
      }
      continue;
    }

    break;
  }

  return statement.slice(i);
}

/**
 * Rewrites unqualified DDL/DML statements (`CREATE TABLE`, `INSERT INTO`,
 * `CREATE INDEX`) so they execute inside an attached SQLite schema namespace
 * (e.g. `case01`) without colliding with `main`.
 */
export function scopeSqlToSchema(sql: string, schemaName: string): string {
  assertValidSchemaName(schemaName);
  const schemaIdent = escapeSqlIdentifier(schemaName);
  const statements = splitSqlStatements(sql);
  const scoped: string[] = [];

  for (const rawStmt of statements) {
    const clean = stripLeadingComments(rawStmt);
    if (!clean) continue;

    // Skip PRAGMA statements inside attached seeds (connection-level pragmas are managed centrally)
    if (/^PRAGMA\b/i.test(clean)) {
      continue;
    }

    // CREATE TABLE [IF NOT EXISTS] <tableName>
    const createTableMatch = clean.match(
      /^(CREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?)(["`\[]?[A-Za-z_][A-Za-z0-9_]*["`\]]?)(\s*\.)?/i
    );
    if (createTableMatch) {
      if (createTableMatch[3]) {
        // Already schema-qualified
        scoped.push(`${clean};`);
      } else {
        const prefix = createTableMatch[1];
        const tableIdent = createTableMatch[2];
        const rest = clean.slice(prefix.length + tableIdent.length);
        scoped.push(`${prefix}${schemaIdent}.${tableIdent}${rest};`);
      }
      continue;
    }

    // INSERT [OR ...] INTO <tableName>
    const insertMatch = clean.match(
      /^(INSERT\s+(?:OR\s+(?:ABORT|FAIL|IGNORE|REPLACE|ROLLBACK)\s+)?INTO\s+)(["`\[]?[A-Za-z_][A-Za-z0-9_]*["`\]]?)(\s*\.)?/i
    );
    if (insertMatch) {
      if (insertMatch[3]) {
        scoped.push(`${clean};`);
      } else {
        const prefix = insertMatch[1];
        const tableIdent = insertMatch[2];
        const rest = clean.slice(prefix.length + tableIdent.length);
        scoped.push(`${prefix}${schemaIdent}.${tableIdent}${rest};`);
      }
      continue;
    }

    // CREATE [UNIQUE] INDEX [IF NOT EXISTS] <indexName> ON <tableName>
    const indexMatch = clean.match(
      /^(CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?)(["`\[]?[A-Za-z_][A-Za-z0-9_]*["`\]]?)(\s*\.)?/i
    );
    if (indexMatch) {
      if (indexMatch[3]) {
        scoped.push(`${clean};`);
      } else {
        const prefix = indexMatch[1];
        const indexIdent = indexMatch[2];
        const rest = clean.slice(prefix.length + indexIdent.length);
        scoped.push(`${prefix}${schemaIdent}.${indexIdent}${rest};`);
      }
      continue;
    }

    scoped.push(`${clean};`);
  }

  return scoped.join('\n');
}

function serializeSqlValue(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
  if (val instanceof Uint8Array) {
    let hex = '';
    for (let i = 0; i < val.length; i += 1) {
      hex += val[i].toString(16).padStart(2, '0');
    }
    return `X'${hex}'`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function dumpBinaryDbToSql(SQL: SqlJsStatic, data: Uint8Array): string {
  const tempDb = new SQL.Database(data);
  try {
    const chunks: string[] = [];
    const tables: Array<{ name: string; sql: string }> = [];
    const masterStmt = tempDb.prepare(
      "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid ASC;"
    );
    try {
      while (masterStmt.step()) {
        const row = masterStmt.get();
        if (typeof row[0] === 'string' && typeof row[1] === 'string') {
          tables.push({ name: row[0], sql: row[1] });
        }
      }
    } finally {
      masterStmt.free();
    }

    for (const tbl of tables) {
      chunks.push(`${tbl.sql};`);
      const escaped = escapeSqlIdentifier(tbl.name);
      const selectStmt = tempDb.prepare(`SELECT * FROM ${escaped};`);
      try {
        while (selectStmt.step()) {
          const vals = selectStmt.get().map(serializeSqlValue).join(', ');
          chunks.push(`INSERT INTO ${escaped} VALUES (${vals});`);
        }
      } finally {
        selectStmt.free();
      }
    }

    return chunks.join('\n');
  } finally {
    tempDb.close();
  }
}

function applyTransactionSql(db: Database, sql: string): void {
  const trimmed = sql.trim();
  if (!trimmed) return;
  db.run('BEGIN TRANSACTION;');
  try {
    db.exec(trimmed);
    db.run('COMMIT;');
  } catch (err) {
    try {
      db.run('ROLLBACK;');
    } catch {
      // Ignore rollback failure if no active transaction
    }
    throw err;
  }
}

/**
 * Mounts a case's `main` SQLite archive, applies any active stage unlock SQLs,
 * attaches any linked prior-case databases via `ATTACH DATABASE ':memory:' AS <schemaName>`,
 * and locks the connection with `PRAGMA query_only = ON`.
 */
export function mountCaseDatabases(
  SQL: SqlJsStatic,
  baseSource: DatabaseSource,
  stageSqls: string[] = [],
  attachedSources: AttachedDatabaseSource[] = []
): Database {
  const db: Database =
    baseSource.kind === 'binary'
      ? new SQL.Database(baseSource.data)
      : new SQL.Database();

  try {
    if (baseSource.kind === 'sql') {
      db.exec(baseSource.sql);
    }

    for (const stageSql of stageSqls) {
      applyTransactionSql(db, stageSql);
    }

    for (const attached of attachedSources) {
      assertValidSchemaName(attached.schemaName);
      const schemaIdent = escapeSqlIdentifier(attached.schemaName);
      db.run(`ATTACH DATABASE ':memory:' AS ${schemaIdent};`);

      const rawBaseSql =
        attached.baseSource.kind === 'sql'
          ? attached.baseSource.sql
          : dumpBinaryDbToSql(SQL, attached.baseSource.data);

      const scopedBaseSql = scopeSqlToSchema(rawBaseSql, attached.schemaName);
      applyTransactionSql(db, scopedBaseSql);

      for (const stageSql of attached.stageSqls) {
        if (!stageSql.trim()) continue;
        const scopedStageSql = scopeSqlToSchema(stageSql, attached.schemaName);
        applyTransactionSql(db, scopedStageSql);
      }
    }

    // Enforce strict read-only mode across main + all attached databases
    db.run('PRAGMA query_only = ON;');
    return db;
  } catch (err) {
    try {
      db.close();
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

/**
 * Introspects tables, columns, primary keys, foreign keys, and row counts
 * across `main` and every attached SQLite schema via `PRAGMA database_list`.
 */
export function introspectAllSchemas(db: Database): TableSchema[] {
  const schemaNames: string[] = [];
  const dbListStmt = db.prepare('PRAGMA database_list;');
  try {
    while (dbListStmt.step()) {
      const row = dbListStmt.get();
      // PRAGMA database_list columns: seq, name, file
      const dbName = typeof row[1] === 'string' ? row[1] : '';
      if (dbName && dbName.toLowerCase() !== 'temp') {
        schemaNames.push(dbName);
      }
    }
  } finally {
    dbListStmt.free();
  }

  if (schemaNames.length === 0) {
    schemaNames.push('main');
  }

  // Ensure 'main' always comes first
  schemaNames.sort((a, b) => {
    if (a === 'main') return -1;
    if (b === 'main') return 1;
    return 0;
  });

  const allTables: TableSchema[] = [];

  for (const schemaName of schemaNames) {
    const schemaIdent = escapeSqlIdentifier(schemaName);
    const tableNames: string[] = [];

    const masterStmt = db.prepare(
      `SELECT name FROM ${schemaIdent}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid ASC;`
    );
    try {
      while (masterStmt.step()) {
        const name = masterStmt.get()[0];
        if (typeof name === 'string' && !name.toLowerCase().startsWith('sqlite_')) {
          tableNames.push(name);
        }
      }
    } finally {
      masterStmt.free();
    }

    // First pass: collect primary key column per table within this schema
    const pkLookup = new Map<string, string>();
    const rawTableInfos = new Map<
      string,
      Array<{ name: string; type: string; isNotNull: boolean; isPrimaryKey: boolean }>
    >();

    for (const tableName of tableNames) {
      const tableIdent = escapeSqlIdentifier(tableName);
      const cols: Array<{
        name: string;
        type: string;
        isNotNull: boolean;
        isPrimaryKey: boolean;
      }> = [];

      const infoStmt = db.prepare(`PRAGMA ${schemaIdent}.table_info(${tableIdent});`);
      try {
        while (infoStmt.step()) {
          const row = infoStmt.get();
          const colName = String(row[1] ?? '');
          const colType = String(row[2] || 'TEXT').toUpperCase();
          const notNull = Number(row[3] ?? 0) === 1;
          const isPk = Number(row[5] ?? 0) > 0;
          if (isPk && !pkLookup.has(tableName)) {
            pkLookup.set(tableName, colName);
          }
          cols.push({
            name: colName,
            type: colType,
            isPrimaryKey: isPk,
            isNotNull: notNull || isPk,
          });
        }
      } finally {
        infoStmt.free();
      }
      rawTableInfos.set(tableName, cols);
    }

    for (const tableName of tableNames) {
      const tableIdent = escapeSqlIdentifier(tableName);

      const fkMap = new Map<string, ForeignKeyReference>();
      const fkStmt = db.prepare(`PRAGMA ${schemaIdent}.foreign_key_list(${tableIdent});`);
      try {
        while (fkStmt.step()) {
          const row = fkStmt.get();
          const targetTable = String(row[2] ?? '');
          const fromCol = String(row[3] ?? '');
          const rawToCol = row[4] ? String(row[4]) : '';
          if (fromCol && targetTable) {
            fkMap.set(fromCol, {
              targetTable,
              targetColumn: rawToCol || pkLookup.get(targetTable) || 'id',
            });
          }
        }
      } finally {
        fkStmt.free();
      }

      const baseCols = rawTableInfos.get(tableName) ?? [];
      const columns: ColumnSchema[] = baseCols.map((col) => {
        const fk = fkMap.get(col.name);
        return fk ? { ...col, foreignKey: fk } : col;
      });

      let rowCount = 0;
      const countStmt = db.prepare(`SELECT COUNT(*) FROM ${schemaIdent}.${tableIdent};`);
      try {
        if (countStmt.step()) {
          const countVal = countStmt.get()[0];
          rowCount = typeof countVal === 'number' ? countVal : 0;
        }
      } finally {
        countStmt.free();
      }

      allTables.push({
        name: tableName,
        schemaName,
        rowCount,
        columns,
      });
    }
  }

  return allTables;
}
