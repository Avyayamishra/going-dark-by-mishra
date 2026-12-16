import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownLeft,
  Lightbulb,
  X,
} from 'lucide-react';
import type {
  CaseHintTopic,
  HintTier,
  HintUsageSummary,
} from '../../types/hints';
import { HINT_TIER_WEIGHTS } from '../../utils/hintUtils';

interface HintDrawerProps {
  isOpen: boolean;
  escapeDisabled?: boolean;
  caseId: string;
  topics: readonly CaseHintTopic[];
  getRevealedTiers: (topicId: string) => HintTier[];
  summary: HintUsageSummary;
  onRevealNextTier: (topicId: string) => HintTier | null;
  onInsertSql: (sql: string) => void;
  onClose: () => void;
}

const NEXT_TIER_BUTTON_LABEL: Record<HintTier, string> = {
  1: 'Reveal Investigative Nudge',
  2: 'Reveal Schema Hint',
  3: 'Reveal SQL Example',
};

const TIER_HEADER_META: Record<
  HintTier,
  { label: string; colorClass: string }
> = {
  1: { label: 'TIER 1 · NUDGE', colorClass: 'text-[#8B949E]' },
  2: { label: 'TIER 2 · SCHEMA', colorClass: 'text-[#D4A359]' },
  3: { label: 'TIER 3 · SQL EXAMPLE', colorClass: 'text-[#F85149]/90' },
};

