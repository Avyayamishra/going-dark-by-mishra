import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  CornerDownLeft,
  Search,
  X,
} from 'lucide-react';
import {
  MANUAL_TIER_TABS,
  type ManualTier,
  type ManualTierFilter,
  SQL_FIELD_MANUAL_ENTRIES,
  filterFieldManualEntries,
} from '../../data/sqlFieldManual';

interface SqlFieldManualModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSql: (sql: string) => void;
}

function getTierTextColor(tier: ManualTier): string {
  switch (tier) {
    case 'rookie':
      return 'text-[#8B949E]';
    case 'detective':
      return 'text-[#68B5C4]';
    case 'master':
      return 'text-[#D4A359]';
    case 'field-notes':
      return 'text-[#E39B62]';
  }
}

export function SqlFieldManualModal({
  isOpen,
  onClose,
  onInsertSql,
}: SqlFieldManualModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTier, setSelectedTier] = useState<ManualTierFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  const filteredEntries = useMemo(
    () =>
      filterFieldManualEntries(SQL_FIELD_MANUAL_ENTRIES, searchQuery, selectedTier),
    [searchQuery, selectedTier]
  );

  // Auto-focus search bar on modal open & close cleanly on Escape
  useEffect(() => {
    if (!isOpen) return;

    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const handleCopy = async (id: string, sql: string) => {
    try {
      await navigator.clipboard.writeText(sql);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
    setCopiedId(id);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
    }, 1200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bureau SQL Field Manual"
      data-testid="sql-field-manual-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px] sm:p-6"
    >
      <div className="flex h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-md border border-[#222831] bg-[#0E1116] shadow-2xl">
        {/* Header */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[#222831] bg-[#13171D] px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <BookOpen
              className="h-4 w-4 shrink-0 text-[#D4A359]"
              strokeWidth={1.6}
            />
            <h2 className="text-sm font-semibold text-[#E6EDF3] whitespace-nowrap">
              SQL Field Manual
            </h2>
            <span aria-hidden="true" className="text-[#222831]">
              ·
            </span>
            <span className="hidden truncate text-xs text-[#8B949E] sm:inline">
              Bureau SQLite Reference
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close SQL Field Manual"
            title="Close (Esc)"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </header>

        {/* Search & Tier Filter Controls */}
        <div className="shrink-0 space-y-2.5 border-b border-[#222831] bg-[#13171D]/60 px-5 py-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#656E78]"
              strokeWidth={1.6}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search clauses, functions, or traps (e.g. JOIN, COALESCE, window, datetime)..."
              aria-label="Search SQL Field Manual"
              className="w-full rounded border border-[#222831] bg-[#0B0D10] py-2 pr-8 pl-9 font-mono text-xs text-[#E6EDF3] placeholder-[#656E78] transition-colors focus:border-[#D4A359]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear manual search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#656E78] hover:text-[#E6EDF3]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Filter Field Manual by investigative tier"
              className="flex flex-wrap items-center gap-1"
            >
              {MANUAL_TIER_TABS.map((tab) => {
                const active = selectedTier === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedTier(tab.id)}
                    className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? 'bg-[#1B212B] text-[#D4A359]'
                        : 'text-[#8B949E] hover:bg-[#1B212B]/60 hover:text-[#E6EDF3]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="font-mono text-[11px] text-[#656E78] tabular-nums whitespace-nowrap">
              {filteredEntries.length}{' '}
              {filteredEntries.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </div>

        {/* Entries List */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#0E1116]">
          {filteredEntries.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2 px-6 text-center">
              <p className="text-xs text-[#8B949E]">
                No reference entries match “{searchQuery}”.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedTier('all');
                  searchInputRef.current?.focus();
                }}
                className="text-xs font-medium text-[#D4A359] hover:underline"
              >
                Reset search & filter
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#222831]">
              {filteredEntries.map((entry) => {
                const isCopied = copiedId === entry.id;
                return (
                  <article
                    key={entry.id}
                    data-testid={`manual-entry-${entry.id}`}
                    className="px-5 py-4"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-2.5">
                        <h3 className="text-[13px] font-semibold text-[#E6EDF3]">
                          {entry.title}
                        </h3>
                        <span
                          className={`shrink-0 font-mono text-[10px] font-medium tracking-wider ${getTierTextColor(
                            entry.tier
                          )}`}
                        >
                          {entry.tierLabel}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopy(entry.id, entry.sql)}
                          aria-label={`Copy ${entry.title} example`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#8B949E] whitespace-nowrap transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
                        >
                          {isCopied ? (
                            <>
                              <Check
                                className="h-3 w-3 text-[#3FB950]"
                                strokeWidth={1.8}
                              />
                              <span className="text-[#3FB950]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" strokeWidth={1.6} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onInsertSql(entry.sql);
                            onClose();
                          }}
                          aria-label={`Insert ${entry.title} into SQL Editor`}
                          className="inline-flex items-center gap-1 rounded border border-[#D4A359]/35 bg-[#D4A359]/10 px-2 py-1 text-[11px] font-medium text-[#D4A359] whitespace-nowrap transition-colors hover:bg-[#D4A359]/20"
                        >
                          <CornerDownLeft className="h-3 w-3" strokeWidth={1.7} />
                          <span>Insert</span>
                        </button>
                      </div>
                    </div>

                    <p className="mb-2.5 text-xs leading-relaxed text-[#8B949E]">
                      {entry.summary}
                    </p>

                    <pre className="overflow-x-auto rounded border border-[#222831] bg-[#0B0D10] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[#DCE7F5]">
                      {entry.sql}
                    </pre>

                    {entry.watchOut && (
                      <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-[#C99B57]">
                        <AlertTriangle
                          className="mt-0.5 h-3 w-3 shrink-0"
                          strokeWidth={1.6}
                        />
                        <span>
                          <strong className="font-medium text-[#D4A359]">Watch out:</strong>{' '}
                          {entry.watchOut}
                        </span>
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
