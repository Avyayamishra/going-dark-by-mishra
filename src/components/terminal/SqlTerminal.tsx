import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject, PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertCircle,
  Eraser,
  History,
  Lightbulb,
  Loader2,
  Play,
  Star,
} from 'lucide-react';
import type {
  FriendlySqlError,
  SqliteQueryResult,
  TableSchema,
} from '../../engine/types';
import type {
  QueryHistoryItem,
  SavedQueryBookmark,
} from '../../store/queryHistoryLogic';
import { clampSplitPercent } from '../../utils/workspaceState';
import { HistoryDrawer, type HistoryDrawerTab } from './HistoryDrawer';
import {
  type CompareSnapshot,
  ResultCompareView,
} from './ResultCompareView';
import { SqlEditor, type SqlEditorHandle } from './SqlEditor';

interface SqlTerminalProps {
  sql: string;
  onSqlChange: (value: string) => void;
  schema: TableSchema[];
  editorHandleRef?: MutableRefObject<SqlEditorHandle | null>;
  onRunQuery: () => void;
  onClearQuery: () => void;
  activeQuery: string;
  activeResult: SqliteQueryResult | null;
  sourceTable: string;
  resultSequence: number;
  isReady: boolean;
  isRunning: boolean;
  error: FriendlySqlError | null;
  splitPercent: number;
  onSplitPercentChange: (percent: number) => void;
  // History, Hints & Bookmarks
  history: QueryHistoryItem[];
  bookmarks: SavedQueryBookmark[];
  historyOpen?: boolean;
  onHistoryOpenChange?: (open: boolean) => void;
  hintsOpen?: boolean;
  hintsUsedCount?: number;
  onToggleHintsDrawer?: () => void;
  escapeDisabled?: boolean;
  isBookmarked: (sql: string) => boolean;
  onToggleBookmark: (sql: string) => void;
  onSaveBookmarkShortcut: (sql: string) => void;
  onRenameBookmark: (bookmarkId: string, label: string) => void;
  onDeleteBookmark: (bookmarkId: string) => void;
  // Compare Snapshot
  snapshot: CompareSnapshot | null;
  snapshotSequence: number;
  compareMode: boolean;
  onToggleCompareMode: () => void;
  onHoldSnapshot: () => void;
  onClearSnapshot: () => void;
  onLoadAsCompareSnapshot: (sql: string, label?: string) => void;
  // Evidence pinning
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

export function SqlTerminal({
  sql,
  onSqlChange,
  schema,
  editorHandleRef,
  onRunQuery,
  onClearQuery,
  activeQuery,
  activeResult,
  sourceTable,
  resultSequence,
  isReady,
  isRunning,
  error,
  splitPercent,
  onSplitPercentChange,
  history,
  bookmarks,
  historyOpen: controlledHistoryOpen,
  onHistoryOpenChange,
  hintsOpen = false,
  hintsUsedCount = 0,
  onToggleHintsDrawer,
  escapeDisabled = false,
  isBookmarked,
  onToggleBookmark,
  onSaveBookmarkShortcut,
  onRenameBookmark,
  onDeleteBookmark,
  snapshot,
  snapshotSequence,
  compareMode,
  onToggleCompareMode,
  onHoldSnapshot,
  onClearSnapshot,
  onLoadAsCompareSnapshot,
  isRowPinned,
  onTogglePin,
  isCellPinned,
  onTogglePinCell,
}: SqlTerminalProps) {
  const [uncontrolledHistoryOpen, setUncontrolledHistoryOpen] = useState(false);
  const historyOpen = controlledHistoryOpen ?? uncontrolledHistoryOpen;
  const setHistoryOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved =
        typeof next === 'function' ? next(historyOpen) : next;
      if (onHistoryOpenChange) {
        onHistoryOpenChange(resolved);
      } else {
        setUncontrolledHistoryOpen(resolved);
      }
    },
    [historyOpen, onHistoryOpenChange]
  );
  const [historyTab, setHistoryTab] = useState<HistoryDrawerTab>('history');
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const [bookmarkFeedback, setBookmarkFeedback] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const activeSqlStarred = isBookmarked(sql);

  const triggerBookmarkFeedback = useCallback(() => {
    setBookmarkFeedback(true);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setBookmarkFeedback(false);
    }, 1500);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const handleBookmarkShortcut = useCallback(() => {
    if (!sql.trim()) return;
    onSaveBookmarkShortcut(sql);
    triggerBookmarkFeedback();
  }, [onSaveBookmarkShortcut, sql, triggerBookmarkFeedback]);

  const handleToggleActiveBookmark = useCallback(() => {
    if (!sql.trim()) return;
    const wasStarred = isBookmarked(sql);
    onToggleBookmark(sql);
    if (!wasStarred) {
      triggerBookmarkFeedback();
    }
  }, [isBookmarked, onToggleBookmark, sql, triggerBookmarkFeedback]);

  // Escape closes History Drawer when no modal is above it
  useEffect(() => {
    if (!historyOpen || escapeDisabled) return;
    const onEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setHistoryOpen(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [historyOpen, escapeDisabled, setHistoryOpen]);

  // Resizable 1px horizontal divider between SQL Editor and Results Pane
  const handleStartSplitResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResizingSplit(true);

    const onMove = (moveEvent: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      // Exclude the 40px top action bar when computing split ratio
      const availableHeight = rect.height - 40;
      if (availableHeight <= 0) return;
      const pct = ((moveEvent.clientY - (rect.top + 40)) / availableHeight) * 100;
      onSplitPercentChange(clampSplitPercent(pct));
    };

    const onUp = () => {
      setIsResizingSplit(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={containerRef}
      className="@container relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[#0B0D10]"
    >
      {/* Minimal Terminal Action Bar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#222831] bg-[#13171D] px-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden text-xs">
          <span className="shrink-0 font-medium text-[#E6EDF3] whitespace-nowrap">
            SQL Terminal
          </span>
          {bookmarkFeedback ? (
            <>
              <span aria-hidden="true" className="shrink-0 text-[#222831]">
                |
              </span>
              <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11px] text-[#D4A359]">
                <Star className="h-3 w-3 shrink-0 fill-current" strokeWidth={1.6} />
                <span className="truncate">Query saved</span>
              </span>
            </>
          ) : !isReady && !error ? (
            <>
              <span aria-hidden="true" className="shrink-0 text-[#222831]">
                |
              </span>
              <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11px] text-[#8B949E]">
                <Loader2
                  className="h-3.5 w-3.5 shrink-0 animate-spin text-[#D4A359]"
                  strokeWidth={1.6}
                />
                <span className="truncate">Loading archive…</span>
              </span>
            </>
          ) : isRunning ? (
            <>
              <span aria-hidden="true" className="shrink-0 text-[#222831]">
                |
              </span>
              <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11px] text-[#D4A359]">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={1.6} />
                <span className="truncate">Running query…</span>
              </span>
            </>
          ) : error ? (
            <>
              <span aria-hidden="true" className="shrink-0 text-[#222831]">
                |
              </span>
              <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11px] text-[#F85149]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                <span className="truncate">{error.title}</span>
              </span>
            </>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            aria-expanded={historyOpen}
            aria-label="History"
            title="Query history & saved bookmarks"
            className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
              historyOpen
                ? 'bg-[#1B212B] text-[#D4A359]'
                : 'text-[#8B949E] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span className="hidden @[520px]:inline">History</span>
          </button>

          {onToggleHintsDrawer && (
            <button
              type="button"
              onClick={onToggleHintsDrawer}
              aria-pressed={hintsOpen}
              aria-label={hintsOpen ? 'Close Case Hints' : 'Open Case Hints'}
              title="Progressive case hints"
              data-testid="terminal-hints-toggle"
              className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                hintsOpen
                  ? 'bg-[#1B212B] text-[#D4A359]'
                  : 'text-[#8B949E] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
              <span className="hidden @[520px]:inline">Hints</span>
              {hintsUsedCount > 0 && (
                <span
                  data-testid="terminal-hints-count"
                  className="font-mono text-[10px] text-[#8B949E] tabular-nums"
                >
                  {hintsUsedCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClearQuery}
            aria-label="Clear"
            title="Clear SQL editor"
            className="flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-[#8B949E] whitespace-nowrap transition-colors duration-150 hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <Eraser className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span className="hidden @[580px]:inline">Clear</span>
          </button>

          <button
            type="button"
            onClick={handleToggleActiveBookmark}
            disabled={!sql.trim()}
            aria-pressed={activeSqlStarred}
            aria-label={
              activeSqlStarred ? 'Remove current query bookmark' : 'Bookmark current query'
            }
            title={
              activeSqlStarred
                ? 'Bookmarked (click to unstar · ⌘S / Ctrl+S)'
                : 'Bookmark current query (⌘S / Ctrl+S)'
            }
            className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
              activeSqlStarred
                ? 'bg-[#D4A359]/14 text-[#D4A359] hover:bg-[#D4A359]/22'
                : 'text-[#8B949E] hover:bg-[#1B212B] hover:text-[#D4A359]'
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${activeSqlStarred ? 'fill-current' : ''}`}
              strokeWidth={1.6}
            />
          </button>

          <button
            type="button"
            onClick={onRunQuery}
            disabled={!isReady || isRunning}
            title="Run query (⌘↵ / Ctrl+Enter)"
            className="ml-0.5 flex items-center gap-1.5 rounded border border-[#D4A359]/40 bg-[#D4A359]/12 px-2.5 py-1 text-xs font-medium text-[#D4A359] whitespace-nowrap transition-colors duration-150 hover:bg-[#D4A359]/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRunning ? (
              <Loader2 className="h-3 w-3 shrink-0 animate-spin" strokeWidth={1.8} />
            ) : (
              <Play className="h-3 w-3 shrink-0 fill-current" strokeWidth={1.6} />
            )}
            <span>{isRunning ? 'Running' : 'Run Query'}</span>
            <kbd className="hidden font-mono text-[10px] text-[#D4A359]/75 @[600px]:inline">
              ⌘↵
            </kbd>
          </button>
        </div>
      </div>

      {/* Main Vertical Split: CodeMirror Editor (Top) + Results/Compare Pane (Bottom) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <section
          aria-label="SQL Editor"
          style={{ height: `${splitPercent}%` }}
          className="min-h-0 shrink-0 overflow-hidden"
        >
          <SqlEditor
            value={sql}
            onChange={onSqlChange}
            schema={schema}
            editorHandleRef={editorHandleRef}
            onRunQuery={() => {
              if (isReady && !isRunning) {
                onRunQuery();
              }
            }}
            onBookmarkQuery={handleBookmarkShortcut}
          />
        </section>

        {/* Crisp 1px Resizable Horizontal Split Divider */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize SQL editor and results pane"
          onPointerDown={handleStartSplitResize}
          className={`group relative h-px shrink-0 cursor-row-resize bg-[#222831] transition-colors ${
            isResizingSplit ? 'bg-[#D4A359]' : 'hover:bg-[#D4A359]/60'
          }`}
        >
          <div className="absolute inset-x-0 -top-1.5 -bottom-1.5" />
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <ResultCompareView
            activeResult={activeResult}
            activeQuery={activeQuery}
            sourceTable={sourceTable}
            resultSequence={resultSequence}
            isReady={isReady}
            isRunning={isRunning}
            error={error}
            snapshot={snapshot}
            snapshotSequence={snapshotSequence}
            compareMode={compareMode}
            onToggleCompareMode={onToggleCompareMode}
            onHoldSnapshot={onHoldSnapshot}
            onClearSnapshot={onClearSnapshot}
            isRowPinned={isRowPinned}
            onTogglePin={onTogglePin}
            isCellPinned={isCellPinned}
            onTogglePinCell={onTogglePinCell}
          />
        </div>
      </div>

      {/* Collapsible Right-Side Query History & Bookmarks Drawer */}
      <HistoryDrawer
        isOpen={historyOpen}
        activeTab={historyTab}
        onSelectTab={setHistoryTab}
        onClose={() => setHistoryOpen(false)}
        history={history}
        bookmarks={bookmarks}
        isBookmarked={isBookmarked}
        onLoadQuery={(selectedSql) => {
          onSqlChange(selectedSql);
        }}
        onToggleBookmark={onToggleBookmark}
        onLoadAsCompareSnapshot={(selectedSql, label) => {
          onLoadAsCompareSnapshot(selectedSql, label);
          setHistoryOpen(false);
        }}
        onRenameBookmark={onRenameBookmark}
        onDeleteBookmark={onDeleteBookmark}
      />
    </div>
  );
}
