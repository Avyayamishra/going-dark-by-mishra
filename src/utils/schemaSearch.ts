import type { ColumnSchema, TableSchema } from '../engine/types';

export interface FilteredTableResult {
  table: TableSchema;
  matchedByTable: boolean;
  matchedColumnNames: string[];
  visibleColumns: ColumnSchema[];
  autoExpand: boolean;
}

export interface ErRelationshipEdge {
  id: string;
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
  joinHint: string;
}

export interface NodePosition {
  x: number;
  y: number;
}

/**
 * Returns the normalized SQLite schema namespace for a table ("main" by default).
 */
export function getTableSchemaName(table: Pick<TableSchema, 'schemaName'>): string {
  return table.schemaName && table.schemaName.trim() ? table.schemaName : 'main';
}

/**
 * Returns the SQL identifier to reference a table (`tableName` for `main`,
 * `<schemaName>.<tableName>` for attached databases like `case01.call_logs`).
 */
export function getQualifiedTableName(
  table: Pick<TableSchema, 'name' | 'schemaName'>
): string {
  const schema = getTableSchemaName(table);
  return schema === 'main' ? table.name : `${schema}.${table.name}`;
}

/**
 * Returns true if any table belongs to an attached non-`main` database schema.
 */
export function hasAttachedSchemas(tables: readonly TableSchema[]): boolean {
  return tables.some((t) => getTableSchemaName(t) !== 'main');
}

/**
 * Formats a schema namespace into a clean uppercase section header label.
 */
export function formatSchemaNamespaceLabel(schemaName: string): string {
  if (!schemaName || schemaName === 'main') return 'MAIN ARCHIVE';
  const caseMatch = schemaName.match(/^case(\d+)$/i);
  if (caseMatch) {
    return `CASE ${caseMatch[1]}`;
  }
  return schemaName.toUpperCase();
}

/**
 * Formats verbose SQLite column types into clean compact labels for the Schema Drawer & ER cards.
 */
export function formatShortSqlType(rawType: string): string {
  const upper = rawType.trim().toUpperCase();
  if (!upper) return 'TEXT';
  if (upper === 'INTEGER' || upper.startsWith('INT')) return 'INT';
  if (upper.startsWith('VARCHAR') || upper.startsWith('CHAR') || upper === 'CLOB') {
    return 'TEXT';
  }
  if (upper === 'TIMESTAMP' || upper === 'DATETIME') return 'TIME';
  if (upper === 'BOOLEAN' || upper === 'BOOL') return 'BOOL';
  if (upper === 'DOUBLE' || upper === 'FLOAT' || upper === 'NUMERIC' || upper === 'DECIMAL') {
    return 'REAL';
  }
  return upper;
}

/**
 * Builds the quick-preview SELECT query for a table (schema-qualified when attached).
 */
export function buildTablePreviewSql(
  tableName: string,
  limit = 20,
  schemaName?: string
): string {
  const target =
    schemaName && schemaName !== 'main' ? `${schemaName}.${tableName}` : tableName;
  return `SELECT * FROM ${target} LIMIT ${limit};`;
}

/**
 * Filters tables and columns in real time.
 * - Matches schema namespace, qualified table name, table name, and column names (plus FK targets).
 * - Auto-expands tables when a column matches so matching columns are immediately visible.
 */
export function filterSchema(
  tables: readonly TableSchema[],
  query: string
): FilteredTableResult[] {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return tables.map((table) => ({
      table,
      matchedByTable: false,
      matchedColumnNames: [],
      visibleColumns: table.columns,
      autoExpand: false,
    }));
  }

  const results: FilteredTableResult[] = [];

  for (const table of tables) {
    const schemaName = getTableSchemaName(table).toLowerCase();
    const qualifiedName = getQualifiedTableName(table).toLowerCase();
    const matchedByTable =
      table.name.toLowerCase().includes(normalized) ||
      qualifiedName.includes(normalized) ||
      (schemaName !== 'main' && schemaName.includes(normalized));

    const matchingColumns = table.columns.filter((col) => {
      if (col.name.toLowerCase().includes(normalized)) return true;
      if (col.type.toLowerCase().includes(normalized)) return true;
      if (col.foreignKey) {
        const fkText = `${col.foreignKey.targetTable}.${col.foreignKey.targetColumn}`.toLowerCase();
        if (fkText.includes(normalized)) return true;
      }
      return false;
    });

    if (matchedByTable || matchingColumns.length > 0) {
      results.push({
        table,
        matchedByTable,
        matchedColumnNames: matchingColumns.map((c) => c.name),
        visibleColumns: matchedByTable ? table.columns : matchingColumns,
        autoExpand: matchingColumns.length > 0,
      });
    }
  }

  return results;
}

/**
 * Extracts all foreign-key edges across loaded tables (scoped per schema namespace)
 * with ready-to-use JOIN hints (schema-qualified for attached schemas).
 */
