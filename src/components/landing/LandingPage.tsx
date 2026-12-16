import { useMemo, useState } from 'react';
import { ArrowRight, Clock, Pin } from 'lucide-react';
import {
  getReturningPlayerSummary,
  type ReturningPlayerSummary,
} from '../../utils/landingRouting';
import { prewarmWorkstationAssets } from '../../utils/prewarmEngine';

export interface LandingPageProps {
  onStartInvestigation: () => void;
  onPlayDailyCase: () => void;
  playerSummary?: ReturningPlayerSummary;
}

type PreviewTab = 'terminal' | 'corkboard';

const PREVIEW_ROWS = [
  {
    id: 'row-1',
    fullName: 'M. Kestrel',
    badgeTime: '23:19 UTC',
    zone: 'SERVER_VAULT',
    verified: null as string | null,
    note: 'Vault entry 5m after camera outage; alibi unverified.',
  },
  {
    id: 'row-2',
    fullName: 'E. Vance',
    badgeTime: '23:14 UTC',
    zone: 'SERVER_VAULT',
    verified: null as string | null,
    note: 'Badge log uses east-wing offset; cross-check call logs.',
  },
] as const;

const FEATURES = [
  {
    num: '01.',
    title: '100% Client-Side SQLite',
    description:
      'Runs sql.js in a sandboxed Web Worker with read-only safety and zero backend latency.',
  },
  {
    num: '02.',
    title: 'Realistic Messy Data',
    description:
      'Navigate aliases, NULL traps, timezone offsets, and mid-case decrypted archives across 3 skill tiers + a multi-DB finale.',
  },
  {
    num: '03.',
    title: 'Evidence Corkboard & Daily Cases',
    description:
      'Pin query rows, link contradictions, climb Detective Ranks, or build and share custom cases via URL.',
  },
] as const;

