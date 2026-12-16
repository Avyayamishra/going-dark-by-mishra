import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Columns2,
  Database,
  Inbox,
  LayoutGrid,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatElapsedDuration } from '../../store/useCaseProgressStore';
import type { CaseStatus } from '../../types/accusation';
import type { DrawerTab, WorkspaceViewMode } from '../../types/workspace';

interface TopBarProps {
  caseCode: string;
  caseTitle: string;
  isDaily?: boolean;
  isCommunity?: boolean;
  dailyElapsedMs?: number;
  dailyTargetMinutes?: number;
  onReturnHome?: () => void;
  onOpenCaseSelector: () => void;
  viewMode: WorkspaceViewMode;
  onViewModeChange: (mode: WorkspaceViewMode) => void;
  drawerOpen: boolean;
  drawerTab: DrawerTab;
  unreadBriefingCount: number;
  unseenTableCount?: number;
  onToggleDrawerTab: (tab: DrawerTab) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  caseStatus: CaseStatus;
  onOpenAccuseModal: () => void;
  onOpenDebriefModal: () => void;
}

export function TopBar({
  caseCode,
  caseTitle,
  isDaily = false,
  isCommunity = false,
  dailyElapsedMs = 0,
  dailyTargetMinutes = 5,
  onReturnHome,
  onOpenCaseSelector,
  viewMode,
  onViewModeChange,
  drawerOpen,
  drawerTab,
  unreadBriefingCount,
  unseenTableCount = 0,
  onToggleDrawerTab,
  soundEnabled = false,
  onToggleSound,
  caseStatus,
  onOpenAccuseModal,
  onOpenDebriefModal,
}: TopBarProps) {
  const isBriefingActive = drawerOpen && drawerTab === 'briefing';
  const isSchemaActive = drawerOpen && drawerTab === 'schema';
  const isSolved = caseStatus === 'solved';
  const dailyTargetMs = dailyTargetMinutes * 60_000;
  const isOverDailyPar = isDaily && dailyElapsedMs > dailyTargetMs;

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-1 border-b border-[#222831] bg-[#13171D] px-2 sm:gap-3 sm:px-4">
      {/* Left: Brand Mark + Clickable Case Dossier Badge + Quiet Daily Timer */}
      <div className="flex min-w-0 items-center gap-1 sm:gap-3">
        {onReturnHome ? (
          <button
            type="button"
            onClick={onReturnHome}
            data-testid="topbar-brand-home"
            title="Return to Landing Page (keeps active case progress)"
            className="shrink-0 rounded px-0.5 py-0.5 text-[11px] font-semibold tracking-[0.05em] text-[#E6EDF3] whitespace-nowrap transition-colors duration-150 hover:text-[#D4A359] sm:px-1 sm:text-sm sm:tracking-[0.14em]"
          >
            GOING DARK
          </button>
        ) : (
          <span className="shrink-0 text-[11px] font-semibold tracking-[0.05em] text-[#E6EDF3] whitespace-nowrap sm:text-sm sm:tracking-[0.14em]">
            GOING DARK
          </span>
        )}
        <span
          aria-hidden="true"
          className="hidden h-3.5 w-px bg-[#222831] sm:inline-block"
        />
        <button
          type="button"
          onClick={onOpenCaseSelector}
          data-testid="topbar-case-switcher"
          title="Switch Case Dossier"
          aria-label={`Switch case dossier (current: ${caseCode} ${caseTitle})`}
          className="inline-flex min-w-0 max-w-[110px] items-center gap-0.5 rounded px-1 py-1 font-mono text-[10px] tracking-normal text-[#8B949E] transition-colors duration-150 hover:bg-[#1B212B] hover:text-[#E6EDF3] sm:max-w-[180px] sm:gap-1.5 sm:px-2 sm:text-[11px] sm:tracking-wide lg:max-w-[270px]"
        >
          <span className="truncate sm:hidden">
            {isCommunity ? 'CUSTOM' : caseCode}
          </span>
          <span className="hidden truncate sm:inline">
            {isCommunity ? (
              <>
                <span className="text-[#D4A359]">COMMUNITY</span>
                {' // '}
                {caseTitle}
              </>
            ) : (
              `${caseCode} // ${caseTitle}`
            )}
          </span>
          <ChevronDown
            className="h-3 w-3 shrink-0 text-[#656E78]"
            strokeWidth={1.8}
          />
        </button>
        {isDaily && (
          <span
            data-testid="daily-pacing-timer"
            aria-label={`Daily case elapsed time ${formatElapsedDuration(dailyElapsedMs)} of ${formatElapsedDuration(dailyTargetMs)} target`}
            title={
              isOverDailyPar
                ? 'Past 5-minute target pace (no lockout — take the time you need)'
                : 'Quiet 5-minute daily target pace'
            }
            className={`hidden shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums whitespace-nowrap lg:inline-flex ${
              isOverDailyPar ? 'text-[#D4A359]' : 'text-[#8B949E]'
            }`}
          >
            <Clock className="h-3 w-3 shrink-0 opacity-80" strokeWidth={1.7} />
            <span>
              {formatElapsedDuration(dailyElapsedMs)}
              <span className="text-[#656E78]">
                {' '}
                / {formatElapsedDuration(dailyTargetMs)}
              </span>
            </span>
          </span>
        )}
      </div>

      {/* Right Controls: View Switcher, Briefing/Schema/Sound Toggles, Single Primary CTA */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-2.5 lg:gap-3">
        {/* Segmented View Toggle: Workspace | Split (Desktop) | Evidence Board */}
        <div
          role="tablist"
          aria-label="Workspace view mode"
          className="flex items-center rounded-md border border-[#222831] bg-[#0B0D10] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'workspace'}
            aria-label="Workspace"
            title="SQL Workspace"
            onClick={() => onViewModeChange('workspace')}
            className={`flex items-center gap-1.5 rounded px-1.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 sm:px-2.5 ${
              viewMode === 'workspace'
                ? 'bg-[#1B212B] text-[#E6EDF3]'
                : 'text-[#8B949E] hover:text-[#E6EDF3]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span className="hidden md:inline">Workspace</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'split'}
            aria-label="Split view"
            title="Split view (Workspace + Evidence Board)"
            onClick={() => onViewModeChange('split')}
            className={`hidden items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 min-[1101px]:flex ${
              viewMode === 'split'
                ? 'bg-[#1B212B] text-[#E6EDF3]'
                : 'text-[#8B949E] hover:text-[#E6EDF3]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span>Split</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'board'}
            aria-label="Evidence Board"
            title="Evidence Board"
            onClick={() => onViewModeChange('board')}
            className={`flex items-center gap-1.5 rounded px-1.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 sm:px-2.5 ${
              viewMode === 'board'
                ? 'bg-[#1B212B] text-[#E6EDF3]'
                : 'text-[#8B949E] hover:text-[#E6EDF3]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span className="hidden lg:inline">Evidence Board</span>
            <span className="hidden md:inline lg:hidden">Board</span>
          </button>
        </div>

        <span
          aria-hidden="true"
          className="hidden h-4 w-px bg-[#222831] sm:inline-block"
        />

        {/* Drawer & Sound Icon Toggles: Briefing Inbox, Schema Drawer, Micro-Sound */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={() => onToggleDrawerTab('briefing')}
            aria-pressed={isBriefingActive}
            aria-label={
              isBriefingActive ? 'Close Briefing Inbox' : 'Open Briefing Inbox'
            }
            title="Briefing Inbox"
            className={`relative inline-flex h-7 w-7 items-center justify-center rounded border transition-colors duration-150 sm:h-8 sm:w-8 ${
              isBriefingActive
                ? 'border-[#D4A359]/40 bg-[#D4A359]/12 text-[#D4A359]'
                : 'border-transparent text-[#8B949E] hover:border-[#222831] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
            }`}
          >
            <Inbox className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.6} />
            {unreadBriefingCount > 0 && (
              <span
                aria-hidden="true"
                className="gd-amber-pulse absolute top-1 right-1 flex h-2 w-2 rounded-full bg-[#D4A359]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleDrawerTab('schema')}
            aria-pressed={isSchemaActive}
            aria-label={
              isSchemaActive ? 'Close Schema Drawer' : 'Open Schema Drawer'
            }
            title="Schema Drawer"
            className={`relative inline-flex h-7 w-7 items-center justify-center rounded border transition-colors duration-150 sm:h-8 sm:w-8 ${
              isSchemaActive
                ? 'border-[#D4A359]/40 bg-[#D4A359]/12 text-[#D4A359]'
                : 'border-transparent text-[#8B949E] hover:border-[#222831] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
            }`}
          >
            <Database className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.6} />
            {unseenTableCount > 0 && (
              <span
                aria-hidden="true"
                className="gd-amber-pulse absolute top-1 right-1 flex h-2 w-2 rounded-full bg-[#D4A359]"
              />
            )}
          </button>

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Sound: On' : 'Sound: Off'}
              title={soundEnabled ? 'Sound: On' : 'Sound: Off'}
              data-testid="topbar-sound-toggle"
              className={`inline-flex h-7 w-7 items-center justify-center rounded border transition-colors duration-150 sm:h-8 sm:w-8 ${
                soundEnabled
                  ? 'border-transparent text-[#D4A359] hover:border-[#222831] hover:bg-[#1B212B]'
                  : 'border-transparent text-[#656E78] hover:border-[#222831] hover:bg-[#1B212B] hover:text-[#8B949E]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" strokeWidth={1.65} />
              ) : (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={1.65} />
              )}
            </button>
          )}
        </div>

        <span
          aria-hidden="true"
          className="hidden h-4 w-px bg-[#222831] sm:inline-block"
        />

        {/* Single Primary CTA: Transitions to subtle emerald Case Closed when solved */}
        {isSolved ? (
          <button
            type="button"
            onClick={onOpenDebriefModal}
            data-testid="topbar-case-closed-cta"
            className="inline-flex shrink-0 items-center gap-1 rounded border border-[#3FB950]/40 bg-[#3FB950]/12 px-2 py-1 text-[11px] font-semibold text-[#3FB950] whitespace-nowrap transition-colors duration-150 hover:bg-[#3FB950]/20 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
            <span className="hidden sm:inline">Case Closed</span>
            <span className="sm:hidden">Solved</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAccuseModal}
            className="shrink-0 rounded bg-[#D4A359] px-2 py-1 text-[11px] font-semibold text-[#0B0D10] whitespace-nowrap transition-colors duration-150 hover:bg-[#DFB16B] sm:px-3.5 sm:py-1.5 sm:text-xs"
          >
            Accuse
          </button>
        )}
      </div>
    </header>
  );
}