export function HintDrawer({
  isOpen,
  escapeDisabled = false,
  caseId,
  topics,
  getRevealedTiers,
  summary,
  onRevealNextTier,
  onInsertSql,
  onClose,
}: HintDrawerProps) {
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>(
    {}
  );
  const [confirmTier3TopicId, setConfirmTier3TopicId] = useState<string | null>(
    null
  );
  const [copiedTopicId, setCopiedTopicId] = useState<string | null>(null);

  // Reset local expansion and Tier 3 confirmation when switching cases
  useEffect(() => {
    setExpandedTopics({});
    setConfirmTier3TopicId(null);
    setCopiedTopicId(null);
  }, [caseId]);

  // Escape closes HintDrawer cleanly when no modal is above it
  useEffect(() => {
    if (!isOpen || escapeDisabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, escapeDisabled, onClose]);

  const toggleTopic = useCallback((topicId: string) => {
    setExpandedTopics((prev) => ({
      ...prev,
      [topicId]: !prev[topicId],
    }));
    setConfirmTier3TopicId((prev) => (prev === topicId ? null : prev));
  }, []);

  const handleCopySql = useCallback(async (topicId: string, sql: string) => {
    try {
      await navigator.clipboard.writeText(sql);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = sql;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedTopicId(topicId);
    window.setTimeout(() => {
      setCopiedTopicId((current) => (current === topicId ? null : current));
    }, 1500);
  }, []);

  const tierBreakdownParts: string[] = [];
  if (summary.tier1Count > 0) tierBreakdownParts.push(`T1: ${summary.tier1Count}`);
  if (summary.tier2Count > 0) tierBreakdownParts.push(`T2: ${summary.tier2Count}`);
  if (summary.tier3Count > 0) tierBreakdownParts.push(`T3: ${summary.tier3Count}`);

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-x-0 top-12 bottom-0 z-20 bg-black/50 backdrop-blur-[1px] transition-opacity duration-150 min-[1101px]:hidden"
        />
      )}
      <aside
        aria-label="Case Hints"
        aria-hidden={!isOpen}
        data-testid="hint-drawer"
        data-open={isOpen ? 'true' : 'false'}
        className={`shrink-0 overflow-hidden bg-[#13171D] max-[1100px]:fixed max-[1100px]:top-12 max-[1100px]:right-0 max-[1100px]:bottom-0 max-[1100px]:z-30 max-[1100px]:w-80 max-[1100px]:max-w-[85vw] max-[1100px]:border-l max-[1100px]:border-[#222831] max-[1100px]:shadow-[-12px_0_32px_rgba(0,0,0,0.55)] max-[1100px]:transition-transform max-[1100px]:duration-150 max-[1100px]:ease-out min-[1101px]:relative min-[1101px]:z-20 min-[1101px]:transition-[width] min-[1101px]:duration-150 min-[1101px]:ease-out ${
          isOpen
            ? 'max-[1100px]:translate-x-0 min-[1101px]:w-80 min-[1101px]:border-l min-[1101px]:border-[#222831]'
            : 'pointer-events-none max-[1100px]:translate-x-full min-[1101px]:w-0 min-[1101px]:border-l-0'
        }`}
      >
        <div
          className={`flex h-full w-full min-[1101px]:w-80 flex-col transition-opacity duration-150 ${
            isOpen ? 'visible opacity-100' : 'invisible opacity-0'
          }`}
        >
        {/* Header */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#222831] px-3.5">
          <div className="flex items-center gap-2">
            <Lightbulb
              className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
              strokeWidth={1.7}
            />
            <span className="text-xs font-semibold text-[#E6EDF3]">
              Case Hints
            </span>
            <span className="font-mono text-[10px] text-[#656E78] tabular-nums">
              {topics.length} {topics.length === 1 ? 'lead' : 'leads'}
            </span>
          </div>

          <button
            type="button"
            tabIndex={isOpen ? 0 : -1}
            onClick={onClose}
            aria-label="Close case hints"
            title="Close (Esc)"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>

        {/* Scrollable Hint Topic List */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {topics.length === 0 ? (
            <div className="flex h-36 items-center justify-center px-4 text-center text-xs leading-relaxed text-[#656E78]">
              No hint topics available for this case archive.
            </div>
          ) : (
            <div className="divide-y divide-[#222831]">
              {topics.map((topic) => {
                const revealedTiers = getRevealedTiers(topic.id);
                const revealedSet = new Set<HintTier>(revealedTiers);
                const isExpanded = Boolean(expandedTopics[topic.id]);
                const nextTier: HintTier | null = !revealedSet.has(1)
                  ? 1
                  : !revealedSet.has(2)
                    ? 2
                    : !revealedSet.has(3)
                      ? 3
                      : null;
                const isConfirmingTier3 = confirmTier3TopicId === topic.id;

                return (
                  <section
                    key={topic.id}
                    data-testid={`hint-topic-${topic.id}`}
                    className="bg-[#13171D]"
                  >
                    {/* Accordion Header */}
                    <button
                      type="button"
                      tabIndex={isOpen ? 0 : -1}
                      aria-expanded={isExpanded}
                      onClick={() => toggleTopic(topic.id)}
                      data-testid={`hint-topic-toggle-${topic.id}`}
                      className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-[#171C23]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        {isExpanded ? (
                          <ChevronDown
                            className="h-3.5 w-3.5 shrink-0 text-[#656E78]"
                            strokeWidth={1.7}
                          />
                        ) : (
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-[#656E78]"
                            strokeWidth={1.7}
                          />
                        )}
                        <span className="truncate text-xs font-medium text-[#E6EDF3]">
                          {topic.title}
                        </span>
                      </div>

                      {/* 3-Pip Tier Progress Indicator */}
                      <div
                        className="flex shrink-0 items-center gap-1"
                        aria-label={`${revealedTiers.length} of 3 hint tiers revealed`}
                        title={`${revealedTiers.length}/3 tiers revealed`}
                      >
                        {([1, 2, 3] as const).map((tier) => (
                          <span
                            key={tier}
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full transition-colors ${
                              revealedSet.has(tier)
                                ? 'bg-[#D4A359]'
                                : 'bg-[#2E3642]'
                            }`}
                          />
                        ))}
                      </div>
                    </button>

                    {/* Expanded Progressive Tiers */}
                    {isExpanded && (
                      <div className="space-y-3 border-t border-[#222831]/70 bg-[#0F1318] px-3.5 py-3">
                        {revealedTiers.length === 0 && (
                          <p className="text-[11px] leading-relaxed text-[#656E78]">
                            Reveal hints step by step—starting with a gentle
                            investigative nudge before schema or SQL examples.
                          </p>
                        )}

                        {topic.tiers
                          .filter((tierItem) => revealedSet.has(tierItem.tier))
                          .map((tierItem) => {
                            const meta = TIER_HEADER_META[tierItem.tier];
                            return (
                              <div
                                key={tierItem.tier}
                                data-testid={`hint-revealed-${topic.id}-t${tierItem.tier}`}
                                className="space-y-1.5 border-b border-[#222831]/70 pb-3 last:border-b-0 last:pb-0"
                              >
                                <div
                                  className={`font-mono text-[10px] font-semibold tracking-[0.1em] ${meta.colorClass}`}
                                >
                                  {meta.label}
                                </div>

                                <p className="text-xs leading-relaxed text-[#C9D1D9]">
                                  {tierItem.text}
                                </p>

                                {tierItem.highlightTables &&
                                  tierItem.highlightTables.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5 font-mono text-[10px] text-[#D4A359]">
                                      {tierItem.highlightTables.map((tbl, idx) => (
                                        <span key={tbl}>
                                          {idx > 0 && (
                                            <span
                                              aria-hidden="true"
                                              className="mr-1.5 text-[#656E78]"
                                            >
                                              ·
                                            </span>
                                          )}
                                          {tbl}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                {tierItem.sqlExample && (
                                  <div className="mt-1.5 overflow-hidden rounded border border-[#222831] bg-[#0B0D10]">
                                    <div className="flex items-center justify-between border-b border-[#222831] px-2.5 py-1">
                                      <span className="font-mono text-[10px] text-[#656E78]">
                                        SQL Template
                                      </span>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleCopySql(
                                              topic.id,
                                              tierItem.sqlExample!
                                            )
                                          }
                                          data-testid={`hint-copy-sql-${topic.id}`}
                                          aria-label={`Copy SQL example for ${topic.title}`}
                                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
                                        >
                                          {copiedTopicId === topic.id ? (
                                            <>
                                              <Check
                                                className="h-2.5 w-2.5 text-[#3FB950]"
                                                strokeWidth={2}
                                              />
                                              <span className="text-[#3FB950]">
                                                Copied
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <Copy
                                                className="h-2.5 w-2.5"
                                                strokeWidth={1.7}
                                              />
                                              <span>Copy</span>
                                            </>
                                          )}
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() =>
                                            onInsertSql(tierItem.sqlExample!)
                                          }
                                          data-testid={`hint-insert-sql-${topic.id}`}
                                          aria-label={`Insert SQL example for ${topic.title} into editor`}
                                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#D4A359] transition-colors hover:bg-[#D4A359]/15"
                                        >
                                          <CornerDownLeft
                                            className="h-2.5 w-2.5"
                                            strokeWidth={1.8}
                                          />
                                          <span>Insert</span>
                                        </button>
                                      </div>
                                    </div>
                                    <pre className="overflow-x-auto p-2.5 font-mono text-[11px] leading-relaxed text-[#E6EDF3]">
                                      <code>{tierItem.sqlExample}</code>
                                    </pre>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                        {/* Next Locked Tier Reveal Control */}
                        {nextTier !== null ? (
                          nextTier === 3 && isConfirmingTier3 ? (
                            <div
                              data-testid={`hint-confirm-t3-${topic.id}`}
                              className="flex items-center justify-between gap-2 rounded border border-[#D4A359]/40 bg-[#0B0D10] px-2.5 py-2"
                            >
                              <span className="text-[11px] text-[#C9D1D9]">
                                Show SQL example?
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRevealNextTier(topic.id);
                                    setConfirmTier3TopicId(null);
                                  }}
                                  data-testid={`hint-confirm-t3-yes-${topic.id}`}
                                  className="rounded border border-[#D4A359]/50 bg-[#D4A359]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D4A359] transition-colors hover:bg-[#D4A359]/25"
                                >
                                  Confirm Reveal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmTier3TopicId(null)}
                                  className="rounded px-1.5 py-0.5 font-mono text-[10px] text-[#8B949E] transition-colors hover:text-[#E6EDF3]"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (nextTier === 3) {
                                  setConfirmTier3TopicId(topic.id);
                                } else {
                                  onRevealNextTier(topic.id);
                                }
                              }}
                              data-testid={`hint-reveal-btn-${topic.id}`}
                              className="flex w-full items-center justify-between gap-2 rounded border border-[#222831] bg-[#13171D] px-2.5 py-1.5 text-left text-[11px] font-medium text-[#C9D1D9] transition-colors duration-150 hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#E6EDF3]"
                            >
                              <span>{NEXT_TIER_BUTTON_LABEL[nextTier]}</span>
                              <span className="shrink-0 font-mono text-[10px] text-[#8B949E] tabular-nums">
                                -{HINT_TIER_WEIGHTS[nextTier]}
                              </span>
                            </button>
                          )
                        ) : (
                          <p className="font-mono text-[10px] text-[#656E78]">
                            All 3 tiers revealed for this lead.
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* Quiet 1-Line Monospace Footer */}
        <footer
          data-testid="hint-drawer-footer"
          className="shrink-0 border-t border-[#222831] bg-[#0E1116] px-3.5 py-2.5 font-mono text-[11px] text-[#8B949E] tabular-nums"
        >
          {summary.cleanSolve ? (
            <span>
              Hints used: <span className="text-[#E6EDF3]">0</span> ·{' '}
              <span className="text-[#3FB950]">Clean solve intact</span>
            </span>
          ) : (
            <span>
              Hints used:{' '}
              <span className="text-[#D4A359]">{summary.totalRevealed}</span>{' '}
              <span className="text-[#656E78]">
                ({tierBreakdownParts.join(', ')})
              </span>
            </span>
          )}
        </footer>
      </div>
      </aside>
    </>
  );
}
