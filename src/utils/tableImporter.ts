import type {
  BuilderColumn,
  BuilderTable,
  SqlColumnType,
} from '../types/communityCase';

export const MAX_ROWS_PER_TABLE = 200;
export const MAX_TOTAL_ROWS = 500;
export const MAX_TABLES = 8;
export const MAX_COLUMNS_PER_TABLE = 24;

const SQLITE_RESERVED_KEYWORDS = new Set([
  'abort',
  'action',
  'add',
  'after',
  'all',
  'alter',
  'always',
  'analyze',
  'and',
  'as',
  'asc',
  'attach',
  'autoincrement',
  'before',
  'begin',
  'between',
  'by',
  'cascade',
  'case',
  'cast',
  'check',
  'collate',
  'column',
  'commit',
  'conflict',
  'constraint',
  'create',
  'cross',
  'current',
  'current_date',
  'current_time',
  'current_timestamp',
  'database',
  'default',
  'deferrable',
  'deferred',
  'delete',
  'desc',
  'detach',
  'distinct',
  'do',
  'drop',
  'each',
  'else',
  'end',
  'escape',
  'except',
  'exclude',
  'exclusive',
  'exists',
  'explain',
  'fail',
  'filter',
  'first',
  'following',
  'for',
  'foreign',
  'from',
  'full',
  'generated',
  'glob',
  'group',
  'groups',
  'having',
  'if',
  'ignore',
  'immediate',
  'in',
  'index',
  'indexed',
  'initially',
  'inner',
  'insert',
  'instead',
  'intersect',
  'into',
  'is',
  'isnull',
  'join',
  'key',
  'last',
  'left',
  'like',
  'limit',
  'match',
  'materialized',
  'natural',
  'no',
  'not',
  'nothing',
  'notnull',
  'null',
  'nulls',
  'of',
  'offset',
  'on',
  'or',
  'order',
  'others',
  'outer',
  'over',
  'partition',
  'plan',
  'pragma',
  'preceding',
  'primary',
  'query',
  'raise',
  'range',
  'recursive',
  'references',
  'regexp',
  'reindex',
  'release',
  'rename',
  'replace',
  'restrict',
  'returning',
  'right',
  'rollback',
  'row',
  'rows',
  'savepoint',
  'select',
  'set',
  'table',
  'temp',
  'temporary',
  'then',
  'ties',
  'to',
  'transaction',
  'trigger',
  'unbounded',
  'union',
  'unique',
  'update',
  'using',
  'vacuum',
  'values',
  'view',
  'virtual',
  'when',
  'where',
  'window',
  'with',
  'without',
]);

export interface TableImportResult {
  ok: true;
  table: BuilderTable;
  warnings: string[];
}

export interface TableImportError {
  ok: false;
  error: string;
}

export type TableImportOutcome = TableImportResult | TableImportError;

/**
 * Converts a filename, header, or label into a safe lowercase `snake_case`
 * SQLite identifier without quotes or reserved-keyword collisions.
 */
export function sanitizeSqlIdentifier(
  raw: string,
  kind: 'table' | 'column' = 'column'
): string {
  const withoutExtension =
    kind === 'table' ? raw.replace(/\.(csv|json|txt)$/i, '') : raw;

  let cleaned = withoutExtension
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!cleaned) {
    cleaned = kind === 'table' ? 'imported_table' : 'col';
  }

  if (/^[0-9]/.test(cleaned)) {
    cleaned = `${kind === 'table' ? 't' : 'c'}_${cleaned}`;
  }

  if (cleaned.startsWith('sqlite_')) {
    cleaned = `user_${cleaned}`;
  }

  if (SQLITE_RESERVED_KEYWORDS.has(cleaned)) {
    cleaned = `${cleaned}_${kind === 'table' ? 'data' : 'val'}`;
  }

  return cleaned.slice(0, 48);
}

/**
 * Deduplicates sanitized identifiers within a list (e.g. column names or table names).
 */
export function ensureUniqueIdentifier(
  candidate: string,
  existing: ReadonlySet<string>
): string {
  if (!existing.has(candidate)) return candidate;
  let suffix = 2;
  while (existing.has(`${candidate}_${suffix}`)) {
    suffix += 1;
  }
  return `${candidate}_${suffix}`;
}

