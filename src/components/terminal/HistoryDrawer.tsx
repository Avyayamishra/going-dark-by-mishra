import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  Columns2,
  CornerDownLeft,
  Pencil,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  type QueryHistoryItem,
  type SavedQueryBookmark,
  formatRelativeTime,
} from '../../store/queryHistoryLogic';

export type HistoryDrawerTab = 'history' | 'saved';

interface HistoryDrawerProps {
  isOpen: boolean;
  activeTab: HistoryDrawerTab;
  onSelectTab: (tab: HistoryDrawerTab) => void;
  onClose: () => void;
  history: QueryHistoryItem[];
  bookmarks: SavedQueryBookmark[];
  isBookmarked: (sql: string) => boolean;
  onLoadQuery: (sql: string) => void;
  onToggleBookmark: (sql: string) => void;
  onLoadAsCompareSnapshot: (sql: string, label?: string) => void;
  onRenameBookmark: (bookmarkId: string, label: string) => void;
  onDeleteBookmark: (bookmarkId: string) => void;
}

export function HistoryDrawer({
  isOpen,
  activeTab,
  onSelectTab,
  onClose,
  history,
  bookmarks,
  isBookmarked,
  onLoadQuery,
  onToggleBookmark,
  onLoadAsCompareSnapshot,
  onRenameBookmark,
  onDeleteBookmark,
}: HistoryDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const editInputRef = useRef<HTMLInputElement>(null);

  // Refresh relative timestamps gently while drawer is open
  useEffect(() => {
    if (!isOpen) return;
    setNowTick(Date.now());
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  if (!isOpen) return null;

  const startEditing = (bookmark: SavedQueryBookmark) => {
    setEditingId(bookmark.id);
    setDraftLabel(bookmark.label);
  };

  const commitEdit = (bookmarkId: string) => {
    onRenameBookmark(bookmarkId, draftLabel);
    setEditingId(null);
  };

  const handleEditKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
    bookmarkId: string
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit(bookmarkId);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setEditingId(null);
    }
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-x-0 top-12 bottom-0 z-20 bg-black/45 backdrop-blur-[1px] transition-opacity duration-150 min-[1101px]:hidden"
      />
      <aside
        aria-label="Query history and saved bookmarks"
        data-testid="history-drawer"
        className="gd-modal-enter absolute top-10 right-0 bottom-0 z-30 flex w-80 max-w-[88vw] flex-col border-l border-[#222831] bg-[#13171D] shadow-[-12px_0_32px_rgba(0,0,0,0.45)] max-[1100px]:fixed max-[1100px]:top-12"
      >
      {/* Compact Two-Tab Header */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#222831] px-3">
        <div role="tablist" aria-label="Query log tabs" className="flex items-center gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => onSelectTab('history')}
            className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
              activeTab === 'history'
                ? 'bg-[#1B212B] text-[#E6EDF3]'
                : 'text-[#8B949E] hover:text-[#E6EDF3]'
            }`}
          >
            History
            {history.length > 0 && (
              <span className="ml-1.5 font-mono text-[10px] text-[#656E78] tabular-nums">
                {history.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saved'}
            onClick={() => onSelectTab('saved')}
            className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
              activeTab === 'saved'
                ? 'bg-[#1B212B] text-[#D4A359]'
                : 'text-[#8B949E] hover:text-[#E6EDF3]'
            }`}
          >
            Saved
            {bookmarks.length > 0 && (
              <span className="ml-1.5 font-mono text-[10px] text-[#656E78] tabular-nums">
                {bookmarks.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close history drawer"
          title="Close (Esc)"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>
      </div>

      {/* Tab Content */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'history' ? (
          history.length === 0 ? (
            <div className="flex h-40 items-center justify-center px-5 text-center text-xs leading-relaxed text-[#656E78]">
              Executed queries will appear here automatically.
            </div>
          ) : (
            <ul className="divide-y divide-[#222831]" role="list">
              {history.map((entry) => {
                const starred = isBookmarked(entry.sql);
                return (
                  <li
                    key={entry.id}
                    className="group relative transition-colors duration-150 hover:bg-[#1B212B]/70"
                  >
                    <div className="px-3.5 py-2.5">
                      {/* Meta Row: Status + Relative Time + Hover Actions */}
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-[#8B949E] tabular-nums">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              entry.status === 'success'
                                ? 'bg-[#3FB950]'
                                : 'bg-[#F85149]'
                            }`}
                          />
                          {entry.status === 'success' ? (
                            <span className="text-[#8B949E]">
                              {entry.rowCount ?? 0}{' '}
                              {entry.rowCount === 1 ? 'row' : 'rows'}
                            </span>
                          ) : (
                            <span className="truncate text-[#F85149]">
                              {entry.errorTitle || 'Error'}
                            </span>
                          )}
                          <span aria-hidden="true" className="text-[#48505A]">
                            ·
                          </span>
                          <span className="shrink-0 text-[#656E78]">
                            {formatRelativeTime(entry.executedAt, nowTick)}
                          </span>
                        </div>

                        {/* Hover-only Icon Actions */}
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => onLoadQuery(entry.sql)}
                            aria-label="Load query into editor"
                            title="Load into editor"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#222831] hover:text-[#E6EDF3]"
                          >
                            <CornerDownLeft className="h-3 w-3" strokeWidth={1.7} />
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleBookmark(entry.sql)}
                            aria-pressed={starred}
                            aria-label={
                              starred
                                ? 'Remove query bookmark'
                                : 'Bookmark this query'
                            }
                            title={starred ? 'Remove bookmark' : 'Bookmark query'}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors hover:bg-[#222831] ${
                              starred
                                ? 'text-[#D4A359]'
                                : 'text-[#8B949E] hover:text-[#D4A359]'
                            }`}
                          >
                            <Star
                              className={`h-3 w-3 ${starred ? 'fill-current' : ''}`}
                              strokeWidth={1.7}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onLoadAsCompareSnapshot(entry.sql)}
                            aria-label="Load as Compare Snapshot A"
                            title="Load as Compare Snapshot A"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#222831] hover:text-[#D4A359]"
                          >
                            <Columns2 className="h-3 w-3" strokeWidth={1.7} />
                          </button>
                        </div>
                      </div>

                      {/* Clickable 2-line Monospace SQL Preview */}
                      <button
                        type="button"
                        onClick={() => onLoadQuery(entry.sql)}
                        className="block w-full text-left"
                      >
                        <p className="line-clamp-2 font-mono text-[11px] leading-relaxed text-[#C9D1D9] group-hover:text-[#E6EDF3]">
                          {entry.sql}
                        </p>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : bookmarks.length === 0 ? (
          <div className="flex h-40 items-center justify-center px-5 text-center text-xs leading-relaxed text-[#656E78]">
            Star a query or press ⌘S / Ctrl+S in the editor to save key leads here.
          </div>
        ) : (
          <ul className="divide-y divide-[#222831]" role="list">
            {bookmarks.map((bookmark) => {
              const isEditing = editingId === bookmark.id;
              return (
                <li
                  key={bookmark.id}
                  className="group relative transition-colors duration-150 hover:bg-[#1B212B]/70"
                >
                  <div className="px-3.5 py-2.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      {isEditing ? (
                        <input
                          ref={editInputRef}
                          type="text"
                          value={draftLabel}
                          onChange={(e) => setDraftLabel(e.target.value)}
                          onBlur={() => commitEdit(bookmark.id)}
                          onKeyDown={(e) => handleEditKeyDown(e, bookmark.id)}
                          aria-label="Edit saved query label"
                          placeholder="Label this query..."
                          className="min-w-0 flex-1 rounded border border-[#D4A359]/60 bg-[#0B0D10] px-1.5 py-0.5 text-xs font-medium text-[#E6EDF3] focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditing(bookmark)}
                          title="Click to rename bookmark"
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-medium text-[#E6EDF3] hover:text-[#D4A359]"
                        >
                          <Star
                            className="h-3 w-3 shrink-0 fill-[#D4A359] text-[#D4A359]"
                            strokeWidth={1.6}
                          />
                          <span className="truncate">{bookmark.label}</span>
                          <Pencil
                            className="h-2.5 w-2.5 shrink-0 text-[#656E78] opacity-0 transition-opacity group-hover:opacity-100"
                            strokeWidth={1.6}
                          />
                        </button>
                      )}

                      {/* Hover-only Actions */}
                      {!isEditing && (
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => onLoadQuery(bookmark.sql)}
                            aria-label={`Load saved query ${bookmark.label}`}
                            title="Load into editor"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#222831] hover:text-[#E6EDF3]"
                          >
                            <CornerDownLeft className="h-3 w-3" strokeWidth={1.7} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onLoadAsCompareSnapshot(bookmark.sql, bookmark.label)
                            }
                            aria-label={`Load ${bookmark.label} as Compare Snapshot A`}
                            title="Load as Compare Snapshot A"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#222831] hover:text-[#D4A359]"
                          >
                            <Columns2 className="h-3 w-3" strokeWidth={1.7} />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteBookmark(bookmark.id)}
                            aria-label={`Delete bookmark ${bookmark.label}`}
                            title="Delete bookmark"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#222831] hover:text-[#F85149]"
                          >
                            <Trash2 className="h-3 w-3" strokeWidth={1.7} />
                          </button>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onLoadQuery(bookmark.sql)}
                      className="block w-full text-left"
                    >
                      <p className="line-clamp-2 font-mono text-[11px] leading-relaxed text-[#8B949E] group-hover:text-[#C9D1D9]">
                        {bookmark.sql}
                      </p>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      </aside>
    </>
  );
}
