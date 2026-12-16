import { useEffect, useRef, useState } from 'react';
import { Award, Check, CheckCircle2, Copy, FileCheck2, Flame, X } from 'lucide-react';
import {
  formatElapsedDuration,
  formatOrdinalAttempt,
} from '../../store/useCaseProgressStore';
import type {
  CaseAccusationConfig,
  CaseSolvedSnapshot,
} from '../../types/accusation';
import type { DetectiveRankProgress, ScoreGrade } from '../../types/scoring';
import { formatHintBreakdown } from '../../utils/hintUtils';
import { buildShareableResultCard } from '../../utils/shareCard';

export interface CaseDebriefModalProps {
  isOpen: boolean;
  config: CaseAccusationConfig;
  isMetaFinale?: boolean;
  isDaily?: boolean;
  isCommunity?: boolean;
  dailyDateKey?: string;
  detectiveRank?: DetectiveRankProgress;
  dailyStreak?: number;
  solvedAt?: number;
  snapshot?: CaseSolvedSnapshot;
  onClose: () => void;
  onNextCase?: () => void;
}

const GRADE_ACCENT: Record<ScoreGrade, string> = {
  S: 'border-[#3FB950]/45 bg-[#3FB950]/12 text-[#3FB950]',
  A: 'border-[#3FB950]/35 bg-[#3FB950]/10 text-[#3FB950]',
  B: 'border-[#D4A359]/45 bg-[#D4A359]/12 text-[#D4A359]',
  C: 'border-[#D4A359]/35 bg-[#D4A359]/10 text-[#D4A359]',
  D: 'border-[#2E3642] bg-[#13171D] text-[#8B949E]',
};

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatSolvedTimestamp(timestamp?: number): string {
  if (!timestamp) return '';
  try {
    const date = new Date(timestamp);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    }).format(date) + ' UTC';
  } catch {
    return '';
  }
}