/**
 * Normalizes a raw cell value from CSV/JSON into a scalar or SQL NULL.
 * Empty strings and literal "NULL" (case-insensitive) map to `null`.
 */
export function normalizeRawCellValue(
  raw: unknown
): string | number | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }

  if (typeof raw === 'boolean') {
    return raw ? 1 : 0;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.toUpperCase() === 'NULL') {
      return null;
    }
    return trimmed;
  }

  if (typeof raw === 'object') {
    try {
      const json = JSON.stringify(raw);
      return json === '{}' || json === '[]' ? null : json;
    } catch {
      return String(raw);
    }
  }

  return String(raw);
}

function isIntegerLiteral(value: string | number): boolean {
  if (typeof value === 'number') {
    return Number.isInteger(value) && Number.isSafeInteger(value);
  }
  const s = value.trim();
  if (!/^-?\d+$/.test(s)) return false;
  // Preserve leading-zero codes (e.g. "00412", "019") as TEXT
  if (/^-?0\d+/.test(s)) return false;
  const num = Number(s);
  return Number.isSafeInteger(num);
}

function isRealLiteral(value: string | number): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  const s = value.trim();
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(s)) return false;
  if (/^-?0\d+/.test(s)) return false;
  const num = Number(s);
  return Number.isFinite(num);
}

/**
 * Inspects column values across rows to infer INTEGER, REAL, or TEXT.
 */
export function inferColumnType(
  values: ReadonlyArray<string | number | null>
): SqlColumnType {
  let sawNonNull = false;
  let allInteger = true;
  let allReal = true;

  for (const val of values) {
    if (val === null) continue;
    sawNonNull = true;
    if (!isIntegerLiteral(val)) {
      allInteger = false;
    }
    if (!isRealLiteral(val)) {
      allReal = false;
      break;
    }
  }

  if (!sawNonNull) return 'TEXT';
  if (allInteger) return 'INTEGER';
  if (allReal) return 'REAL';
  return 'TEXT';
}