export function LandingPage({
  onStartInvestigation,
  onPlayDailyCase,
  playerSummary: providedSummary,
}: LandingPageProps) {
  const playerSummary = useMemo(
    () => providedSummary ?? getReturningPlayerSummary(),
    [providedSummary]
  );
  const [previewTab, setPreviewTab] = useState<PreviewTab>('terminal');
  const [pinnedRowId, setPinnedRowId] = useState<string>('row-1');

  const activePinnedRow =
    PREVIEW_ROWS.find((row) => row.id === pinnedRowId) ?? PREVIEW_ROWS[0];

  const handlePrewarm = () => {
    prewarmWorkstationAssets();
  };

  return (
    <div
      data-testid="landing-page"
      className="relative h-full w-full overflow-x-hidden overflow-y-auto bg-[#0B0D10] text-[#E6EDF3]"
    >
      {/* Subtle architectural dot-grid backdrop with radial obsidian vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 evidence-dot-grid opacity-55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(11,13,16,0.18)_0%,#0B0D10_76%)]"
      />

      <div className="relative z-10 flex min-h-full flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 border-b border-[#222831] bg-[#0B0D10]/90 backdrop-blur-sm">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
            <span className="shrink-0 text-sm font-semibold tracking-[0.16em] text-[#E6EDF3] whitespace-nowrap">
              GOING DARK
            </span>

            <nav
              aria-label="Primary actions"
              className="flex shrink-0 items-center gap-4 sm:gap-6"
            >
              <button
                type="button"
                onClick={onPlayDailyCase}
                onMouseEnter={handlePrewarm}
                onFocus={handlePrewarm}
                data-testid="landing-nav-daily"
                className="text-xs font-medium text-[#8B949E] whitespace-nowrap transition-colors duration-150 hover:text-[#E6EDF3]"
              >
                Daily Case
              </button>

              <button
                type="button"
                onClick={onStartInvestigation}
                onMouseEnter={handlePrewarm}
                onFocus={handlePrewarm}
                data-testid="landing-nav-enter"
                className="rounded border border-[#2E3642] bg-[#13171D] px-3.5 py-1.5 text-xs font-medium text-[#E6EDF3] whitespace-nowrap transition-colors duration-150 hover:border-[#D4A359]/50 hover:text-[#D4A359]"
              >
                Enter Workstation
              </button>
            </nav>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 py-12 sm:px-8 lg:py-16">
          {/* Hero Grid */}
          <section
            aria-labelledby="landing-hero-heading"
            className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12"
          >
            {/* Left Column: Pitch & Actions */}
            <div className="lg:col-span-6">
              <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#D4A359]">
                CLIENT-SIDE SQL DETECTIVE // BY MISHRA
              </p>

              <h1
                id="landing-hero-heading"
                className="mt-4 text-[clamp(2.2rem,4vw,3.35rem)] leading-[1.08] font-semibold tracking-tight text-[#E6EDF3] text-balance"
              >
                Interrogate the archive. Expose who went dark.
              </h1>

              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#8B949E] sm:text-base">
                Investigate realistic, messy SQLite databases entirely in your
                browser. Pin contradictions to your evidence corkboard,
                cross-examine alibis, and expose the conspiracy.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onStartInvestigation}
                  onMouseEnter={handlePrewarm}
                  onFocus={handlePrewarm}
                  data-testid="landing-primary-cta"
                  className="inline-flex items-center justify-center gap-2 rounded bg-[#D4A359] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] whitespace-nowrap transition-colors duration-150 hover:bg-[#DFB16B]"
                >
                  <span>{playerSummary.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
                </button>

                <button
                  type="button"
                  onClick={onPlayDailyCase}
                  onMouseEnter={handlePrewarm}
                  onFocus={handlePrewarm}
                  data-testid="landing-daily-cta"
                  className="inline-flex items-center justify-center gap-2 rounded border border-[#222831] bg-[#13171D] px-4 py-2.5 text-sm font-medium text-[#E6EDF3] whitespace-nowrap transition-colors duration-150 hover:border-[#2E3642] hover:bg-[#1B212B]"
                >
                  <Clock
                    className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
                    strokeWidth={1.7}
                  />
                  <span>Play 5-Min Daily Case</span>
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-[#656E78] tabular-nums">
                {playerSummary.isReturning ? (
                  <>
                    <span className="text-[#8B949E]">
                      Active: {playerSummary.activeCaseCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {playerSummary.solvedCount}/{playerSummary.totalCampaignCases}{' '}
                      campaign cases solved
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Saved locally</span>
                  </>
                ) : (
                  <>
                    <span>4 Campaign Cases</span>
                    <span aria-hidden="true">·</span>
                    <span>5-Min Daily Briefs</span>
                    <span aria-hidden="true">·</span>
                    <span>No Account Required</span>
                  </>
                )}
              </div>
            </div>

            {/* Right Column: Authentic Interactive Terminal & Evidence Preview */}
            <div className="lg:col-span-6">
              <div
                aria-label="Workstation preview"
                className="overflow-hidden rounded-md border border-[#222831] bg-[#13171D]"
              >
                {/* Preview Header Bar */}
                <div className="flex h-10 items-center justify-between gap-3 border-b border-[#222831] px-3.5">
                  <div
                    role="tablist"
                    aria-label="Preview mode"
                    className="flex items-center gap-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={previewTab === 'terminal'}
                      onClick={() => setPreviewTab('terminal')}
                      className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                        previewTab === 'terminal'
                          ? 'bg-[#1B212B] text-[#E6EDF3]'
                          : 'text-[#8B949E] hover:text-[#E6EDF3]'
                      }`}
                    >
                      SQL Terminal
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={previewTab === 'corkboard'}
                      onClick={() => setPreviewTab('corkboard')}
                      className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                        previewTab === 'corkboard'
                          ? 'bg-[#1B212B] text-[#D4A359]'
                          : 'text-[#8B949E] hover:text-[#E6EDF3]'
                      }`}
                    >
                      Evidence Card
                    </button>
                  </div>

                  <span className="truncate font-mono text-[11px] text-[#656E78]">
                    case_01.db · read-only
                  </span>
                </div>

                {previewTab === 'terminal' ? (
                  <div>
                    {/* Realistic SQL Snippet */}
                    <div className="border-b border-[#222831] bg-[#0B0D10] px-4 py-3.5 font-mono text-[11px] leading-[1.7] sm:text-xs">
                      <pre className="overflow-x-auto text-[#C9D1D9]">
                        <code>
                          <span className="text-[#D4A359]">SELECT</span>{' '}
                          p.full_name, b.badge_time, a.verified{'\n'}
                          <span className="text-[#D4A359]">FROM</span>{' '}
                          personnel p{'\n'}
                          <span className="text-[#D4A359]">JOIN</span>{' '}
                          badge_swipes b{' '}
                          <span className="text-[#D4A359]">ON</span> b.emp_id =
                          p.id{'\n'}
                          <span className="text-[#D4A359]">LEFT JOIN</span>{' '}
                          alibis a{' '}
                          <span className="text-[#D4A359]">ON</span> a.emp_id =
                          p.id{'\n'}
                          <span className="text-[#D4A359]">WHERE</span>{' '}
                          b.zone ={' '}
                          <span className="text-[#3FB950]">
                            &apos;SERVER_VAULT&apos;
                          </span>
                          {'\n'}
                          {'  '}
                          <span className="text-[#D4A359]">AND</span>{' '}
                          a.verified{' '}
                          <span className="text-[#D4A359]">IS NULL</span>;
                        </code>
                      </pre>
                    </div>

                    {/* Result Rows with Interactive Pin Toggle */}
                    <div className="overflow-x-auto bg-[#0B0D10]/70">
                      <table
                        aria-label="Sample SQL query results"
                        className="w-full border-collapse text-left font-mono text-[11px] tabular-nums"
                      >
                        <thead>
                          <tr className="border-b border-[#222831] bg-[#13171D] text-[#8B949E]">
                            <th className="w-9 px-2.5 py-2 text-center font-medium">
                              <span className="sr-only">Pin row</span>
                            </th>
                            <th className="px-3 py-2 font-medium">full_name</th>
                            <th className="px-3 py-2 font-medium">badge_time</th>
                            <th className="px-3 py-2 font-medium">verified</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#222831]/80">
                          {PREVIEW_ROWS.map((row) => {
                            const isPinned = pinnedRowId === row.id;
                            return (
                              <tr
                                key={row.id}
                                className={`transition-colors duration-150 ${
                                  isPinned
                                    ? 'bg-[#D4A359]/[0.07]'
                                    : 'hover:bg-[#13171D]'
                                }`}
                              >
                                <td className="px-2.5 py-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setPinnedRowId(row.id)}
                                    aria-pressed={isPinned}
                                    aria-label={`Pin ${row.fullName} to preview evidence`}
                                    title="Pin clue preview"
                                    className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors duration-150 ${
                                      isPinned
                                        ? 'bg-[#D4A359]/18 text-[#D4A359]'
                                        : 'text-[#656E78] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
                                    }`}
                                  >
                                    <Pin
                                      className={`h-3 w-3 ${isPinned ? 'fill-current' : ''}`}
                                      strokeWidth={1.7}
                                    />
                                  </button>
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap text-[#E6EDF3]">
                                  {row.fullName}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap text-[#C9D1D9]">
                                  {row.badgeTime}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <span className="font-mono text-[10px] italic text-[#656E78]">
                                    NULL
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Pinned Clue Footer Strip */}
                    <div className="flex items-center justify-between gap-3 border-t border-[#222831] bg-[#13171D] px-4 py-2.5 text-[11px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <Pin
                          className="h-3 w-3 shrink-0 fill-current text-[#D4A359]"
                          strokeWidth={1.7}
                        />
                        <span className="truncate font-mono text-[#C9D1D9]">
                          Pinned: {activePinnedRow.fullName} ·{' '}
                          <span className="text-[#8B949E]">
                            {activePinnedRow.badgeTime}
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('corkboard')}
                        className="shrink-0 font-mono text-[11px] text-[#D4A359] transition-colors hover:text-[#DFB16B]"
                      >
                        Inspect card
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Corkboard Evidence Card Preview */
                  <div className="evidence-dot-grid p-5 sm:p-6">
                    <div className="mx-auto max-w-md rounded border border-[#D4A359]/40 bg-[#13171D]">
                      <div className="flex items-center justify-between gap-2 border-b border-[#222831] px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <Pin
                            className="h-3.5 w-3.5 shrink-0 fill-current text-[#D4A359]"
                            strokeWidth={1.7}
                          />
                          <span className="font-mono text-xs font-medium text-[#E6EDF3]">
                            badge_swipes · {activePinnedRow.fullName}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#656E78]">
                          PINNED ROW
                        </span>
                      </div>

                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-[#222831] bg-[#0B0D10]/70 px-3.5 py-3 font-mono text-[11px] tabular-nums">
                        <div>
                          <dt className="text-[10px] text-[#656E78]">
                            badge_time
                          </dt>
                          <dd className="mt-0.5 text-[#E6EDF3]">
                            {activePinnedRow.badgeTime}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-[#656E78]">zone</dt>
                          <dd className="mt-0.5 text-[#3FB950]">
                            {activePinnedRow.zone}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-[#656E78]">
                            alibi_verified
                          </dt>
                          <dd className="mt-0.5 italic text-[#F85149]">NULL</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-[#656E78]">
                            source
                          </dt>
                          <dd className="mt-0.5 text-[#8B949E]">
                            LEFT JOIN alibis
                          </dd>
                        </div>
                      </dl>

                      <div className="px-3.5 py-2.5 text-xs leading-relaxed text-[#8B949E]">
                        <span className="font-mono text-[10px] text-[#D4A359]">
                          NOTE ·{' '}
                        </span>
                        {activePinnedRow.note}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between text-[11px] text-[#656E78]">
                      <span className="font-mono">
                        Drag, group, and link clues on the Evidence Board
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('terminal')}
                        className="shrink-0 font-mono text-[#D4A359] transition-colors hover:text-[#DFB16B]"
                      >
                        Back to SQL
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Concise 3-Column Feature Strip */}
          <section
            aria-label="Key capabilities"
            className="mt-14 border-t border-[#222831] pt-10 lg:mt-16"
          >
            <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
              {FEATURES.map((feature) => (
                <div key={feature.num} className="space-y-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-xs font-medium text-[#D4A359] tabular-nums">
                      {feature.num}
                    </span>
                    <h2 className="text-sm font-semibold text-[#E6EDF3]">
                      {feature.title}
                    </h2>
                  </div>
                  <p className="text-xs leading-relaxed text-[#8B949E] sm:text-[13px]">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-[#222831]">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-5 py-5 text-xs text-[#656E78] sm:flex-row sm:items-center sm:px-8">
            <span className="font-medium text-[#8B949E]">
              Going Dark by Mishra
            </span>
            <span className="font-mono text-[11px] text-[#656E78]">
              React · TypeScript · sql.js · CodeMirror 6
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