export function CaseDebriefModal({
  isOpen,
  config,
  isMetaFinale = false,
  isDaily = false,
  isCommunity = false,
  dailyDateKey,
  detectiveRank,
  dailyStreak = 0,
  solvedAt,
  snapshot,
  onClose,
  onNextCase,
}: CaseDebriefModalProps) {
  const [copiedCard, setCopiedCard] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setCopiedCard(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const suspectOption = snapshot
    ? config.suspects.find((s) => s.id === snapshot.draft.suspectId)
    : undefined;
  const motiveOption = snapshot
    ? config.motives.find((m) => m.id === snapshot.draft.motiveId)
    : undefined;
  const methodOption = snapshot
    ? config.methods.find((m) => m.id === snapshot.draft.methodId)
    : undefined;

  const summaryParagraphs = config.debrief.summary
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const solvedLabel = formatSolvedTimestamp(solvedAt);
  const attemptsCount = snapshot?.attempts ?? 1;
  const isFirstTry = attemptsCount === 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-debrief-title"
      data-testid="case-debrief-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-[#222831] bg-[#13171D]">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#222831] px-5 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3FB950]/35 bg-[#3FB950]/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-[#3FB950] whitespace-nowrap">
              <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2} />
              <span>{isMetaFinale ? 'CAMPAIGN COMPLETE' : 'CASE CLOSED'}</span>
            </span>
            <span className="font-mono text-xs font-medium text-[#E6EDF3] whitespace-nowrap">
              {config.caseCode} / {config.caseTitle}
            </span>
            {solvedLabel && (
              <>
                <span aria-hidden="true" className="hidden text-[#2E3642] sm:inline">
                  ·
                </span>
                <span className="hidden font-mono text-[11px] text-[#8B949E] tabular-nums sm:inline">
                  {solvedLabel}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close case debrief"
            title="Close (Esc)"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </header>

        {/* Scrollable Debrief Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Case Resolution Summary */}
          <section className="space-y-2.5">
            <h2
              id="case-debrief-title"
              className="text-base font-semibold tracking-tight text-[#E6EDF3] text-balance"
            >
              {config.debrief.headline}
            </h2>

            <div className="space-y-2 text-xs leading-relaxed text-[#C9D1D9]">
              {summaryParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <div className="space-y-1 pt-0.5">
              <h3 className="text-xs font-semibold text-[#E6EDF3]">
                Key Findings
              </h3>
              <ul className="space-y-1 text-xs leading-relaxed text-[#8B949E]">
                {config.debrief.keyFindings.map((finding, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#3FB950]"
                    />
                    <span>{finding}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Efficiency Score & Detective Rank Breakdown */}
          {snapshot?.scoreBreakdown && (() => {
            const score = snapshot.scoreBreakdown;
            const displayRankTitle =
              snapshot.rankAfter ?? detectiveRank?.currentRank.title ?? 'Junior Analyst';
            return (
              <section
                aria-label="Efficiency Score Breakdown"
                data-testid="debrief-score-section"
                className="space-y-2.5 border-t border-[#222831] pt-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      data-testid="debrief-score-grade"
                      className={`inline-flex h-7 min-w-7 items-center justify-center rounded border px-2 font-mono text-xs font-bold ${GRADE_ACCENT[score.grade]}`}
                    >
                      {score.grade}
                    </span>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span
                          data-testid="debrief-total-score"
                          className="font-mono text-base font-semibold text-[#E6EDF3] tabular-nums"
                        >
                          {score.totalScore.toLocaleString('en-US')} pts
                        </span>
                        <span className="text-[11px] text-[#8B949E]">
                          Efficiency Score
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                    {isCommunity ? (
                      <span
                        data-testid="debrief-community-unranked"
                        className="text-[#8B949E]"
                      >
                        Community Case · Unranked
                      </span>
                    ) : (
                      <>
                        <span
                          data-testid="debrief-rank-label"
                          className="inline-flex items-center gap-1 text-[#C9D1D9]"
                        >
                          <Award
                            className="h-3.5 w-3.5 text-[#D4A359]"
                            strokeWidth={1.7}
                          />
                          <span>{displayRankTitle}</span>
                        </span>
                        {snapshot.rankedUp && (
                          <span
                            data-testid="debrief-rank-up-indicator"
                            className="text-[#3FB950]"
                          >
                            · Rank Up
                          </span>
                        )}
                      </>
                    )}
                    {isDaily && dailyStreak > 0 && (
                      <span
                        data-testid="debrief-daily-streak"
                        className="inline-flex items-center gap-1 text-[#D4A359]"
                      >
                        <span aria-hidden="true" className="text-[#2E3642]">
                          ·
                        </span>
                        <Flame className="h-3 w-3" strokeWidth={1.8} />
                        <span>Streak: {dailyStreak}d</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Compact 5-cell breakdown strip */}
                <dl className="grid grid-cols-5 divide-x divide-[#222831] rounded border border-[#222831] bg-[#0B0D10] font-mono text-[11px] tabular-nums">
                  <div className="px-2.5 py-2">
                    <dt className="text-[10px] text-[#656E78]">Base</dt>
                    <dd className="mt-0.5 text-[#E6EDF3]">{score.baseScore}</dd>
                  </div>
                  <div className="px-2.5 py-2">
                    <dt className="text-[10px] text-[#656E78]">Queries</dt>
                    <dd
                      className={`mt-0.5 ${
                        score.queryPenalty > 0 ? 'text-[#D4A359]' : 'text-[#8B949E]'
                      }`}
                    >
                      {score.queryPenalty > 0 ? `-${score.queryPenalty}` : '0'}
                    </dd>
                  </div>
                  <div className="px-2.5 py-2">
                    <dt className="text-[10px] text-[#656E78]">Hints</dt>
                    <dd
                      className={`mt-0.5 ${
                        score.hintPenalty > 0 ? 'text-[#D4A359]' : 'text-[#8B949E]'
                      }`}
                    >
                      {score.hintPenalty > 0 ? `-${score.hintPenalty}` : '0'}
                    </dd>
                  </div>
                  <div className="px-2.5 py-2">
                    <dt className="text-[10px] text-[#656E78]">Time</dt>
                    <dd
                      className={`mt-0.5 ${
                        score.timePenalty > 0 ? 'text-[#D4A359]' : 'text-[#8B949E]'
                      }`}
                    >
                      {score.timePenalty > 0 ? `-${score.timePenalty}` : '0'}
                    </dd>
                  </div>
                  <div className="px-2.5 py-2">
                    <dt className="text-[10px] text-[#656E78]">Attempts</dt>
                    <dd
                      className={`mt-0.5 ${
                        score.attemptPenalty > 0 ? 'text-[#F85149]' : 'text-[#8B949E]'
                      }`}
                    >
                      {score.attemptPenalty > 0 ? `-${score.attemptPenalty}` : '0'}
                    </dd>
                  </div>
                </dl>

                {/* Clean SQL Bonuses */}
                {score.bonuses.length > 0 && (
                  <div
                    data-testid="debrief-bonuses-list"
                    className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#8B949E]"
                  >
                    <span className="mr-0.5 text-[#656E78]">Clean SQL:</span>
                    {score.bonuses.map((bonus) => (
                      <span
                        key={bonus.id}
                        className="inline-flex items-center gap-1 rounded border border-[#222831] bg-[#0B0D10] px-1.5 py-0.5 whitespace-nowrap"
                      >
                        <span className="text-[#C9D1D9]">{bonus.label}</span>
                        <span className="text-[#3FB950] tabular-nums">
                          +{bonus.points}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            );
          })()}

          {/* Verified Dossier Strip */}
          {snapshot && (
            <section
              aria-label="Verified Accusation Dossier"
              className="space-y-2.5 border-t border-[#222831] pt-3.5"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#E6EDF3]">
                  <FileCheck2
                    className="h-3.5 w-3.5 text-[#3FB950]"
                    strokeWidth={1.7}
                  />
                  <span>Verified Dossier</span>
                </h3>
                <span className="font-mono text-[11px] text-[#3FB950]">
                  Verified against archive
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-3 rounded border border-[#222831] bg-[#0B0D10] p-3 sm:grid-cols-3">
                <div className="min-w-0 space-y-0.5">
                  <dt className="text-[11px] text-[#8B949E]">Suspect</dt>
                  <dd className="text-xs font-medium text-[#E6EDF3]">
                    {suspectOption?.label ?? snapshot.draft.suspectId}
                  </dd>
                  {suspectOption?.subtitle && (
                    <dd className="truncate font-mono text-[10px] text-[#656E78]">
                      {suspectOption.subtitle}
                    </dd>
                  )}
                </div>

                <div className="min-w-0 space-y-0.5">
                  <dt className="text-[11px] text-[#8B949E]">Motive</dt>
                  <dd className="text-xs font-medium text-[#E6EDF3]">
                    {motiveOption?.label ?? snapshot.draft.motiveId}
                  </dd>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <dt className="text-[11px] text-[#8B949E]">Method</dt>
                  <dd className="text-xs font-medium text-[#E6EDF3]">
                    {methodOption?.label ?? snapshot.draft.methodId}
                  </dd>
                </div>
              </dl>

              {snapshot.attachedEvidence.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#8B949E]">
                    Corroborating Evidence Attached
                  </p>
                  <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {snapshot.attachedEvidence.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2.5 rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[#E6EDF3]">
                            {item.title}
                          </div>
                          <div className="truncate font-mono text-[10px] text-[#8B949E]">
                            {item.preview}
                          </div>
                        </div>
                        <CheckCircle2
                          aria-label="Verified evidence"
                          className="h-3.5 w-3.5 shrink-0 text-[#3FB950]"
                          strokeWidth={1.8}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Minimal 5-Cell Monospace Investigation Metrics Strip (Always Visible Above Footer) */}
        {snapshot && (
          <section
            aria-label="Investigation Metrics"
            data-testid="debrief-metrics-strip"
            className="shrink-0 border-t border-[#222831] bg-[#0B0D10]"
          >
            <dl className="grid grid-cols-2 divide-x divide-y divide-[#222831] sm:grid-cols-[1fr_1fr_1fr_1.65fr_1fr] sm:divide-y-0">
              <div className="px-3.5 py-2.5">
                <dt className="text-[11px] text-[#8B949E]">Queries Run</dt>
                <dd
                  data-testid="metric-queries-run"
                  className="mt-0.5 font-mono text-sm font-semibold text-[#E6EDF3] tabular-nums"
                >
                  {snapshot.queriesRun}
                </dd>
              </div>

              <div className="px-3.5 py-2.5">
                <dt className="text-[11px] text-[#8B949E]">Evidence Pinned</dt>
                <dd
                  data-testid="metric-evidence-pinned"
                  className="mt-0.5 font-mono text-sm font-semibold text-[#E6EDF3] tabular-nums"
                >
                  {snapshot.evidencePinned}
                </dd>
              </div>

              <div className="px-3.5 py-2.5">
                <dt className="text-[11px] text-[#8B949E]">Attempts</dt>
                <dd
                  data-testid="metric-attempts"
                  className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                    isFirstTry ? 'text-[#3FB950]' : 'text-[#D4A359]'
                  }`}
                >
                  {formatOrdinalAttempt(snapshot.attempts)}
                </dd>
              </div>

              {(() => {
                const hintSummary = snapshot.hintSummary;
                const totalHints = hintSummary?.totalRevealed ?? 0;
                const isCleanHints = hintSummary ? hintSummary.cleanSolve : true;
                const breakdown = hintSummary
                  ? formatHintBreakdown(hintSummary)
                  : '';

                return (
                  <div
                    className="px-3.5 py-2.5"
                    title={
                      isCleanHints
                        ? 'Clean solve — no hints revealed'
                        : breakdown
                    }
                  >
                    <dt className="text-[11px] text-[#8B949E]">Hints Used</dt>
                    <dd
                      data-testid="metric-hints-used"
                      className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                        isCleanHints ? 'text-[#3FB950]' : 'text-[#D4A359]'
                      }`}
                    >
                      {totalHints}
                    </dd>
                    {!isCleanHints && breakdown && (
                      <dd
                        data-testid="metric-hints-breakdown"
                        className="mt-0.5 font-mono text-[10px] leading-snug text-[#656E78]"
                      >
                        {breakdown}
                      </dd>
                    )}
                  </div>
                );
              })()}

              <div className="px-3.5 py-2.5">
                <dt className="text-[11px] text-[#8B949E]">Time Elapsed</dt>
                <dd
                  data-testid="metric-elapsed"
                  className="mt-0.5 font-mono text-sm font-semibold text-[#E6EDF3] tabular-nums"
                >
                  {formatElapsedDuration(snapshot.elapsedMs)}
                </dd>
              </div>
            </dl>
          </section>
        )}

        {/* Footer Actions */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[#222831] bg-[#13171D] px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#222831] px-3.5 py-2 text-xs font-medium text-[#C9D1D9] whitespace-nowrap transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
            >
              Return to Workspace
            </button>

            {snapshot?.scoreBreakdown && (
              <button
                type="button"
                data-testid="copy-result-card-btn"
                onClick={async () => {
                  if (!snapshot.scoreBreakdown) return;
                  const cardText = buildShareableResultCard({
                    caseCode: config.caseCode,
                    isDaily,
                    dateKey: dailyDateKey,
                    rankTitle:
                      snapshot.rankAfter ??
                      detectiveRank?.currentRank.title ??
                      'Junior Analyst',
                    scoreBreakdown: snapshot.scoreBreakdown,
                    elapsedMs: snapshot.elapsedMs,
                    queriesRun: snapshot.queriesRun,
                    hintsUsed: snapshot.hintSummary?.totalRevealed ?? 0,
                    streakDays: isDaily ? dailyStreak : undefined,
                  });
                  const copied = await copyTextToClipboard(cardText);
                  if (copied) {
                    setCopiedCard(true);
                    if (copyTimerRef.current !== null) {
                      window.clearTimeout(copyTimerRef.current);
                    }
                    copyTimerRef.current = window.setTimeout(() => {
                      setCopiedCard(false);
                    }, 2000);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  copiedCard
                    ? 'border-[#3FB950]/45 bg-[#3FB950]/12 text-[#3FB950]'
                    : 'border-[#222831] bg-[#0B0D10] text-[#C9D1D9] hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
                }`}
              >
                {copiedCard ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                    <span>Copy Result Card</span>
                  </>
                )}
              </button>
            )}
          </div>

          {onNextCase ? (
            <button
              type="button"
              onClick={onNextCase}
              className="rounded bg-[#D4A359] px-4 py-2 text-xs font-semibold text-[#0B0D10] whitespace-nowrap transition-colors hover:bg-[#DFB16B]"
            >
              Next Case
            </button>
          ) : isMetaFinale ? (
            <span
              data-testid="debrief-campaign-complete"
              className="inline-flex items-center gap-1.5 rounded border border-[#3FB950]/35 bg-[#3FB950]/12 px-3.5 py-2 font-mono text-xs font-semibold text-[#3FB950] whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>Campaign Complete</span>
            </span>
          ) : isDaily ? (
            <span
              data-testid="debrief-daily-complete"
              className="inline-flex items-center gap-1.5 rounded border border-[#3FB950]/35 bg-[#3FB950]/12 px-3.5 py-2 font-mono text-xs font-semibold text-[#3FB950] whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>Daily Complete</span>
            </span>
          ) : isCommunity ? (
            <span
              data-testid="debrief-community-complete"
              className="inline-flex items-center gap-1.5 rounded border border-[#3FB950]/35 bg-[#3FB950]/12 px-3.5 py-2 font-mono text-xs font-semibold text-[#3FB950] whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>Community Case Complete</span>
            </span>
          ) : (
            <button
              type="button"
              disabled
              title="Additional cases are in development"
              className="rounded border border-[#222831] bg-[#0B0D10] px-4 py-2 text-xs font-medium text-[#656E78] whitespace-nowrap cursor-not-allowed"
            >
              More Cases Coming Soon
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
