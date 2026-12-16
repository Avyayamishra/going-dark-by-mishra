import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  Database,
  KeyRound,
  Link2,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BuilderColumn,
  BuilderTable,
  SqlColumnType,
} from '../../types/communityCase';
import {
  MAX_ROWS_PER_TABLE,
  MAX_TABLES,
  MAX_TOTAL_ROWS,
  ensureUniqueIdentifier,
  importTableFromText,
  sanitizeSqlIdentifier,
  validateTableGuardrails,
} from '../../utils/tableImporter';

interface TableUploadStepProps {
  tables: BuilderTable[];
  onChangeTables: (nextTables: BuilderTable[]) => void;
  onLoadStarterTemplate: () => void;
}

const COLUMN_TYPES: readonly SqlColumnType[] = ['INTEGER', 'REAL', 'TEXT'];

export function TableUploadStep({
  tables,
  onChangeTables,
  onLoadStarterTemplate,
}: TableUploadStepProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'error' | 'warning';
    message: string;
  } | null>(null);
  const [expandedPreviewIds, setExpandedPreviewIds] = useState<Record<string, boolean>>({});

  const totalRows = tables.reduce((sum, t) => sum + t.rows.length, 0);
  const guardrailCheck = validateTableGuardrails(tables);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFeedback(null);

    const nextTables = [...tables];
    const warnings: string[] = [];
    const errors: string[] = [];

    for (const file of Array.from(fileList)) {
      if (nextTables.length >= MAX_TABLES) {
        errors.push(`Maximum ${MAX_TABLES} tables allowed per community case.`);
        break;
      }

      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.csv') && !lower.endsWith('.json')) {
        errors.push(`"${file.name}" is not a .csv or .json file.`);
        continue;
      }

      const usedNames = new Set(nextTables.map((t) => t.name));
      const usedRows = nextTables.reduce((sum, t) => sum + t.rows.length, 0);
      const remaining = Math.max(0, MAX_TOTAL_ROWS - usedRows);

      try {
        const text = await file.text();
        const outcome = importTableFromText(text, file.name, usedNames, remaining);
        if (outcome.ok) {
          nextTables.push(outcome.table);
          if (outcome.warnings.length > 0) {
            warnings.push(`${outcome.table.name}: ${outcome.warnings.join(' ')}`);
          }
        } else {
          errors.push(`${file.name}: ${outcome.error}`);
        }
      } catch {
        errors.push(`Could not read "${file.name}".`);
      }
    }

    if (nextTables.length !== tables.length) {
      onChangeTables(nextTables);
    }

    if (errors.length > 0) {
      setFeedback({ kind: 'error', message: errors.join(' ') });
    } else if (warnings.length > 0) {
      setFeedback({ kind: 'warning', message: warnings.join(' ') });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleRenameTable = (tableId: string, rawValue: string) => {
    const others = new Set(
      tables.filter((t) => t.id !== tableId).map((t) => t.name)
    );
    const sanitized = ensureUniqueIdentifier(
      sanitizeSqlIdentifier(rawValue, 'table'),
      others
    );
    const oldTable = tables.find((t) => t.id === tableId);
    const oldName = oldTable?.name;

    const updated = tables.map((table) => {
      if (table.id === tableId) {
        return { ...table, name: sanitized };
      }
      // Keep existing FK references synced when a parent table is renamed
      if (oldName && oldName !== sanitized) {
        return {
          ...table,
          columns: table.columns.map((col) =>
            col.foreignKey?.targetTable === oldName
              ? {
                  ...col,
                  foreignKey: {
                    ...col.foreignKey,
                    targetTable: sanitized,
                  },
                }
              : col
          ),
        };
      }
      return table;
    });

    onChangeTables(updated);
  };

  const handleRemoveTable = (tableId: string) => {
    const removed = tables.find((t) => t.id === tableId);
    const remaining = tables
      .filter((t) => t.id !== tableId)
      .map((table) => ({
        ...table,
        columns: table.columns.map((col) =>
          removed && col.foreignKey?.targetTable === removed.name
            ? { ...col, foreignKey: undefined }
            : col
        ),
      }));
    onChangeTables(remaining);
  };

  const handleUpdateColumn = (
    tableId: string,
    colIndex: number,
    patch: Partial<BuilderColumn>
  ) => {
    onChangeTables(
      tables.map((table) => {
        if (table.id !== tableId) return table;
        const nextCols = table.columns.map((col, idx) =>
          idx === colIndex ? { ...col, ...patch } : col
        );
        return { ...table, columns: nextCols };
      })
    );
  };

  const getForeignKeyTargets = (currentTableId: string) => {
    const targets: Array<{ value: string; label: string }> = [];
    for (const table of tables) {
      if (table.id === currentTableId) continue;
      for (const col of table.columns) {
        const value = `${table.name}.${col.name}`;
        targets.push({
          value,
          label: `${table.name}.${col.name}${col.isPrimaryKey ? ' (PK)' : ''}`,
        });
      }
    }
    return targets;
  };

  return (
    <div className="space-y-5">
      {/* Header & Starter Action */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[#E6EDF3]">
            Case Database Tables
          </h3>
          <p className="mt-0.5 text-xs text-[#8B949E]">
            Upload CSV or JSON arrays. Identifiers are sanitized to snake_case and types inferred automatically.
          </p>
        </div>

        <button
          type="button"
          onClick={onLoadStarterTemplate}
          data-testid="builder-load-starter-btn"
          className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#D4A359]/40 bg-[#D4A359]/10 px-3 py-1.5 text-xs font-medium text-[#D4A359] whitespace-nowrap transition-colors hover:bg-[#D4A359]/20"
        >
          <Database className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
          <span>Load Starter Template</span>
        </button>
      </div>

      {/* Drag-and-Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        data-testid="builder-table-dropzone"
        className={`flex flex-col items-center justify-center rounded border border-dashed px-6 py-6 text-center transition-colors ${
          isDragging
            ? 'border-[#D4A359] bg-[#D4A359]/8'
            : 'border-[#2E3642] bg-[#0B0D10] hover:border-[#3D4654]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          multiple
          onChange={handleFileChange}
          aria-label="Upload CSV or JSON table files"
          data-testid="builder-table-file-input"
          className="hidden"
        />
        <Upload
          className="h-5 w-5 text-[#8B949E]"
          strokeWidth={1.6}
        />
        <p className="mt-2 text-xs font-medium text-[#E6EDF3]">
          Drop .csv or .json files here, or browse from disk
        </p>
        <p className="mt-1 font-mono text-[11px] text-[#656E78] tabular-nums">
          Limits: up to {MAX_ROWS_PER_TABLE} rows/table · {totalRows}/{MAX_TOTAL_ROWS} total rows · {tables.length}/{MAX_TABLES} tables
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 rounded border border-[#222831] bg-[#13171D] px-3.5 py-1.5 text-xs font-medium text-[#E6EDF3] transition-colors hover:border-[#2E3642] hover:bg-[#1B212B]"
        >
          Choose CSV / JSON Files
        </button>
      </div>

      {/* Inline Feedback / Guardrail Banner */}
      {feedback && (
        <div
          role="alert"
          data-testid="builder-table-feedback"
          className={`flex items-start gap-2 rounded border px-3 py-2.5 text-xs ${
            feedback.kind === 'error'
              ? 'border-[#F85149]/40 bg-[#F85149]/10 text-[#F85149]'
              : 'border-[#D4A359]/40 bg-[#D4A359]/10 text-[#D4A359]'
          }`}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
          <span>{feedback.message}</span>
        </div>
      )}

      {tables.length > 0 && !guardrailCheck.ok && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded border border-[#F85149]/40 bg-[#F85149]/10 px-3 py-2.5 text-xs text-[#F85149]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
          <span>{guardrailCheck.errors.join(' ')}</span>
        </div>
      )}

      {/* Uploaded Tables List */}
      {tables.length === 0 ? (
        <div className="rounded border border-[#222831] bg-[#0E1116] px-4 py-6 text-center text-xs text-[#8B949E]">
          No tables added yet. Upload a CSV or JSON file, or click{' '}
          <span className="text-[#D4A359]">Load Starter Template</span> to inspect a working 2-table investigation.
        </div>
      ) : (
        <div className="space-y-4">
          {tables.map((table) => {
            const fkTargets = getForeignKeyTargets(table.id);
            const showPreview = expandedPreviewIds[table.id] ?? true;
            const previewRows = table.rows.slice(0, 5);

            return (
              <section
                key={table.id}
                data-testid={`builder-table-card-${table.name}`}
                className="overflow-hidden rounded border border-[#222831] bg-[#0B0D10]"
              >
                {/* Table Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222831] bg-[#13171D] px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Table2
                      className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
                      strokeWidth={1.7}
                    />
                    <label htmlFor={`table-name-${table.id}`} className="sr-only">
                      SQLite table name for {table.sourceFileName}
                    </label>
                    <input
                      id={`table-name-${table.id}`}
                      type="text"
                      defaultValue={table.name}
                      key={`${table.id}-${table.name}`}
                      onBlur={(e) => handleRenameTable(table.id, e.target.value)}
                      aria-label={`Table name ${table.name}`}
                      className="w-44 rounded border border-[#222831] bg-[#0B0D10] px-2 py-1 font-mono text-xs font-medium text-[#E6EDF3] focus:border-[#D4A359] focus:outline-none"
                    />
                    <span className="font-mono text-[11px] text-[#8B949E] tabular-nums whitespace-nowrap">
                      {table.rows.length} rows · {table.columns.length} cols
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPreviewIds((prev) => ({
                          ...prev,
                          [table.id]: !showPreview,
                        }))
                      }
                      className="rounded px-2 py-1 text-[11px] text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
                    >
                      {showPreview ? 'Hide Preview' : 'Show Preview'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveTable(table.id)}
                      aria-label={`Remove table ${table.name}`}
                      title={`Remove table ${table.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#F85149]/15 hover:text-[#F85149]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                    </button>
                  </div>
                </div>

                {/* Column Schema Editor */}
                <div className="divide-y divide-[#222831]/70 px-4 py-2">
                  <div className="grid grid-cols-[minmax(120px,1.2fr)_110px_64px_minmax(150px,1.4fr)] items-center gap-2 pb-1.5 text-[11px] text-[#656E78]">
                    <span>Column</span>
                    <span>Type</span>
                    <span>Primary</span>
                    <span>Foreign Key</span>
                  </div>

                  {table.columns.map((col, colIdx) => {
                    const fkValue = col.foreignKey
                      ? `${col.foreignKey.targetTable}.${col.foreignKey.targetColumn}`
                      : '';

                    return (
                      <div
                        key={col.name}
                        className="grid grid-cols-[minmax(120px,1.2fr)_110px_64px_minmax(150px,1.4fr)] items-center gap-2 py-1.5"
                      >
                        <span className="truncate font-mono text-xs text-[#E6EDF3]">
                          {col.name}
                        </span>

                        <select
                          aria-label={`Type for ${table.name}.${col.name}`}
                          value={col.type}
                          onChange={(e) =>
                            handleUpdateColumn(table.id, colIdx, {
                              type: e.target.value as SqlColumnType,
                            })
                          }
                          className="rounded border border-[#222831] bg-[#13171D] px-2 py-1 font-mono text-[11px] text-[#C9D1D9] focus:border-[#D4A359] focus:outline-none"
                        >
                          {COLUMN_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          aria-pressed={col.isPrimaryKey}
                          aria-label={`Toggle primary key for ${table.name}.${col.name}`}
                          onClick={() =>
                            handleUpdateColumn(table.id, colIdx, {
                              isPrimaryKey: !col.isPrimaryKey,
                            })
                          }
                          className={`inline-flex items-center justify-center gap-1 rounded border px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
                            col.isPrimaryKey
                              ? 'border-[#D4A359]/50 bg-[#D4A359]/15 text-[#D4A359]'
                              : 'border-[#222831] bg-[#13171D] text-[#656E78] hover:text-[#C9D1D9]'
                          }`}
                        >
                          <KeyRound className="h-3 w-3" strokeWidth={1.7} />
                          <span>PK</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <Link2
                            className={`h-3 w-3 shrink-0 ${
                              fkValue ? 'text-[#3FB950]' : 'text-[#484F58]'
                            }`}
                            strokeWidth={1.7}
                          />
                          <select
                            aria-label={`Foreign key for ${table.name}.${col.name}`}
                            value={fkValue}
                            disabled={fkTargets.length === 0}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) {
                                handleUpdateColumn(table.id, colIdx, {
                                  foreignKey: undefined,
                                });
                              } else {
                                const [targetTable, targetColumn] = val.split('.');
                                handleUpdateColumn(table.id, colIdx, {
                                  foreignKey: { targetTable, targetColumn },
                                });
                              }
                            }}
                            className="min-w-0 flex-1 rounded border border-[#222831] bg-[#13171D] px-2 py-1 font-mono text-[11px] text-[#C9D1D9] focus:border-[#D4A359] focus:outline-none disabled:opacity-50"
                          >
                            <option value="">None</option>
                            {fkTargets.map((target) => (
                              <option key={target.value} value={target.value}>
                                {target.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 5-Row Monospace Preview */}
                {showPreview && previewRows.length > 0 && (
                  <div className="border-t border-[#222831] bg-[#0E1116]">
                    <div className="flex items-center justify-between px-4 py-1.5 text-[11px] text-[#656E78]">
                      <span>Data preview (first {previewRows.length} rows)</span>
                      <span className="font-mono tabular-nums">
                        Showing {previewRows.length} of {table.rows.length}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse font-mono text-[11px]">
                        <thead>
                          <tr className="border-y border-[#222831] bg-[#13171D] text-left text-[#8B949E]">
                            {table.columns.map((col) => (
                              <th
                                key={col.name}
                                className="px-3 py-1.5 font-medium whitespace-nowrap"
                              >
                                {col.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#222831]/60">
                          {previewRows.map((row, rIdx) => (
                            <tr key={rIdx} className="text-[#C9D1D9]">
                              {table.columns.map((col) => {
                                const val = row[col.name];
                                return (
                                  <td
                                    key={col.name}
                                    className="max-w-[200px] truncate px-3 py-1.5 whitespace-nowrap tabular-nums"
                                  >
                                    {val === null || val === undefined ? (
                                      <span className="italic text-[#656E78]">NULL</span>
                                    ) : (
                                      String(val)
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