export function extractForeignKeyEdges(
  tables: readonly TableSchema[]
): ErRelationshipEdge[] {
  const tablesBySchema = new Map<string, Map<string, TableSchema>>();
  for (const table of tables) {
    const schema = getTableSchemaName(table);
    let schemaTables = tablesBySchema.get(schema);
    if (!schemaTables) {
      schemaTables = new Map();
      tablesBySchema.set(schema, schemaTables);
    }
    schemaTables.set(table.name.toLowerCase(), table);
  }

  const edges: ErRelationshipEdge[] = [];

  for (const table of tables) {
    const schema = getTableSchemaName(table);
    const schemaTables = tablesBySchema.get(schema);
    if (!schemaTables) continue;

    const sourceQualified = getQualifiedTableName(table);

    for (const col of table.columns) {
      if (!col.foreignKey) continue;
      const targetKey = col.foreignKey.targetTable.toLowerCase();
      const targetTableObj = schemaTables.get(targetKey);
      if (!targetTableObj) continue;

      const targetTable = targetTableObj.name;
      const targetQualified = getQualifiedTableName(targetTableObj);
      const targetColumn = col.foreignKey.targetColumn;
      const id = `${sourceQualified}.${col.name}->${targetQualified}.${targetColumn}`;

      edges.push({
        id,
        sourceTable: table.name,
        sourceColumn: col.name,
        targetTable,
        targetColumn,
        joinHint: `JOIN ${sourceQualified} ON ${targetQualified}.${targetColumn} = ${sourceQualified}.${col.name}`,
      });
    }
  }

  return edges;
}

/**
 * Computes a clean, relationship-aware initial ER diagram layout with generous spacing.
 * Referenced parent/hub tables are placed on the left/primary column and child tables on the right.
 */
export function computeInitialErLayout(
  tables: readonly TableSchema[],
  edges: readonly ErRelationshipEdge[]
): Record<string, NodePosition> {
  if (tables.length === 0) return {};

  const incomingCount = new Map<string, number>();
  for (const table of tables) {
    incomingCount.set(table.name, 0);
  }
  for (const edge of edges) {
    incomingCount.set(edge.targetTable, (incomingCount.get(edge.targetTable) ?? 0) + 1);
  }

  // Sort hub/referenced tables first so parents naturally sit on the left side of FK arrows
  const hubs = tables.filter((t) => (incomingCount.get(t.name) ?? 0) > 0);
  const children = tables.filter((t) => (incomingCount.get(t.name) ?? 0) === 0);

  const positions: Record<string, NodePosition> = {};

  if (hubs.length > 0 && children.length > 0 && tables.length <= 6) {
    const usesThreeColumns = children.length > 2;
    const hubX = usesThreeColumns ? 36 : 64;
    const childStartX = usesThreeColumns ? 380 : 468;
    const childColStep = usesThreeColumns ? 344 : 340;
    const topY = usesThreeColumns ? 48 : 56;
    const rowStep = usesThreeColumns ? 276 : 284;
    const hubStartY = hubs.length === 1 && children.length > 1 ? 120 : topY;

    hubs.forEach((table, idx) => {
      positions[table.name] = {
        x: hubX,
        y: hubStartY + idx * rowStep,
      };
    });

    children.forEach((table, idx) => {
      const col = Math.floor(idx / 2);
      const row = idx % 2;
      positions[table.name] = {
        x: childStartX + col * childColStep,
        y: topY + row * rowStep,
      };
    });

    return positions;
  }

  // General clean grid fallback for larger or unconnected schemas
  const colsPerRow = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(tables.length))));
  tables.forEach((table, idx) => {
    const col = idx % colsPerRow;
    const row = Math.floor(idx / colsPerRow);
    positions[table.name] = {
      x: 36 + col * 344,
      y: 48 + row * 276,
    };
  });

  return positions;
}

/**
 * Inserts a JOIN clause cleanly into an existing SQL buffer (before WHERE/GROUP BY/ORDER BY/LIMIT
 * or trailing semicolon), or returns a starter SELECT when the buffer is empty.
 */
export function insertJoinClauseIntoSql(currentSql: string, joinClause: string): string {
  const trimmed = currentSql.trim();
  if (!trimmed) {
    return `${joinClause}`;
  }

  const clauseMatch = trimmed.match(/\b(WHERE|GROUP\s+BY|HAVING|ORDER\s+BY|LIMIT)\b/i);
  if (clauseMatch && typeof clauseMatch.index === 'number') {
    const before = trimmed.slice(0, clauseMatch.index).trimEnd();
    const after = trimmed.slice(clauseMatch.index);
    return `${before}\n${joinClause}\n${after}`;
  }

  if (trimmed.endsWith(';')) {
    return `${trimmed.slice(0, -1).trimEnd()}\n${joinClause};`;
  }

  return `${trimmed}\n${joinClause}`;
}