/**
 * Parses RFC 4180 CSV text handling quoted fields, embedded commas,
 * embedded newlines inside quotes, escaped quotes (""), BOM, and CRLF/LF.
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const input = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.trim().length === 0) {
      inQuotes = true;
      field = '';
    } else if (ch === ',') {
      currentRow.push(field);
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = '';
    } else if (ch === '\n') {
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field);
    rows.push(currentRow);
  }

  // Drop completely blank trailing/empty rows
  return rows.filter((row) => row.some((cell) => cell.trim().length > 0));
}

function buildColumnsAndRows(
  rawHeaders: string[],
  rawRecords: Record<string, string | number | null>[],
  fileName: string,
  existingTableNames: ReadonlySet<string>,
  remainingTotalRows: number
): TableImportOutcome {
  if (rawHeaders.length === 0) {
    return { ok: false, error: 'No columns were detected in the uploaded file.' };
  }

  if (rawHeaders.length > MAX_COLUMNS_PER_TABLE) {
    return {
      ok: false,
      error: `Table exceeds the ${MAX_COLUMNS_PER_TABLE}-column community limit (${rawHeaders.length} columns found).`,
    };
  }

  if (rawRecords.length === 0) {
    return { ok: false, error: 'The uploaded file contains headers but no data rows.' };
  }

  const warnings: string[] = [];
  let effectiveLimit = MAX_ROWS_PER_TABLE;
  if (remainingTotalRows < effectiveLimit) {
    effectiveLimit = Math.max(0, remainingTotalRows);
  }

  if (effectiveLimit === 0) {
    return {
      ok: false,
      error: `Community cases are limited to ${MAX_TOTAL_ROWS} total rows across all tables.`,
    };
  }

  let records = rawRecords;
  if (rawRecords.length > effectiveLimit) {
    records = rawRecords.slice(0, effectiveLimit);
    warnings.push(
      rawRecords.length > MAX_ROWS_PER_TABLE
        ? `Trimmed to ${effectiveLimit} rows (limit: ${MAX_ROWS_PER_TABLE} rows per table, ${MAX_TOTAL_ROWS} total).`
        : `Trimmed to ${effectiveLimit} rows to stay within the ${MAX_TOTAL_ROWS} total-row limit.`
    );
  }

  const usedColNames = new Set<string>();
  const columns: BuilderColumn[] = rawHeaders.map((header, idx) => {
    const baseName = sanitizeSqlIdentifier(header || `col_${idx + 1}`, 'column');
    const colName = ensureUniqueIdentifier(baseName, usedColNames);
    usedColNames.add(colName);

    const colValues = records.map((r) => r[header] ?? null);
    const inferredType = inferColumnType(colValues);

    return {
      sourceName: header,
      name: colName,
      type: inferredType,
      isPrimaryKey: false,
    };
  });

  // Auto-mark an obvious unique ID column as Primary Key if all values are non-null & unique
  const candidatePk = columns.find(
    (col) =>
      col.name === 'id' ||
      col.name.endsWith('_id') ||
      col.name === 'badge_id' ||
      col.name === 'record_id'
  );
  if (candidatePk) {
    const vals = records.map((r) => r[candidatePk.sourceName]);
    const allNonNull = vals.every((v) => v !== null && v !== undefined);
    const allUnique = new Set(vals.map((v) => String(v))).size === vals.length;
    if (allNonNull && allUnique) {
      candidatePk.isPrimaryKey = true;
    }
  }

  // Re-key rows using sanitized column names so edits stay cleanly aligned
  const normalizedRows: Record<string, string | number | null>[] = records.map(
    (rec) => {
      const next: Record<string, string | number | null> = {};
      for (const col of columns) {
        const rawVal = rec[col.sourceName] ?? null;
        if (rawVal === null) {
          next[col.name] = null;
        } else if (col.type === 'INTEGER' && isIntegerLiteral(rawVal)) {
          next[col.name] = typeof rawVal === 'number' ? rawVal : Number(rawVal);
        } else if (col.type === 'REAL' && isRealLiteral(rawVal)) {
          next[col.name] = typeof rawVal === 'number' ? rawVal : Number(rawVal);
        } else {
          next[col.name] = String(rawVal);
        }
      }
      return next;
    }
  );

  const baseTableName = sanitizeSqlIdentifier(fileName, 'table');
  const tableName = ensureUniqueIdentifier(baseTableName, existingTableNames);
  const id = `tbl-${tableName}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  return {
    ok: true,
    table: {
      id,
      sourceFileName: fileName,
      name: tableName,
      columns: columns.map((c) => ({ ...c, sourceName: c.name })),
      rows: normalizedRows,
    },
    warnings,
  };
}

/**
 * Parses a CSV string into a BuilderTable with sanitized identifiers and inferred types.
 */
export function importCsvTable(
  csvText: string,
  fileName: string,
  existingTableNames: ReadonlySet<string> = new Set(),
  remainingTotalRows: number = MAX_TOTAL_ROWS
): TableImportOutcome {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) {
    return { ok: false, error: 'The CSV file is empty.' };
  }

  const rawHeaders = matrix[0].map((h, i) => {
    const trimmed = h.trim();
    return trimmed.length > 0 ? trimmed : `column_${i + 1}`;
  });

  if (matrix.length < 2) {
    return { ok: false, error: 'The CSV file has headers but no data rows.' };
  }

  // Deduplicate raw header keys so positional mapping works even if CSV repeats a header
  const uniqueRawHeaders: string[] = [];
  const seenRaw = new Map<string, number>();
  for (const h of rawHeaders) {
    const count = seenRaw.get(h) ?? 0;
    seenRaw.set(h, count + 1);
    uniqueRawHeaders.push(count === 0 ? h : `${h}_${count + 1}`);
  }

  const records: Record<string, string | number | null>[] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    const rowObj: Record<string, string | number | null> = {};
    for (let c = 0; c < uniqueRawHeaders.length; c += 1) {
      rowObj[uniqueRawHeaders[c]] = normalizeRawCellValue(cells[c] ?? '');
    }
    records.push(rowObj);
  }

  return buildColumnsAndRows(
    uniqueRawHeaders,
    records,
    fileName,
    existingTableNames,
    remainingTotalRows
  );
}

/**
 * Parses a JSON array of flat objects into a BuilderTable, unioning keys across rows.
 */
