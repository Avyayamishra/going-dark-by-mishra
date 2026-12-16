import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ArrowLeftRight, Trash2, X } from 'lucide-react';
import {
  LINK_LABEL_PRESETS,
  type EvidenceLink,
  type EvidenceLinkTone,
} from '../../store/useEvidenceStore';

export interface LinkLabelPopoverProps {
  link: EvidenceLink;
  anchorScreen: { x: number; y: number };
  containerSize: { width: number; height: number };
  onUpdateLink: (
    linkId: string,
    patch: Partial<Pick<EvidenceLink, 'label' | 'tone'>>
  ) => void;
  onReverseLink: (linkId: string) => void;
  onDeleteLink: (linkId: string) => void;
  onClose: () => void;
}

const POPOVER_WIDTH = 324;
const POPOVER_EST_HEIGHT = 168;

const TONE_OPTIONS: Array<{
  tone: EvidenceLinkTone;
  label: string;
  dotClass: string;
  activeClass: string;
}> = [
  {
    tone: 'neutral',
    label: 'Neutral',
    dotClass: 'bg-[#6E7681]',
    activeClass: 'border-[#6E7681]/60 bg-[#1B212B] text-[#E6EDF3]',
  },
  {
    tone: 'contradiction',
    label: 'Contradiction',
    dotClass: 'bg-[#F85149]',
    activeClass: 'border-[#F85149]/50 bg-[#F85149]/12 text-[#F85149]',
  },
  {
    tone: 'confirmed',
    label: 'Confirmed',
    dotClass: 'bg-[#3FB950]',
    activeClass: 'border-[#3FB950]/50 bg-[#3FB950]/12 text-[#3FB950]',
  },
];

export function LinkLabelPopover({
  link,
  anchorScreen,
  containerSize,
  onUpdateLink,
  onReverseLink,
  onDeleteLink,
  onClose,
}: LinkLabelPopoverProps) {
  const [labelDraft, setLabelDraft] = useState(link.label);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLabelDraft(link.label);
  }, [link.id, link.label]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(id);
  }, [link.id]);

  // Clamp anchored position so popover never clips outside the board container
  const margin = 12;
  const maxLeft = Math.max(margin, containerSize.width - POPOVER_WIDTH - margin);
  const left = Math.min(
    maxLeft,
    Math.max(margin, Math.round(anchorScreen.x - POPOVER_WIDTH / 2))
  );

  const preferBelowY = Math.round(anchorScreen.y + 18);
  const fitsBelow =
    preferBelowY + POPOVER_EST_HEIGHT <= containerSize.height - 68;
  const top = fitsBelow
    ? Math.max(margin, preferBelowY)
    : Math.max(margin, Math.round(anchorScreen.y - POPOVER_EST_HEIGHT - 16));

  const commitLabel = (closeAfter = false) => {
    const trimmed = labelDraft.trim();
    if (trimmed !== link.label) {
      onUpdateLink(link.id, { label: trimmed });
    }
    if (closeAfter) {
      onClose();
    }
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      commitLabel(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const handlePresetClick = (preset: string) => {
    setLabelDraft(preset);
    onUpdateLink(link.id, { label: preset });
  };

  return (
    <div
      role="dialog"
      aria-label="Edit connection label"
      data-testid="link-label-popover"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        width: `${POPOVER_WIDTH}px`,
      }}
      className="absolute z-40 rounded-md border border-[#2E3642] bg-[#13171D]/98 p-2.5 shadow-lg backdrop-blur-md"
    >
      {/* Free-text label input */}
      <div className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={labelDraft}
          aria-label="Connection label"
          placeholder="Label connection (Enter to save)…"
          onChange={(e) => {
            setLabelDraft(e.target.value);
            onUpdateLink(link.id, { label: e.target.value.trim() });
          }}
          onKeyDown={handleInputKeyDown}
          className="min-w-0 flex-1 rounded border border-[#222831] bg-[#0B0D10] px-2 py-1 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close connection editor"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#656E78] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>
      </div>

      {/* Investigative Presets */}
      <div className="mt-2 flex flex-wrap gap-1">
        {LINK_LABEL_PRESETS.map((preset) => {
          const isCurrent = link.label === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => handlePresetClick(preset)}
              className={`rounded border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                isCurrent
                  ? 'border-[#D4A359]/50 bg-[#D4A359]/14 text-[#D4A359]'
                  : 'border-[#222831] bg-[#0B0D10] text-[#8B949E] hover:border-[#2E3642] hover:text-[#E6EDF3]'
              }`}
            >
              {preset}
            </button>
          );
        })}
      </div>

      {/* Tone toggles + Reverse Direction + Delete */}
      <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-[#222831] pt-2">
        <div
          role="group"
          aria-label="Connection tone"
          className="flex items-center gap-1"
        >
          {TONE_OPTIONS.map((opt) => {
            const active = link.tone === opt.tone;
            return (
              <button
                key={opt.tone}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateLink(link.id, { tone: opt.tone })}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? opt.activeClass
                    : 'border-transparent text-[#8B949E] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${opt.dotClass}`} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => onReverseLink(link.id)}
            aria-label="Reverse connection direction"
            title="Reverse direction"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={() => onDeleteLink(link.id)}
            aria-label="Delete connection"
            title="Delete connection"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#F85149]/15 hover:text-[#F85149]"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>
      </div>
    </div>
  );
}
