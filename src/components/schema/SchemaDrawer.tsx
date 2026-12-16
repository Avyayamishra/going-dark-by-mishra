import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  GitBranch,
  Search,
  X,
} from 'lucide-react';
import type { TableSchema } from '../../engine/types';
import {
  type FilteredTableResult,
  buildTablePreviewSql,
  filterSchema,
  formatSchemaNamespaceLabel,
  formatShortSqlType,
  getQualifiedTableName,
  getTableSchemaName,
  hasAttachedSchemas,
} from '../../utils/schemaSearch';

interface SchemaDrawerProps {
  tables: TableSchema[];
  isLoading?: boolean;
  newlyUnlockedTables?: string[];
  onAcknowledgeTable?: (tableName: string) => void;
  onPreviewTable: (sql: string) => void;
  onInsertIdentifier: (identifier: string) => void;
  onOpenErView: () => void;
  onOpenFieldManual: () => void;
}

interface SchemaNamespaceGroup {
  schemaName: string;
  label: string;
  items: FilteredTableResult[];
}

export function SchemaDrawer({
  tables,
  isLoading = false,
  newlyUnlockedTables = [],
  onAcknowledgeTable,
  onPreviewTable,
  onInsertIdentifier,
  onOpenErView,
  onOpenFieldManual,
}: SchemaDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});
  const [expandedNamespaces, setExpandedNamespaces] = useState<Record<string, boolean>>({});
  const [acknowledgedUnlocks, setAcknowledgedUnlocks] = useState<Record<string, boolean>>({});
  const [highlightedTable, setHighlightedTable] = useState<string | null>(null);
  const [insertedKey, setInsertedKey] = useState<string | null>(null);

  const tableSectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const highlightTimerRef = useRef<number | null>(null);
  const insertedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
      if (insertedTimerRef.current) window.clearTimeout(insertedTimerRef.current);
    };
  }, []);

  const isMultiSchema = useMemo(() => hasAttachedSchemas(tables), [tables]);

  const filteredResults = useMemo(
    () => filterSchema(tables, searchQuery),
    [tables, searchQuery]
  );

  const groupedNamespaces = useMemo<SchemaNamespaceGroup[]>(() => {
    if (!isMultiSchema) return [];
    const order: string[] = [];
    const map = new Map<string, FilteredTableResult[]>();

    for (const item of filteredResults) {
      const ns = getTableSchemaName(item.table);
      if (!map.has(ns)) {
        order.push(ns);
        map.set(ns, []);
      }
      map.get(ns)!.push(item);
    }

    return order.map((schemaName) => ({
      schemaName,
      label: formatSchemaNamespaceLabel(schemaName),
      items: map.get(schemaName) ?? [],
    }));
  }, [filteredResults, isMultiSchema]);

  const newlyUnlockedSet = useMemo(
    () => new Set(newlyUnlockedTables),
    [newlyUnlockedTables]
  );

  const flashInserted = useCallback((key: string) => {
    setInsertedKey(key);
    if (insertedTimerRef.current) {
      window.clearTimeout(insertedTimerRef.current);
    }
    insertedTimerRef.current = window.setTimeout(() => {
      setInsertedKey(null);
    }, 1000);
  }, []);

  const acknowledgeUnlock = useCallback(
    (tableName: string) => {
      if (newlyUnlockedSet.has(tableName)) {
        setAcknowledgedUnlocks((prev) => ({ ...prev, [tableName]: true }));
        onAcknowledgeTable?.(tableName);
      }
    },
    [newlyUnlockedSet, onAcknowledgeTable]
  );

  const handleToggleTable = (
    tableKey: string,
    rawTableName: string,
    currentlyExpanded: boolean
  ) => {
    const nextExpanded = !currentlyExpanded;
    setExpandedTables((prev) => ({
      ...prev,
      [tableKey]: nextExpanded,
    }));
    acknowledgeUnlock(rawTableName);
  };

  const handleToggleNamespace = (schemaName: string, currentlyExpanded: boolean) => {
    setExpandedNamespaces((prev) => ({
      ...prev,
      [schemaName]: !currentlyExpanded,
    }));
  };

  const handleInsertId = (identifier: string, key: string, rawTableName?: string) => {
    onInsertIdentifier(identifier);
    flashInserted(key);
    if (rawTableName) {
      acknowledgeUnlock(rawTableName);
    }
  };

  const handleJumpToTable = (targetTable: string, schemaName = 'main') => {
    const targetKey =
      schemaName !== 'main' ? `${schemaName}.${targetTable}` : targetTable;

    // Clear filter if the target table is currently hidden by an active search
    if (
      searchQuery.trim() &&
      !filteredResults.some((item) => getQualifiedTableName(item.table) === targetKey)
    ) {
      setSearchQuery('');
    }

    if (isMultiSchema) {
      setExpandedNamespaces((prev) => ({ ...prev, [schemaName]: true }));
    }
    setExpandedTables((prev) => ({ ...prev, [targetKey]: true }));
    acknowledgeUnlock(targetTable);

    setHighlightedTable(targetKey);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedTable(null);
    }, 1400);

    requestAnimationFrame(() => {
      const targetEl = tableSectionRefs.current[targetKey];
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const renderTableSection = ({
    table,
    visibleColumns,
    autoExpand,
    matchedColumnNames,
  }: FilteredTableResult) => {
    const schemaName = getTableSchemaName(table);
    const qualifiedName = getQualifiedTableName(table);
    const isAttached = schemaName !== 'main';

    // In single-DB cases, tables expand by default (unchanged).
    // In multi-DB cases, `main` tables expand by default while attached case tables
    // start compact (headers visible, columns expandable on click or search match).
    const defaultExpanded = !isMultiSchema || !isAttached;
    const isExpanded = autoExpand
      ? true
      : (expandedTables[qualifiedName] ?? defaultExpanded);
    const isHighlighted = highlightedTable === qualifiedName;
    const isNewlyUnlocked =
      !isAttached &&
      newlyUnlockedSet.has(table.name) &&
      !acknowledgedUnlocks[table.name];
    const tableInsertKey = `table:${qualifiedName}`;
    const matchedColSet = new Set(matchedColumnNames);

    return (
      <section
        key={qualifiedName}
        ref={(el) => {
          tableSectionRefs.current[qualifiedName] = el;
        }}
        data-testid={`schema-table-${qualifiedName}`}
        className={`py-1 transition-colors duration-200 ${
          isHighlighted ? 'bg-[#D4A359]/10' : ''
        }`}
      >
        {/* Table Row Header */}
        <div className="group flex items-center justify-between gap-1.5 px-2.5 py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => handleToggleTable(qualifiedName, table.name, isExpanded)}
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} table ${qualifiedName}`}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#656E78] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.6} />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                handleInsertId(
                  qualifiedName,
                  tableInsertKey,
                  isAttached ? undefined : table.name
                )
              }
              title={`Insert "${qualifiedName}" into SQL Editor`}
              className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-left font-mono text-xs font-medium text-[#E6EDF3] transition-colors hover:bg-[#1B212B] hover:text-[#D4A359]"
            >
              {isNewlyUnlocked && (
                <span
                  aria-label="Newly unlocked table"
                  data-testid={`newly-unlocked-dot-${table.name}`}
                  className="gd-amber-pulse h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4A359]"
                />
              )}
              <span className="truncate">{table.name}</span>
              {insertedKey === tableInsertKey && (
                <Check className="h-3 w-3 shrink-0 text-[#3FB950]" strokeWidth={2} />
              )}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!isAttached) acknowledgeUnlock(table.name);
                onPreviewTable(buildTablePreviewSql(table.name, 20, schemaName));
              }}
              aria-label={`Preview rows from ${qualifiedName}`}
              title={`Insert SELECT * FROM ${qualifiedName} LIMIT 20;`}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#8B949E] opacity-0 transition-all duration-150 group-hover:opacity-100 hover:bg-[#1B212B] hover:text-[#D4A359] focus-visible:opacity-100"
            >
              <Eye className="h-3 w-3 shrink-0" strokeWidth={1.6} />
              <span>SELECT *</span>
            </button>

            <span
              title={`${table.rowCount} rows`}
              className="min-w-[2ch] text-right font-mono text-[11px] text-[#656E78] tabular-nums"
            >
              {table.rowCount}
            </span>
          </div>
        </div>

        {/* Expanded Column Tree */}
        {isExpanded && (
          <ul className="pb-1.5 pr-2.5 pl-7" role="list">
            {visibleColumns.map((col) => {
              const colInsertKey = `col:${qualifiedName}.${col.name}`;
              const isSearchHit =
                searchQuery.trim().length > 0 && matchedColSet.has(col.name);

              return (
                <li
                  key={col.name}
                  className="group/col flex items-center justify-between gap-2 rounded px-1.5 py-1 text-[11px] transition-colors hover:bg-[#1B212B]/60"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleInsertId(col.name, colInsertKey)}
                      title={`Insert "${col.name}" into SQL Editor`}
                      className={`flex min-w-0 items-center gap-1 truncate font-mono transition-colors hover:text-[#D4A359] ${
                        isSearchHit ? 'text-[#E6EDF3] font-medium' : 'text-[#C9D1D9]'
                      }`}
                    >
                      <span className="truncate">{col.name}</span>
                      {insertedKey === colInsertKey && (
                        <Check
                          className="h-3 w-3 shrink-0 text-[#3FB950]"
                          strokeWidth={2}
                        />
                      )}
                    </button>

                    {col.isPrimaryKey && (
                      <span
                        title="Primary Key"
                        className="shrink-0 font-mono text-[10px] font-semibold tracking-tight text-[#D4A359]"
                      >
                        PK
                      </span>
                    )}

                    {col.foreignKey && (
                      <button
                        type="button"
                        onClick={() =>
                          handleJumpToTable(col.foreignKey!.targetTable, schemaName)
                        }
                        title={`Foreign Key → ${col.foreignKey.targetTable}.${col.foreignKey.targetColumn} (click to jump)`}
                        aria-label={`Foreign key ${qualifiedName}.${col.name} to ${col.foreignKey.targetTable}.${col.foreignKey.targetColumn}`}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-px font-mono text-[10px] font-medium text-[#68B5C4] transition-colors hover:bg-[#68B5C4]/15 hover:text-[#9AD6E2]"
                      >
                        <span>FK</span>
                      </button>
                    )}
                  </div>

                  <span className="shrink-0 font-mono text-[10px] text-[#656E78]">
                    {formatShortSqlType(col.type)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#13171D]">
      {/* Compact Header Controls: Search + ER View / Field Manual Toggles */}
      <div className="shrink-0 space-y-2 border-b border-[#222831] px-3 py-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#656E78]"
            strokeWidth={1.6}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isMultiSchema
                ? 'Filter schemas, tables, columns...'
                : 'Filter tables or columns...'
            }
            aria-label="Filter tables or columns"
            className="w-full rounded border border-[#222831] bg-[#0B0D10] py-1.5 pr-7 pl-8 font-mono text-xs text-[#E6EDF3] placeholder-[#656E78] transition-colors focus:border-[#D4A359]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear schema filter"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[#656E78] transition-colors hover:text-[#E6EDF3]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.6} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenErView}
            title="Open Entity-Relationship diagram"
            className="flex items-center justify-center gap-1.5 rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-1.5 text-[11px] font-medium text-[#C9D1D9] whitespace-nowrap transition-colors duration-150 hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#D4A359]"
          >
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-[#8B949E]" strokeWidth={1.6} />
            <span>ER View</span>
          </button>

          <button
            type="button"
            onClick={onOpenFieldManual}
            title="Open Bureau SQL Field Manual (? or ⌘/)"
            className="flex items-center justify-center gap-1.5 rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-1.5 text-[11px] font-medium text-[#C9D1D9] whitespace-nowrap transition-colors duration-150 hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#D4A359]"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#8B949E]" strokeWidth={1.6} />
            <span>Field Manual</span>
          </button>
        </div>
      </div>

      {/* Table & Column Tree */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {isLoading && tables.length === 0 ? (
          <div className="px-4 py-8 text-center font-mono text-xs text-[#656E78]">
            Introspecting SQLite schema…
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[#656E78]">
            No tables or columns match “{searchQuery}”.
          </div>
        ) : !isMultiSchema ? (
          <div className="divide-y divide-[#222831]">
            {filteredResults.map((item) => renderTableSection(item))}
          </div>
        ) : (
          <div className="divide-y divide-[#222831]" data-testid="schema-multi-groups">
            {groupedNamespaces.map((group) => {
              const isGroupExpanded = searchQuery.trim()
                ? true
                : (expandedNamespaces[group.schemaName] ?? true);
              const isMain = group.schemaName === 'main';

              return (
                <div
                  key={group.schemaName}
                  data-testid={`schema-namespace-${group.schemaName}`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleNamespace(group.schemaName, isGroupExpanded)
                    }
                    aria-expanded={isGroupExpanded}
                    className="flex w-full items-center justify-between gap-2 bg-[#0F1319] px-2.5 py-2 text-left transition-colors hover:bg-[#171C24]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      {isGroupExpanded ? (
                        <ChevronDown
                          className="h-3 w-3 shrink-0 text-[#656E78]"
                          strokeWidth={1.8}
                        />
                      ) : (
                        <ChevronRight
                          className="h-3 w-3 shrink-0 text-[#656E78]"
                          strokeWidth={1.8}
                        />
                      )}
                      <span
                        className={`font-mono text-[10px] font-semibold tracking-[0.08em] uppercase ${
                          isMain ? 'text-[#D4A359]' : 'text-[#8B949E]'
                        }`}
                      >
                        {group.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {!isMain && (
                        <span className="font-mono text-[10px] text-[#656E78]">
                          {group.schemaName}.*
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-[#656E78] tabular-nums">
                        {group.items.length}
                      </span>
                    </div>
                  </button>

                  {isGroupExpanded && (
                    <div className="divide-y divide-[#222831]/70 border-t border-[#222831]/70">
                      {group.items.map((item) => renderTableSection(item))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
