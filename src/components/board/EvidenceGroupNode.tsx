import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Palette, Ungroup } from 'lucide-react';
import {
  GROUP_TONES,
  type EvidenceGroup,
  type EvidenceGroupTone,
} from '../../store/useEvidenceStore';

export interface EvidenceGroupNodeProps {
  group: EvidenceGroup;
  memberCount: number;
  isSelected: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onPointerDownHeader: (
    e: PointerEvent<HTMLDivElement>,
    group: EvidenceGroup
  ) => void;
  onPointerDownResize: (
    e: PointerEvent<HTMLButtonElement>,
    group: EvidenceGroup
  ) => void;
  onUpdateLabel: (groupId: string, label: string) => void;
  onCycleTone: (groupId: string, nextTone: EvidenceGroupTone) => void;
  onUngroup: (groupId: string) => void;
}

const TONE_STYLES: Record<
  EvidenceGroupTone,
  { frame: string; swatch: string; headerText: string }
> = {
  default: {
    frame: 'border-[#2E3642] bg-[#13171D]/45',
    swatch: 'bg-[#8B949E]',
    headerText: 'text-[#8B949E]',
  },
  amber: {
    frame: 'border-[#D4A359]/45 bg-[#D4A359]/[0.04]',
    swatch: 'bg-[#D4A359]',
    headerText: 'text-[#D4A359]',
  },
  crimson: {
    frame: 'border-[#F85149]/45 bg-[#F85149]/[0.04]',
    swatch: 'bg-[#F85149]',
    headerText: 'text-[#F85149]',
  },
  emerald: {
    frame: 'border-[#3FB950]/45 bg-[#3FB950]/[0.04]',
    swatch: 'bg-[#3FB950]',
    headerText: 'text-[#3FB950]',
  },
};

export function EvidenceGroupNode({
  group,
  memberCount,
  isSelected,
  isDragging,
  isDropTarget,
  onPointerDownHeader,
  onPointerDownResize,
  onUpdateLabel,
  onCycleTone,
  onUngroup,
}: EvidenceGroupNodeProps) {
  const [editingLabel, setEditingLabel] = useState(false);
  const [labelDraft, setLabelDraft] = useState(group.label);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editingLabel) {
      setLabelDraft(group.label);
    }
  }, [group.label, editingLabel]);

  useEffect(() => {
    if (editingLabel) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingLabel]);

  const commitLabel = () => {
    const trimmed = labelDraft.trim();
    if (trimmed && trimmed !== group.label) {
      onUpdateLabel(group.id, trimmed);
    } else {
      setLabelDraft(group.label);
    }
    setEditingLabel(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      commitLabel();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setLabelDraft(group.label);
      setEditingLabel(false);
    }
  };

  const handleNextTone = () => {
    const idx = GROUP_TONES.indexOf(group.tone);
    const nextTone = GROUP_TONES[(idx + 1) % GROUP_TONES.length];
    onCycleTone(group.id, nextTone);
  };

  const toneStyle = TONE_STYLES[group.tone] ?? TONE_STYLES.default;

  return (
    <div
      data-group-id={group.id}
      data-testid={`evidence-group-${group.id}`}
      style={{
        transform: `translate3d(${group.position.x}px, ${group.position.y}px, 0)`,
        width: `${group.size.width}px`,
        height: `${group.size.height}px`,
      }}
      className={`group/frame pointer-events-none absolute top-0 left-0 z-0 select-none rounded-lg border border-dashed transition-[border-color,background-color,box-shadow] duration-150 ${toneStyle.frame} ${
        isDropTarget
          ? 'border-solid border-[#D4A359] bg-[#D4A359]/[0.07] ring-1 ring-[#D4A359]/35'
          : isSelected
            ? 'border-solid border-[#D4A359]/80'
            : ''
      }`}
    >
      {/* Draggable Top Header Bar */}
      <div
        onPointerDown={(e) => onPointerDownHeader(e, group)}
        className={`pointer-events-auto flex items-center justify-between gap-2 rounded-t-lg px-3 py-2 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {editingLabel ? (
            <input
              ref={inputRef}
              type="text"
              value={labelDraft}
              aria-label={`Edit group title for ${group.label}`}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => setLabelDraft(e.target.value)}
              onBlur={commitLabel}
              onKeyDown={handleKeyDown}
              className="min-w-0 max-w-[200px] rounded border border-[#D4A359]/60 bg-[#0B0D10] px-1.5 py-0.5 text-xs font-medium text-[#E6EDF3] focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onPointerDown={(e) => {
                if (e.detail >= 2) {
                  e.stopPropagation();
                }
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingLabel(true);
              }}
              title="Double-click to rename group"
              className={`truncate text-left text-xs font-medium transition-colors hover:text-[#E6EDF3] focus:outline-none ${toneStyle.headerText}`}
            >
              {group.label}
            </button>
          )}

          <span className="shrink-0 font-mono text-[10px] text-[#656E78] tabular-nums">
            · {memberCount}
          </span>
        </div>

        {/* Hover-only / Selected Group Actions */}
        <div
          className={`flex shrink-0 items-center gap-1 transition-opacity duration-150 ${
            isSelected
              ? 'opacity-100'
              : 'opacity-0 group-hover/frame:opacity-100 focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              handleNextTone();
            }}
            aria-label={`Cycle border tone for ${group.label}`}
            title={`Cycle border tint (${group.tone})`}
            className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[10px] text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <span className={`h-2 w-2 rounded-full ${toneStyle.swatch}`} />
            <Palette className="h-3 w-3" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onUngroup(group.id);
            }}
            aria-label={`Ungroup ${group.label}`}
            title="Ungroup (keeps all cards)"
            className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[10px] text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <Ungroup className="h-3 w-3" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Bottom-Right Resize Handle */}
      <button
        type="button"
        aria-label={`Resize ${group.label}`}
        title="Drag to resize group"
        onPointerDown={(e) => {
          e.stopPropagation();
          onPointerDownResize(e, group);
        }}
        onClick={(e) => e.stopPropagation()}
        className={`pointer-events-auto absolute right-0.5 bottom-0.5 flex h-5 w-5 cursor-nwse-resize items-end justify-end p-1 transition-opacity duration-150 focus-visible:opacity-100 ${
          isSelected
            ? 'opacity-90'
            : 'opacity-0 group-hover/frame:opacity-80'
        }`}
      >
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          aria-hidden="true"
          className="text-[#656E78]"
        >
          <path
            d="M9 1L1 9M9 5L5 9"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}
