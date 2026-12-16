import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Pin,
} from 'lucide-react';
import type { FriendlySqlError } from '../../engine/types';
import type { CellValue } from '../../types/workspace';
import {
  type TableSortState,
  cycleSortState,
  sortRowsByColumn,
} from '../../utils/tableSort';

export interface PinCellPayload {
  sourceQuery: string;
  columns: string[];
  row: Record<string, unknown>;
  cellColumn: string;
  cellValue: unknown;
}

export interface ResultsTableProps {
  columns: string[];
  rows: Record<string, CellValue>[];
  sourceQuery: string;
  isReady?: boolean;
  isRunning?: boolean;
  error?: FriendlySqlError | null;
  resetSortKey?: string | number;
  isRowPinned: (columns: readonly string[], row: Record<string, unknown>) => boolean;
  onTogglePin: (input: {
    sourceQuery: string;
    columns: string[];
    row: Record<string, unknown>;
  }) => void;
  isCellPinned?: (
    columns: readonly string[],
    row: Record<string, unknown>,
    cellColumn: string
  ) => boolean;
  onTogglePinCell?: (input: PinCellPayload) => boolean | void;
  emptyMessage?: string;
  tableAriaLabel?: string;
}

export const ResultsTable = memo(function ResultsTable({
  columns,
  rows,
  sourceQuery,
  isReady = true,
  isRunning = false,
  error = null,
  resetSortKey,
  isRowPinned,
  onTogglePin,
  isCellPinned,
  onTogglePinCell,
  emptyMessage,
  tableAriaLabel = 'Query results table',
}: ResultsTableProps) {
  const [sort, setSort] = useState<TableSortState | null>(null);
  const [showRawError, setShowRawError] = useState(false);
  const [flashedCellKey, setFlashedCellKey] = useState<string | null>(null);
  const [pinNotice, setPinNotice] = useState<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  // Reset sort whenever a new query result set arrives
  useEffect(() => {
    setSort(null);
  }, [resetSortKey]);

  // Collapse raw SQLite error details on new error
  useEffect(() => {
    setShowRawError(false);
  }, [error]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const sortedRows = useMemo(
    () => sortRowsByColumn(rows, sort, (row, col) => row[col]),
    [rows, sort]
  );

  const handleHeaderClick = (column: string) => {
    setSort((prev) => cycleSortState(prev, column));
  };

  const triggerCellPin = (
    row: Record<string, CellValue>,
    col: string,
    cellKey: string
  ) => {
    if (!onTogglePinCell) return;
    const result = onTogglePinCell({
      sourceQuery,
      columns,
      row,
      cellColumn: col,
      cellValue: row[col] ?? null,
    });
    setFlashedCellKey(cellKey);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedCellKey(null);
    }, 850);

    const statusText =
      result === false
        ? `Unpinned cell · ${col}`
        : `Pinned cell · ${col}`;
    setPinNotice(statusText);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setPinNotice(null);
    }, 1600);
  };

  if (error) {
    return (
      <div className="flex min-h-0 flex-1 items-start overflow-y-auto bg-[#0B0D10] p-5">
        <div
          role="alert"
          data-testid="sql-error-banner"
          className="w-full max-w-2xl rounded border border-[#F85149]/30 bg-[#13171D] p-4 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#F85149]"
              strokeWidth={1.6}
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[#F85149]">{error.title}</p>
              <p className="mt-1 leading-relaxed text-[#E6EDF3]">{error.message}</p>
              {error.hint && (
                <p className="mt-2 text-[11px] leading-relaxed text-[#8B949E]">
                  {error.hint}
                </p>
              )}

              {error.rawError && (
                <div className="mt-3 border-t border-[#222831] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowRawError((prev) => !prev)}
                    aria-expanded={showRawError}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#656E78] transition-colors hover:text-[#8B949E]"
                  >
                    {showRawError ? (
                      <ChevronDown className="h-3 w-3" strokeWidth={1.6} />
                    ) : (
                      <ChevronRight className="h-3 w-3" strokeWidth={1.6} />
                    )}
                    <span>
                      {showRawError
                        ? 'Hide raw SQLite error'
                        : 'Inspect raw SQLite error'}
                    </span>
                  </button>

                  {showRawError && (
                    <pre className="mt-2 overflow-x-auto rounded border border-[#222831] bg-[#0B0D10] p-2.5 font-mono text-[11px] leading-relaxed text-[#8B949E]">
                      {error.rawError}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isReady && rows.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-[#0B0D10] p-6 font-mono text-xs text-[#656E78]">
        Initializing read-only SQLite archive…
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-[#0B0D10] p-6 text-center text-xs text-[#656E78]">
        {isRunning
          ? 'Executing query…'
          : emptyMessage ?? 'Query succeeded with 0 matching rows.'}
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B0D10]">
      <div className="min-h-0 flex-1 overflow-auto">
        <table
          aria-label={tableAriaLabel}
          className="w-full border-collapse text-left font-mono text-xs tabular-nums"
        >
          <thead className="sticky top-0 z-10 bg-[#13171D]">
            <tr className="border-b border-[#222831]">
              <th
                scope="col"
                className="sticky left-0 z-20 h-9 w-10 border-r border-[#222831]/80 bg-[#13171D] px-2 text-center font-medium text-[#656E78]"
              >
                <span className="sr-only">Pin to Evidence Board</span>
              </th>
            {columns.map((col) => {
              const isSorted = sort?.column === col;
              const ariaSort = isSorted
                ? sort.direction === 'asc'
                  ? 'ascending'
                  : 'descending'
                : 'none';

              return (
                <th
                  key={col}
                  scope="col"
                  aria-sort={ariaSort}
                  className="h-9 whitespace-nowrap px-3.5 font-medium text-[#8B949E]"
                >
                  <button
                    type="button"
                    onClick={() => handleHeaderClick(col)}
                    className={`inline-flex items-center gap-1 whitespace-nowrap transition-colors duration-150 hover:text-[#E6EDF3] ${
                      isSorted ? 'text-[#D4A359]' : 'text-[#8B949E]'
                    }`}
                  >
                    <span>{col}</span>
                    {isSorted &&
                      (sort.direction === 'asc' ? (
                        <ChevronUp
                          className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
                          strokeWidth={1.8}
                        />
                      ) : (
                        <ChevronDown
                          className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
                          strokeWidth={1.8}
                        />
                      ))}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-[#222831]/80">
          {sortedRows.map((row, rowIndex) => {
            const pinned = isRowPinned(columns, row);
            const firstCol = columns[0];
            const firstVal = firstCol ? row[firstCol] : rowIndex + 1;
            const rowLabel =
              firstVal !== null && firstVal !== undefined
                ? String(firstVal)
                : `#${rowIndex + 1}`;

            return (
              <tr
                key={`${rowIndex}-${rowLabel}`}
                className={`group h-9 transition-colors duration-150 ${
                  pinned
                    ? 'bg-[#D4A359]/[0.06] hover:bg-[#D4A359]/[0.09]'
                    : 'hover:bg-[#13171D]'
                }`}
              >
                <td
                  className={`sticky left-0 z-[2] whitespace-nowrap border-r border-[#222831]/80 px-2 py-1.5 text-center transition-colors duration-150 ${
                    pinned
                      ? 'bg-[#171513] group-hover:bg-[#1B1814]'
                      : 'bg-[#0B0D10] group-hover:bg-[#13171D]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onTogglePin({
                        sourceQuery,
                        columns,
                        row,
                      })
                    }
                    aria-pressed={pinned}
                    aria-label={
                      pinned
                        ? `Unpin row ${rowLabel} from Evidence Board`
                        : `Pin row ${rowLabel} to Evidence Board`
                    }
                    title={
                      pinned
                        ? 'Pinned to Evidence Board (click to unpin)'
                        : 'Pin to Evidence Board'
                    }
                    className={`inline-flex h-6 w-6 items-center justify-center rounded transition-all duration-150 ${
                      pinned
                        ? 'bg-[#D4A359]/15 text-[#D4A359]'
                        : 'text-[#656E78] opacity-20 hover:bg-[#1B212B] hover:text-[#E6EDF3] group-hover:opacity-100 focus-visible:opacity-100'
                    }`}
                  >
                    <Pin
                      className={`h-3.5 w-3.5 ${pinned ? 'gd-pin-pop fill-current' : ''}`}
                      strokeWidth={1.6}
                    />
                  </button>
                </td>

                {columns.map((col) => {
                  const val = row[col];
                  const isNumeric = typeof val === 'number';
                  const cellKey = `${rowIndex}:${col}`;
                  const cellPinned = Boolean(isCellPinned?.(columns, row, col));
                  const isFlashed = flashedCellKey === cellKey;
                  const cellValueLabel =
                    val === null || val === undefined ? 'NULL' : String(val);

                  return (
                    <td
                      key={col}
                      onClick={(e) => {
                        if (e.altKey && onTogglePinCell) {
                          e.preventDefault();
                          triggerCellPin(row, col, cellKey);
                        }
                      }}
                      title={
                        onTogglePinCell
                          ? cellPinned
                            ? `${col}: ${cellValueLabel} (Alt+Click to unpin cell)`
                            : `${col}: ${cellValueLabel} (Alt+Click to pin cell)`
                          : undefined
                      }
                      className={`group/cell relative whitespace-nowrap py-2 pl-3.5 pr-7 transition-colors duration-150 ${
                        isNumeric ? 'text-[#E6EDF3]' : 'text-[#C9D1D9]'
                      } ${
                        isFlashed
                          ? 'bg-[#D4A359]/18 ring-1 ring-inset ring-[#D4A359]/70'
                          : cellPinned
                            ? 'bg-[#D4A359]/[0.07] ring-1 ring-inset ring-[#D4A359]/30'
                            : ''
                      }`}
                    >
                      {val === null || val === undefined ? (
                        <span className="inline-block rounded border border-[#222831] bg-[#13171D] px-1.5 py-0.5 text-[10px] italic tracking-wide text-[#656E78]">
                          NULL
                        </span>
                      ) : (
                        <span>{String(val)}</span>
                      )}

                      {onTogglePinCell && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerCellPin(row, col, cellKey);
                          }}
                          aria-pressed={cellPinned}
                          aria-label={
                            cellPinned
                              ? `Unpin cell ${col} (${cellValueLabel}) from row ${rowLabel}`
                              : `Pin cell ${col} (${cellValueLabel}) from row ${rowLabel}`
                          }
                          title={
                            cellPinned
                              ? 'Unpin cell (or Alt+Click)'
                              : 'Pin cell to Evidence Board (or Alt+Click)'
                          }
                          className={`absolute top-1/2 right-1.5 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded transition-all duration-150 ${
                            cellPinned
                              ? 'text-[#D4A359] opacity-90 hover:bg-[#D4A359]/15'
                              : 'text-[#656E78] opacity-0 hover:bg-[#1B212B] hover:text-[#D4A359] group-hover/cell:opacity-100 focus-visible:opacity-100'
                          }`}
                        >
                          <Pin
                            className={`h-2.5 w-2.5 ${cellPinned ? 'fill-current' : ''}`}
                            strokeWidth={1.7}
                          />
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          </tbody>
        </table>
      </div>

      {pinNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute right-3 bottom-3 z-30 rounded border border-[#D4A359]/35 bg-[#13171D]/95 px-2.5 py-1 font-mono text-[11px] text-[#D4A359] backdrop-blur-sm"
        >
          {pinNotice}
        </div>
      )}
    </div>
  );
});
