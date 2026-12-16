import type { ReactNode } from 'react';
import { PanelLeftClose } from 'lucide-react';
import type { DrawerTab } from '../../types/workspace';

interface CollapsibleDrawerProps {
  isOpen: boolean;
  activeTab: DrawerTab;
  unreadBriefingCount: number;
  unseenTableCount?: number;
  onSelectTab: (tab: DrawerTab) => void;
  onClose: () => void;
  briefingContent: ReactNode;
  schemaContent: ReactNode;
}

export function CollapsibleDrawer({
  isOpen,
  activeTab,
  unreadBriefingCount,
  unseenTableCount = 0,
  onSelectTab,
  onClose,
  briefingContent,
  schemaContent,
}: CollapsibleDrawerProps) {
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
        aria-label="Case reference drawer"
        aria-hidden={!isOpen}
        data-testid="collapsible-drawer"
        data-open={isOpen ? 'true' : 'false'}
        className={`shrink-0 overflow-hidden bg-[#13171D] max-[1100px]:fixed max-[1100px]:top-12 max-[1100px]:bottom-0 max-[1100px]:left-0 max-[1100px]:z-30 max-[1100px]:w-80 max-[1100px]:max-w-[85vw] max-[1100px]:border-r max-[1100px]:border-[#222831] max-[1100px]:shadow-[12px_0_32px_rgba(0,0,0,0.55)] max-[1100px]:transition-transform max-[1100px]:duration-150 max-[1100px]:ease-out min-[1101px]:relative min-[1101px]:z-20 min-[1101px]:transition-[width] min-[1101px]:duration-150 min-[1101px]:ease-out ${
          isOpen
            ? 'max-[1100px]:translate-x-0 min-[1101px]:w-80 min-[1101px]:border-r min-[1101px]:border-[#222831]'
            : 'pointer-events-none max-[1100px]:-translate-x-full min-[1101px]:w-0 min-[1101px]:border-r-0'
        }`}
      >
        {/* Inner fixed-width wrapper prevents content squish during smooth collapse */}
        <div
          className={`flex h-full w-full min-[1101px]:w-80 flex-col transition-opacity duration-150 ${
            isOpen ? 'visible opacity-100' : 'invisible opacity-0'
          }`}
        >
        {/* Drawer Header with Tab Switcher */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#222831] px-3">
          <div className="flex items-center gap-1" role="tablist" aria-label="Drawer sections">
            <button
              type="button"
              role="tab"
              tabIndex={isOpen ? 0 : -1}
              aria-selected={activeTab === 'briefing'}
              onClick={() => onSelectTab('briefing')}
              className={`relative flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                activeTab === 'briefing'
                  ? 'bg-[#1B212B] text-[#E6EDF3]'
                  : 'text-[#8B949E] hover:text-[#E6EDF3]'
              }`}
            >
              <span>Briefing</span>
              {unreadBriefingCount > 0 && (
                <span className="font-mono text-[10px] text-[#D4A359] tabular-nums">
                  ({unreadBriefingCount})
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              tabIndex={isOpen ? 0 : -1}
              aria-selected={activeTab === 'schema'}
              onClick={() => onSelectTab('schema')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                activeTab === 'schema'
                  ? 'bg-[#1B212B] text-[#E6EDF3]'
                  : 'text-[#8B949E] hover:text-[#E6EDF3]'
              }`}
            >
              <span>Schema</span>
              {unseenTableCount > 0 && (
                <span
                  aria-label={`${unseenTableCount} newly unlocked tables`}
                  className="h-1.5 w-1.5 rounded-full bg-[#D4A359]"
                />
              )}
            </button>
          </div>

          <button
            type="button"
            tabIndex={isOpen ? 0 : -1}
            onClick={onClose}
            aria-label="Collapse drawer"
            title="Collapse drawer"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <PanelLeftClose className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>

        {/* Active Panel Content */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {isOpen ? (activeTab === 'briefing' ? briefingContent : schemaContent) : null}
        </div>
      </div>
      </aside>
    </>
  );
}
