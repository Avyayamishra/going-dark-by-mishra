import { memo } from 'react';
import { BookmarkCheck, Columns2, RefreshCw, X } from 'lucide-react';
import type { FriendlySqlError, SqliteQueryResult } from '../../engine/types';
import type { CellValue } from '../../types/workspace';
import { ResultsTable } from './ResultsTable';

export interface CompareSnapshot {
  sql: string;
  label?: string;
  columns: string[];
  rows: Record<string, CellValue>[];
  rowCount: number;
  executionTimeMs: number;
  truncated?: boolean;
  rowCap?: number;
  capturedAt: number;
}

interface ResultCompareViewProps {
  activeResult: SqliteQueryResult | null;
  activeQuery: string;
  sourceTable: string;
  resultSequence: number;
  isReady: boolean;
  isRunning: boolean;
  error: FriendlySqlError | null;
  snapshot: CompareSnapshot | null;
  snapshotSequence: number;
  compareMode: boolean;
  onToggleCompareMode: () => void;
  onHoldSnapshot: () => void;
  onClearSnapshot: () => void;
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
  onTogglePinCell?: (input: {
    sourceQuery: string;
    columns: string[];
    row: Record<string, unknown>;
    cellColumn: string;
    cellValue: unknown;
  }) => boolean | void;
}

function summarizeSql(sql: string, label?: string): string {
  if (label && label.trim()) return label.trim();
  const singleLine = sql.replace(/\s+/g, ' ').trim();
  return singleLine || 'Untitled query';
}