export function importJsonTable(
  jsonText: string,
  fileName: string,
  existingTableNames: ReadonlySet<string> = new Set(),
  remainingTotalRows: number = MAX_TOTAL_ROWS
): TableImportOutcome {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Upload a valid JSON array of objects.' };
  }

  if (!Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'JSON table files must be a top-level array of row objects ([{ ... }]).',
    };
  }

  if (parsed.length === 0) {
    return { ok: false, error: 'The JSON array is empty.' };
  }

  const keyOrder: string[] = [];
  const keySet = new Set<string>();

  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return {
        ok: false,
        error: `Row ${i + 1} is not a JSON object. Each array item must be a flat object.`,
      };
    }
    for (const key of Object.keys(item as Record<string, unknown>)) {
      const trimmed = key.trim();
      if (!trimmed) continue;
      if (!keySet.has(trimmed)) {
        keySet.add(trimmed);
        keyOrder.push(trimmed);
      }
    }
  }

  const records: Record<string, string | number | null>[] = parsed.map((item) => {
    const obj = item as Record<string, unknown>;
    const rowObj: Record<string, string | number | null> = {};
    for (const key of keyOrder) {
      // Match either exact key or trimmed key
      const rawVal = key in obj ? obj[key] : undefined;
      rowObj[key] = normalizeRawCellValue(rawVal);
    }
    return rowObj;
  });

  return buildColumnsAndRows(
    keyOrder,
    records,
    fileName,
    existingTableNames,
    remainingTotalRows
  );
}

/**
 * Dispatches CSV or JSON import based on filename extension or content sniffing.
 */
export function importTableFromText(
  content: string,
  fileName: string,
  existingTableNames: ReadonlySet<string> = new Set(),
  remainingTotalRows: number = MAX_TOTAL_ROWS
): TableImportOutcome {
  const lower = fileName.toLowerCase().trim();
  if (lower.endsWith('.json')) {
    return importJsonTable(content, fileName, existingTableNames, remainingTotalRows);
  }
  if (lower.endsWith('.csv')) {
    return importCsvTable(content, fileName, existingTableNames, remainingTotalRows);
  }

  const trimmed = content.trim();
  if (trimmed.startsWith('[')) {
    return importJsonTable(content, fileName, existingTableNames, remainingTotalRows);
  }
  return importCsvTable(content, fileName, existingTableNames, remainingTotalRows);
}

/**
 * Formats a single value into a safe SQLite literal respecting the declared column type.
 */
export function formatSqlLiteral(
  value: string | number | null | undefined,
  colType: SqlColumnType
): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }

  if (colType === 'INTEGER') {
    if (typeof value === 'number' && Number.isInteger(value) && Number.isSafeInteger(value)) {
      return String(value);
    }
    const str = String(value).trim();
    if (/^-?\d+$/.test(str) && Number.isSafeInteger(Number(str))) {
      return String(Number(str));
    }
  }

  if (colType === 'REAL') {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
    const str = String(value).trim();
    if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(str) && Number.isFinite(Number(str))) {
      return String(Number(str));
    }
  }

  const escaped = String(value).replace(/'/g, "''");
  return `'${escaped}'`;
}

/**
 * Topologically orders tables so parent tables referenced by foreign keys
 * are created before child tables whenever acyclic.
 */
