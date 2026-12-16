import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  FolderOpen,
  Lock,
  Plus,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { getCasePrerequisites } from '../../cases/registry';
import type { CaseDefinition, CaseTier } from '../../types/case';
import type { DailySolveRecord, DetectiveRankProgress } from '../../types/scoring';

interface CaseSelectorModalProps {
  isOpen: boolean;
  cases: readonly CaseDefinition[];
  activeCaseId: string;
  activeCommunityCase?: CaseDefinition | null;
  unlockedCaseIds: readonly string[];
  solvedCaseIds: readonly string[];
  unlockedStageIdsByCase: Readonly<Record<string, string[]>>;
  detectiveRank?: DetectiveRankProgress;
  dailyStreak?: number;
  todayDailyCase?: CaseDefinition;
  todayDailyResult?: DailySolveRecord;
  bestScoresByCaseId?: Readonly<Record<string, number>>;
  onSelectCase: (caseId: string) => void;
  onResetCase: (caseId: string) => void;
  onOpenCaseBuilder: () => void;
  onImportCommunityJson: (jsonText: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

const TIER_LABELS: Record<CaseTier, string> = {
  rookie: 'ROOKIE',
  detective: 'DETECTIVE',
  master: 'MASTER',
  finale: 'FINALE',
};

const TIER_STYLES: Record<CaseTier, string> = {
  rookie: 'border-[#2E3642] text-[#8B949E]',
  detective: 'border-[#D4A359]/35 text-[#D4A359]',
  master: 'border-[#F85149]/35 text-[#F85149]',
  finale: 'border-[#D4A359]/55 bg-[#D4A359]/12 text-[#D4A359]',
};

function formatPrerequisiteRequirement(
  prereqIds: readonly string[],
  solvedSet: ReadonlySet<string>,
  caseCodeById: ReadonlyMap<string, string>
): string | null {
  if (prereqIds.length === 0) return null;
  if (prereqIds.length === 1) {
    const code = caseCodeById.get(prereqIds[0]) ?? 'previous case';
    return `Solve ${code} to unlock this archive`;
  }

  const solvedCount = prereqIds.filter((id) => solvedSet.has(id)).length;
  const codes = prereqIds.map((id) => caseCodeById.get(id) ?? id);
  const firstNum = codes[0]?.match(/(\d+)$/)?.[1];
  const lastNum = codes[codes.length - 1]?.match(/(\d+)$/)?.[1];
  const rangeLabel =
    firstNum && lastNum ? `Cases ${firstNum}–${lastNum}` : codes.join(', ');

  return `Solve ${rangeLabel} to unlock (${solvedCount}/${prereqIds.length})`;
}

export function CaseSelectorModal({
  isOpen,
  cases,
  activeCaseId,
  activeCommunityCase = null,
  unlockedCaseIds,
  solvedCaseIds,
  unlockedStageIdsByCase,
  detectiveRank,
  dailyStreak = 0,
  todayDailyCase,
  todayDailyResult,
  bestScoresByCaseId = {},
  onSelectCase,
  onResetCase,
  onOpenCaseBuilder,
  onImportCommunityJson,
  onClose,
}: CaseSelectorModalProps) {
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmResetId(null);
      setImportError(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);

    try {
      const text = await file.text();
      const result = onImportCommunityJson(text);
      if (result.ok) {
        onClose();
      } else {
        setImportError(
          result.error ?? 'Could not import this community case file.'
        );
      }
    } catch {
      setImportError('Failed to read the selected .goingdark.json file.');
    }
  };

  if (!isOpen) return null;

  const caseCodeById = new Map(cases.map((c) => [c.id, c.code]));
  const unlockedSet = new Set(unlockedCaseIds);
  const solvedSet = new Set(solvedCaseIds);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-selector-title"
      data-testid="case-selector-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D10]/80 px-4 py-6 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-md border border-[#222831] bg-[#13171D] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#222831] px-5 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#D4A359] uppercase">
              <FolderOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
              <span>Case Dossiers</span>
            </div>
            <h2
              id="case-selector-title"
              className="mt-0.5 text-sm font-semibold text-[#E6EDF3]"
            >
              Switch Investigation Archive
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close case dossiers"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>

        {/* Detective Profile Strip */}
        {detectiveRank && (
          <div
            data-testid="detective-profile-strip"
            className="shrink-0 border-b border-[#222831] bg-[#0E1116] px-5 py-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <Award
                  className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
                  strokeWidth={1.7}
                />
                <span
                  data-testid="profile-rank-title"
                  className="truncate font-semibold text-[#E6EDF3]"
                >
                  {detectiveRank.currentRank.title}
                </span>
                <span aria-hidden="true" className="text-[#2E3642]">
                  ·
                </span>
                <span
                  data-testid="profile-career-points"
                  className="shrink-0 font-mono text-[11px] text-[#8B949E] tabular-nums"
                >
                  {detectiveRank.totalPoints.toLocaleString('en-US')} pts
                </span>
              </div>

              <span
                data-testid="profile-daily-streak"
                className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums ${
                  dailyStreak > 0 ? 'text-[#D4A359]' : 'text-[#656E78]'
                }`}
              >
                <Flame className="h-3 w-3 shrink-0" strokeWidth={1.7} />
                <span>Streak: {dailyStreak}d</span>
              </span>
            </div>

            <div className="mt-2 flex items-center gap-3">
              <div
                role="progressbar"
                aria-label="Progress to next detective rank"
                aria-valuenow={detectiveRank.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1 flex-1 overflow-hidden rounded-full bg-[#222831]"
              >
                <div
                  className="h-full rounded-full bg-[#D4A359] transition-all duration-200"
                  style={{ width: `${detectiveRank.progressPercent}%` }}
                />
              </div>
              <span className="shrink-0 font-mono text-[10px] tabular-nums">
                {detectiveRank.nextRank ? (
                  <span className="text-[#656E78]">
                    Next: {detectiveRank.nextRank.title} (
                    {detectiveRank.pointsToNext.toLocaleString('en-US')} pts)
                  </span>
                ) : (
                  <span className="text-[#3FB950]">Top Rank Achieved</span>
                )}
              </span>
            </div>
          </div>
        )}

        {/* Case List */}
        <div className="min-h-0 flex-1 divide-y divide-[#222831] overflow-y-auto">
          {/* Active Community Case Row (when loaded) */}
          {activeCommunityCase && (
            <div
              data-testid="active-community-case-card"
              className="bg-[#1A2029] px-5 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px]">
                    <span className="font-semibold tracking-wider text-[#D4A359]">
                      COMMUNITY
                    </span>
                    <span aria-hidden="true" className="text-[#2E3642]">
                      ·
                    </span>
                    <span className="text-[#8B949E]">
                      {activeCommunityCase.author
                        ? `By ${activeCommunityCase.author}`
                        : 'Shared Case'}
                    </span>
                    <span aria-hidden="true" className="text-[#2E3642]">
                      ·
                    </span>
                    <span className="text-[#656E78]">Isolated progress</span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold tracking-tight text-[#E6EDF3]">
                    {activeCommunityCase.title}
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#8B949E]">
                    {activeCommunityCase.summary}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded border border-[#D4A359]/40 bg-[#D4A359]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D4A359]">
                    <span>ACTIVE</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onResetCase(activeCommunityCase.id)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
                  >
                    <RotateCcw className="h-3 w-3" strokeWidth={1.6} />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Today's 5-Minute Daily Micro-Case */}
          {todayDailyCase && (() => {
            const isDailyActive = todayDailyCase.id === activeCaseId;
            const isDailySolved = Boolean(todayDailyResult);
            return (
              <div
                data-testid="daily-case-card"
                className={`px-5 py-3 transition-colors duration-150 ${
                  isDailyActive
                    ? 'bg-[#1A2029]'
                    : 'bg-[#141921] hover:bg-[#181E27]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    data-testid="select-daily-case"
                    onClick={() => {
                      onSelectCase(todayDailyCase.id);
                      onClose();
                    }}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px]">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#D4A359] whitespace-nowrap">
                        <Calendar className="h-3 w-3 shrink-0" strokeWidth={1.8} />
                        <span>{todayDailyCase.code}</span>
                      </span>
                      <span aria-hidden="true" className="text-[#2E3642]">
                        ·
                      </span>
                      <span className="text-[#C9D1D9] whitespace-nowrap">
                        5-MIN MICRO-CASE
                      </span>
                      {todayDailyCase.dailyDateKey && (
                        <>
                          <span aria-hidden="true" className="text-[#2E3642]">
                            ·
                          </span>
                          <span className="text-[#656E78] whitespace-nowrap tabular-nums">
                            {todayDailyCase.dailyDateKey}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-1 text-sm font-semibold tracking-tight text-[#E6EDF3]">
                      {todayDailyCase.title}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#8B949E]">
                      {todayDailyCase.summary}
                    </p>
                  </button>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {isDailySolved && todayDailyResult ? (
                      <>
                        <span
                          data-testid="daily-case-solved-status"
                          className="inline-flex items-center gap-1 rounded border border-[#3FB950]/35 bg-[#3FB950]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3FB950] whitespace-nowrap tabular-nums"
                        >
                          <CheckCircle2 className="h-3 w-3" strokeWidth={1.9} />
                          <span>
                            SOLVED · Grade {todayDailyResult.grade} ·{' '}
                            {todayDailyResult.score.toLocaleString('en-US')} pts
                          </span>
                        </span>
                        {isDailyActive && (
                          <span className="font-mono text-[10px] text-[#8B949E]">
                            Currently open
                          </span>
                        )}
                      </>
                    ) : isDailyActive ? (
                      <span className="rounded border border-[#D4A359]/40 bg-[#D4A359]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D4A359]">
                        ACTIVE
                      </span>
                    ) : (
                      <span className="rounded border border-[#D4A359]/35 bg-[#D4A359]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#D4A359]">
                        OPEN
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {cases.map((caseItem) => {
            const isActive = caseItem.id === activeCaseId;
            const isUnlocked = unlockedSet.has(caseItem.id);
            const isSolved = solvedSet.has(caseItem.id);
            const bestScore = bestScoresByCaseId[caseItem.id];
            const totalStages = caseItem.stages.length;
            const unlockedStages = (
              unlockedStageIdsByCase[caseItem.id] ?? []
            ).length;
            const prereqIds = getCasePrerequisites(caseItem);
            const lockRequirementText = formatPrerequisiteRequirement(
              prereqIds,
              solvedSet,
              caseCodeById
            );
            const isConfirmingReset = confirmResetId === caseItem.id;

            return (
              <div
                key={caseItem.id}
                data-testid={`case-row-${caseItem.id}`}
                className={`px-5 py-2.5 transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#191F27]'
                    : isUnlocked
                      ? 'bg-[#13171D] hover:bg-[#171C23]'
                      : 'bg-[#101318]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  {/* Clickable Switch Target */}
                  <button
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => {
                      if (!isUnlocked) return;
                      onSelectCase(caseItem.id);
                      onClose();
                    }}
                    data-testid={`select-case-${caseItem.id}`}
                    className={`min-w-0 flex-1 text-left ${
                      isUnlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold tracking-wider text-[#D4A359]">
                        {caseItem.code}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-px font-mono text-[10px] tracking-wider ${TIER_STYLES[caseItem.tier]}`}
                      >
                        {TIER_LABELS[caseItem.tier]}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#656E78] tabular-nums">
                        <Clock className="h-3 w-3" strokeWidth={1.6} />
                        ~{caseItem.estimatedMinutes}m
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-sm font-semibold tracking-tight text-[#E6EDF3]">
                      {caseItem.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#8B949E]">
                      {caseItem.summary}
                    </p>
                  </button>

                  {/* Status Column */}
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {!isUnlocked ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#222831] bg-[#0B0D10] px-2 py-0.5 font-mono text-[10px] font-medium text-[#656E78]">
                        <Lock className="h-2.5 w-2.5" strokeWidth={1.8} />
                        <span>LOCKED</span>
                      </span>
                    ) : isSolved ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#3FB950]/35 bg-[#3FB950]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3FB950]">
                        <CheckCircle2 className="h-3 w-3" strokeWidth={1.9} />
                        <span>SOLVED</span>
                      </span>
                    ) : isActive ? (
                      <span className="rounded border border-[#D4A359]/40 bg-[#D4A359]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D4A359]">
                        ACTIVE
                      </span>
                    ) : (
                      <span className="rounded border border-[#222831] bg-[#0B0D10] px-2 py-0.5 font-mono text-[10px] font-medium text-[#C9D1D9]">
                        OPEN
                      </span>
                    )}

                    {isActive && isSolved && (
                      <span className="font-mono text-[10px] text-[#8B949E]">
                        Currently open
                      </span>
                    )}
                  </div>
                </div>

                {/* Meta Footer: Stage progress / Unlock requirement + Inline Reset */}
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#222831]/70 pt-2 text-[11px]">
                  <span className="font-mono text-[#656E78] tabular-nums">
                    {!isUnlocked && lockRequirementText
                      ? lockRequirementText
                      : totalStages > 0
                        ? `${unlockedStages}/${totalStages} ${
                            totalStages === 1 ? 'archive' : 'archives'
                          } decrypted${
                            caseItem.attachedCases && caseItem.attachedCases.length > 0
                              ? ` · ${caseItem.attachedCases.length + 1} linked DBs`
                              : ''
                          }${
                            typeof bestScore === 'number' && bestScore > 0
                              ? ` · Best ${bestScore.toLocaleString('en-US')} pts`
                              : ''
                          }`
                        : typeof bestScore === 'number' && bestScore > 0
                          ? `Best ${bestScore.toLocaleString('en-US')} pts`
                          : 'Base archive loaded'}
                  </span>

                  {isUnlocked && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isConfirmingReset ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onResetCase(caseItem.id);
                              setConfirmResetId(null);
                            }}
                            data-testid={`confirm-reset-case-${caseItem.id}`}
                            className="rounded border border-[#F85149]/50 bg-[#F85149]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F85149] transition-colors hover:bg-[#F85149]/25"
                          >
                            Confirm Reset?
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetId(null)}
                            className="rounded px-1.5 py-0.5 font-mono text-[10px] text-[#8B949E] transition-colors hover:text-[#E6EDF3]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetId(caseItem.id)}
                          data-testid={`reset-case-${caseItem.id}`}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#656E78] transition-colors hover:bg-[#1B212B] hover:text-[#C9D1D9]"
                        >
                          <RotateCcw className="h-3 w-3" strokeWidth={1.6} />
                          <span>Reset Case</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Community Actions & Footer */}
        <div className="shrink-0 border-t border-[#222831] bg-[#0E1116] px-5 py-3">
          {importError && (
            <div
              role="alert"
              data-testid="community-import-error"
              className="mb-2.5 flex items-center gap-2 rounded border border-[#F85149]/35 bg-[#F85149]/10 px-3 py-1.5 text-xs text-[#F85149]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
              <span className="min-w-0 flex-1">{importError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCaseBuilder();
                }}
                data-testid="open-case-builder-btn"
                className="inline-flex items-center gap-1.5 rounded border border-[#D4A359]/40 bg-[#D4A359]/10 px-3 py-1.5 text-xs font-medium text-[#D4A359] whitespace-nowrap transition-colors hover:bg-[#D4A359]/20"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                <span>Case Builder</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportFile(e)}
                aria-label="Import community case JSON file"
                data-testid="import-case-json-input"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                data-testid="import-case-json-btn"
                className="inline-flex items-center gap-1.5 rounded border border-[#222831] bg-[#13171D] px-3 py-1.5 text-xs font-medium text-[#C9D1D9] whitespace-nowrap transition-colors hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#E6EDF3]"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                <span>Import Case .json</span>
              </button>
            </div>

            <span className="font-mono text-[11px] text-[#656E78]">
              ESC to close
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
