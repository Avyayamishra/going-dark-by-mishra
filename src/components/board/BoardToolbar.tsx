import { FolderPlus, Link2, Maximize2, Plus } from 'lucide-react';

export interface BoardToolbarProps {
  selectedCardCount: number;
  isLinkMode: boolean;
  linkSourceActive: boolean;
  zoom: number;
  hasItems: boolean;
  onAddNote: () => void;
  onGroupAction: () => void;
  onToggleLinkMode: () => void;
  onFitView: () => void;
  onResetZoom: () => void;
}

export function BoardToolbar({
  selectedCardCount,
  isLinkMode,
  linkSourceActive,
  zoom,
  hasItems,
  onAddNote,
  onGroupAction,
  onToggleLinkMode,
  onFitView,
  onResetZoom,
}: BoardToolbarProps) {
  const zoomPercent = Math.round(zoom * 100);
  const groupLabel =
    selectedCardCount >= 2 ? `Group (${selectedCardCount})` : 'Group';

  return (
    <div
      role="toolbar"
      aria-label="Evidence board controls"
      data-testid="board-toolbar"
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#222831] bg-[#13171D]/90 p-1 backdrop-blur-md"
    >
      <button
        type="button"
        onClick={onAddNote}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#E6EDF3] whitespace-nowrap transition-colors duration-150 hover:bg-[#1B212B] hover:text-[#D4A359]"
      >
        <Plus className="h-3.5 w-3.5 shrink-0 text-[#D4A359]" strokeWidth={1.7} />
        <span>Add Note</span>
      </button>

      <button
        type="button"
        onClick={onGroupAction}
        title={
          selectedCardCount >= 2
            ? `Wrap ${selectedCardCount} selected cards in a group`
            : 'Create an empty group frame at the center of the canvas'
        }
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
          selectedCardCount >= 2
            ? 'bg-[#D4A359]/14 text-[#D4A359] hover:bg-[#D4A359]/22'
            : 'text-[#8B949E] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
        }`}
      >
        <FolderPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
        <span>{groupLabel}</span>
      </button>

      <button
        type="button"
        onClick={onToggleLinkMode}
        aria-pressed={isLinkMode}
        title={
          isLinkMode
            ? linkSourceActive
              ? 'Click a second card to connect (Esc to cancel)'
              : 'Click Card A, then Card B to connect (Esc to cancel)'
            : 'Connect two evidence cards'
        }
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
          isLinkMode
            ? 'bg-[#D4A359]/18 text-[#D4A359] ring-1 ring-inset ring-[#D4A359]/45'
            : 'text-[#8B949E] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
        }`}
      >
        <Link2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
        <span>Link</span>
      </button>

      <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[#222831]" />

      <button
        type="button"
        onClick={onFitView}
        disabled={!hasItems}
        title="Center and fit all evidence in view"
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#8B949E] whitespace-nowrap transition-colors duration-150 hover:bg-[#1B212B] hover:text-[#E6EDF3] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Maximize2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
        <span>Fit View</span>
      </button>

      <button
        type="button"
        onClick={onResetZoom}
        aria-label={`Reset zoom from ${zoomPercent}% to 100%`}
        title="Reset zoom to 100%"
        className="rounded-full px-2.5 py-1.5 font-mono text-[11px] text-[#8B949E] tabular-nums whitespace-nowrap transition-colors duration-150 hover:bg-[#1B212B] hover:text-[#E6EDF3]"
      >
        {zoomPercent}%
      </button>
    </div>
  );
}