function orderTablesByForeignKeys(tables: readonly BuilderTable[]): BuilderTable[] {
  const byName = new Map(tables.map((t) => [t.name, t]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: BuilderTable[] = [];

  const visit = (table: BuilderTable) => {
    if (visited.has(table.name) || visiting.has(table.name)) return;
    visiting.add(table.name);
    for (const col of table.columns) {
      const target = col.foreignKey?.targetTable;
      if (target && target !== table.name && byName.has(target)) {
        visit(byName.get(target)!);
      }
    }
    visiting.delete(table.name);
    visited.add(table.name);
    ordered.push(table);
  };

  for (const table of tables) {
    visit(table);
  }
  return ordered;
}

export interface TableGuardrailCheck {
  ok: boolean;
  totalRows: number;
  errors: string[];
}

export function validateTableGuardrails(
  tables: readonly BuilderTable[]
): TableGuardrailCheck {
  const errors: string[] = [];
  if (tables.length === 0) {
    return { ok: false, totalRows: 0, errors: ['Add at least one table.'] };
  }
  if (tables.length > MAX_TABLES) {
    errors.push(`Maximum ${MAX_TABLES} tables allowed (${tables.length} present).`);
  }

  const seenNames = new Set<string>();
  let totalRows = 0;

  for (const table of tables) {
    const cleanName = sanitizeSqlIdentifier(table.name, 'table');
    if (seenNames.has(cleanName)) {
      errors.push(`Duplicate table name "${cleanName}".`);
    }
    seenNames.add(cleanName);

    if (table.columns.length === 0) {
      errors.push(`Table "${cleanName}" has no columns.`);
    }
    if (table.rows.length > MAX_ROWS_PER_TABLE) {
      errors.push(
        `Table "${cleanName}" has ${table.rows.length} rows (max ${MAX_ROWS_PER_TABLE}).`
      );
    }
    totalRows += table.rows.length;
  }

  if (totalRows > MAX_TOTAL_ROWS) {
    errors.push(
      `Total rows across all tables (${totalRows}) exceeds the ${MAX_TOTAL_ROWS}-row limit.`
    );
  }

  return {
    ok: errors.length === 0,
    totalRows,
    errors,
  };
}

/**
 * Deterministically emits clean SQLite `CREATE TABLE` (with PRIMARY KEY &
 * FOREIGN KEY clauses) and properly single-quote-escaped `INSERT INTO` SQL.
 */
export function generateTableSql(tables: readonly BuilderTable[]): string {
  if (tables.length === 0) return '';

  const orderedTables = orderTablesByForeignKeys(tables);
  const validTableColumns = new Map<string, Set<string>>();

  // Pre-compute sanitized table/column names so FK references stay valid
  const sanitizedTables = orderedTables.map((table) => {
    const safeTableName = sanitizeSqlIdentifier(table.name, 'table');
    const usedCols = new Set<string>();
    const safeCols = table.columns.map((col, idx) => {
      const base = sanitizeSqlIdentifier(col.name || `col_${idx + 1}`, 'column');
      const unique = ensureUniqueIdentifier(base, usedCols);
      usedCols.add(unique);
      return {
        ...col,
        safeName: unique,
      };
    });
    validTableColumns.set(safeTableName, usedCols);
    return {
      ...table,
      safeTableName,
      safeCols,
    };
  });

  const blocks: string[] = [];

  for (const table of sanitizedTables) {
    const pkCols = table.safeCols.filter((c) => c.isPrimaryKey);
    const singlePk = pkCols.length === 1 ? pkCols[0].safeName : null;

    const columnDefs = table.safeCols.map((col) => {
      const pkSuffix = singlePk === col.safeName ? ' PRIMARY KEY' : '';
      return `  ${col.safeName} ${col.type}${pkSuffix}`;
    });

    if (pkCols.length > 1) {
      columnDefs.push(
        `  PRIMARY KEY (${pkCols.map((c) => c.safeName).join(', ')})`
      );
    }

    for (const col of table.safeCols) {
      if (!col.foreignKey) continue;
      const targetTable = sanitizeSqlIdentifier(col.foreignKey.targetTable, 'table');
      const targetCol = sanitizeSqlIdentifier(col.foreignKey.targetColumn, 'column');
      const targetCols = validTableColumns.get(targetTable);
      if (targetCols && targetCols.has(targetCol)) {
        columnDefs.push(
          `  FOREIGN KEY (${col.safeName}) REFERENCES ${targetTable}(${targetCol})`
        );
      }
    }

    const createStmt = `CREATE TABLE ${table.safeTableName} (\n${columnDefs.join(',\n')}\n);`;
    const colList = table.safeCols.map((c) => c.safeName).join(', ');
    const insertStmts = table.rows.slice(0, MAX_ROWS_PER_TABLE).map((row) => {
      const values = table.safeCols.map((col) => {
        const rawValue =
          col.name in row
            ? row[col.name]
            : col.sourceName in row
              ? row[col.sourceName]
              : null;
        return formatSqlLiteral(rawValue, col.type);
      });
      return `INSERT INTO ${table.safeTableName} (${colList}) VALUES (${values.join(', ')});`;
    });

    blocks.push(
      insertStmts.length > 0
        ? `${createStmt}\n${insertStmts.join('\n')}`
        : createStmt
    );
  }

  return blocks.join('\n\n');
}