export const ResultCompareView = memo(function ResultCompareView({
  activeResult,
  activeQuery,
  sourceTable,
  resultSequence,
  isReady,
  isRunning,
  error,
  snapshot,
  snapshotSequence,
  compareMode,
  onToggleCompareMode,
  onHoldSnapshot,
  onClearSnapshot,
  isRowPinned,
  onTogglePin,
  isCellPinned,
  onTogglePinCell,
}: ResultCompareViewProps) {
  const columns = activeResult?.columns ?? [];
  const rows = activeResult?.rows ?? [];
  const rowCount = activeResult?.rowCount ?? 0;
  const executionMs = activeResult?.executionTimeMs ?? 0;
  const truncated = activeResult?.truncated ?? false;
  const rowCap = activeResult?.rowCap ?? 500;
  const canCaptureSnapshot = Boolean(activeResult && !error);

  return (
    <section
      aria-label="Query results"
      className="@container flex h-full min-h-0 flex-col bg-[#0B0D10]"
    >
      {/* Results Pane Header */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#222831] bg-[#13171D] px-3.5 text-xs">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden text-[#8B949E]">
          <span className="shrink-0 font-medium text-[#E6EDF3] whitespace-nowrap">
            Results
          </span>
          {!error && sourceTable && sourceTable !== 'none' && (
            <>
              <span aria-hidden="true" className="shrink-0">
                ·
              </span>
              <span className="truncate font-mono text-[11px] text-[#8B949E]">
                {sourceTable}
              </span>
            </>
          )}
          {!error && truncated && (
            <>
              <span aria-hidden="true" className="shrink-0">
                ·
              </span>
              <span
                data-testid="truncation-badge"
                className="shrink-0 font-mono text-[11px] text-[#D4A359] whitespace-nowrap"
              >
                Capped at {rowCap} rows
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          {!error && isReady && (
            <span className="hidden font-mono text-[11px] text-[#8B949E] tabular-nums @[460px]:inline">
              {rowCount} {rowCount === 1 ? 'row' : 'rows'} · {executionMs} ms
            </span>
          )}

          <span
            aria-hidden="true"
            className="hidden h-3.5 w-px bg-[#222831] @[460px]:inline-block"
          />

          <button
            type="button"
            onClick={onHoldSnapshot}
            disabled={!canCaptureSnapshot}
            aria-label={snapshot ? 'Update Snapshot A' : 'Hold Snapshot'}
            title="Capture current result as Compare Snapshot A"
            className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
              snapshot
                ? 'bg-[#D4A359]/12 text-[#D4A359] hover:bg-[#D4A359]/20'
                : 'text-[#8B949E] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
            }`}
          >
            <BookmarkCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span className="hidden @[520px]:inline">
              {snapshot ? 'Update Snapshot' : 'Hold Snapshot'}
            </span>
            <span className="inline @[520px]:hidden">Snapshot</span>
          </button>

          <button
            type="button"
            onClick={onToggleCompareMode}
            aria-pressed={compareMode}
            aria-label={
              compareMode
                ? 'Exit side-by-side result comparison'
                : 'Compare results side by side'
            }
            title={
              compareMode
                ? 'Exit side-by-side comparison'
                : 'Compare Snapshot A against active results'
            }
            className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 ${
              compareMode
                ? 'bg-[#1B212B] text-[#D4A359]'
                : 'text-[#8B949E] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span>Compare</span>
          </button>
        </div>
      </div>

      {/* Body: Single View or 50/50 Side-by-Side Comparison */}
      {!compareMode ? (
        <ResultsTable
          columns={columns}
          rows={rows}
          sourceQuery={activeQuery}
          isReady={isReady}
          isRunning={isRunning}
          error={error}
          resetSortKey={resultSequence}
          isRowPinned={isRowPinned}
          onTogglePin={onTogglePin}
          isCellPinned={isCellPinned}
          onTogglePinCell={onTogglePinCell}
          tableAriaLabel="Active query results"
        />
      ) : (
        <div
          data-testid="result-compare-split"
          className="flex min-h-0 flex-1 overflow-hidden"
        >
          {/* Left Pane: Snapshot A */}
          <div
            data-testid="compare-pane-a"
            className="flex min-h-0 w-1/2 min-w-0 flex-col border-r border-[#222831] bg-[#0B0D10]"
          >
            <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[#222831] bg-[#0E1116] px-3 text-[11px]">
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 font-medium text-[#D4A359] whitespace-nowrap">
                  Snapshot A
                </span>
                {snapshot && (
                  <>
                    <span aria-hidden="true" className="text-[#222831]">
                      ·
                    </span>
                    <span
                      title={snapshot.sql}
                      className="truncate font-mono text-[#8B949E]"
                    >
                      {summarizeSql(snapshot.sql, snapshot.label)}
                    </span>
                  </>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {snapshot && (
                  <span className="mr-1 font-mono text-[10px] text-[#656E78] tabular-nums whitespace-nowrap">
                    {snapshot.rowCount} {snapshot.rowCount === 1 ? 'row' : 'rows'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onHoldSnapshot}
                  disabled={!canCaptureSnapshot}
                  title="Replace Snapshot A with current active result"
                  aria-label="Replace Snapshot A with current result"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#8B949E] whitespace-nowrap transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3 shrink-0" strokeWidth={1.6} />
                  <span className="hidden xl:inline">Replace</span>
                </button>
                {snapshot && (
                  <button
                    type="button"
                    onClick={onClearSnapshot}
                    title="Clear Snapshot A"
                    aria-label="Clear Snapshot A"
                    className="inline-flex h-5 w-5 items-center justify-center rounded text-[#656E78] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
                  >
                    <X className="h-3 w-3" strokeWidth={1.6} />
                  </button>
                )}
              </div>
            </div>

            {!snapshot ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
                <p className="max-w-xs text-xs leading-relaxed text-[#8B949E]">
                  Run a query and click &apos;Hold Snapshot&apos;—or pick one from History—to
                  compare side by side.
                </p>
                {canCaptureSnapshot && (
                  <button
                    type="button"
                    onClick={onHoldSnapshot}
                    className="rounded border border-[#D4A359]/35 bg-[#D4A359]/10 px-3 py-1.5 text-xs font-medium text-[#D4A359] whitespace-nowrap transition-colors hover:bg-[#D4A359]/20"
                  >
                    Hold Current Result
                  </button>
                )}
              </div>
            ) : (
              <ResultsTable
                columns={snapshot.columns}
                rows={snapshot.rows}
                sourceQuery={snapshot.sql}
                resetSortKey={snapshotSequence}
                isRowPinned={isRowPinned}
                onTogglePin={onTogglePin}
                isCellPinned={isCellPinned}
                onTogglePinCell={onTogglePinCell}
                tableAriaLabel="Snapshot A comparison table"
              />
            )}
          </div>

          {/* Right Pane: Active Result B */}
          <div
            data-testid="compare-pane-b"
            className="flex min-h-0 w-1/2 min-w-0 flex-col bg-[#0B0D10]"
          >
            <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[#222831] bg-[#0E1116] px-3 text-[11px]">
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 font-medium text-[#E6EDF3] whitespace-nowrap">
                  Active Result B
                </span>
                <span aria-hidden="true" className="text-[#222831]">
                  ·
                </span>
                <span
                  title={activeQuery}
                  className="truncate font-mono text-[#8B949E]"
                >
                  {summarizeSql(activeQuery)}
                </span>
              </div>

              {!error && isReady && (
                <span className="shrink-0 font-mono text-[10px] text-[#656E78] tabular-nums whitespace-nowrap">
                  {rowCount} {rowCount === 1 ? 'row' : 'rows'} · {executionMs} ms
                </span>
              )}
            </div>

            <ResultsTable
              columns={columns}
              rows={rows}
              sourceQuery={activeQuery}
              isReady={isReady}
              isRunning={isRunning}
              error={error}
              resetSortKey={resultSequence}
              isRowPinned={isRowPinned}
              onTogglePin={onTogglePin}
              isCellPinned={isCellPinned}
              onTogglePinCell={onTogglePinCell}
              tableAriaLabel="Active Result B comparison table"
            />
          </div>
        </div>
      )}
    </section>
  );
});
