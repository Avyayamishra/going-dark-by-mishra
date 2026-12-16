import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Code2, MessageSquarePlus, X } from 'lucide-react';
import type { EvidenceCard as EvidenceCardModel } from '../../store/useEvidenceStore';
import type { AnchorSide, Size } from '../../utils/boardGeometry';

export interface EvidenceCardProps {
  card: EvidenceCardModel;
  isSelected: boolean;
  isDragging: boolean;
  isLinkMode: boolean;
  isLinkSource: boolean;
  isLinkTargetHover: boolean;
  isSqlOpen: boolean;
  onToggleSqlPopover: (cardId: string) => void;
  onPointerDownCard: (
    e: PointerEvent<HTMLElement>,
    card: EvidenceCardModel
  ) => void;
  onStartLinkDrag: (
    e: PointerEvent<HTMLButtonElement>,
    cardId: string,
    side: AnchorSide
  ) => void;
  onRemove: (cardId: string) => void;
  onUpdateTitle: (cardId: string, title: string) => void;
  onUpdateNote: (cardId: string, note: string) => void;
  onMeasure: (cardId: string, size: Size) => void;
}

const DEFAULT_VISIBLE_FIELDS = 4;

const CARD_WIDTH_CLASS: Record<EvidenceCardModel['type'], string> = {
  row: 'w-[272px]',
  cell: 'w-[224px]',
  note: 'w-[240px]',
};

const CARD_TYPE_TAG: Record<EvidenceCardModel['type'], string> = {
  row: 'ROW',
  cell: 'CELL',
  note: 'NOTE',
};

function formatFieldValue(val: unknown): { text: string; isNull: boolean } {
  if (val === null || val === undefined) {
    return { text: 'NULL', isNull: true };
  }
  return { text: String(val), isNull: false };
}

export function EvidenceCard({
  card,
  isSelected,
  isDragging,
  isLinkMode,
  isLinkSource,
  isLinkTargetHover,
  isSqlOpen,
  onToggleSqlPopover,
  onPointerDownCard,
  onStartLinkDrag,
  onRemove,
  onUpdateTitle,
  onUpdateNote,
  onMeasure,
}: EvidenceCardProps) {
  const articleRef = useRef<HTMLElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const annotationInputRef = useRef<HTMLInputElement | null>(null);

  const [expanded, setExpanded] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(card.title);
  const [editingAnnotation, setEditingAnnotation] = useState(false);
  const [annotationDraft, setAnnotationDraft] = useState(card.note ?? '');

  useEffect(() => {
    if (!editingTitle) {
      setTitleDraft(card.title);
    }
  }, [card.title, editingTitle]);

  useEffect(() => {
    if (!editingAnnotation) {
      setAnnotationDraft(card.note ?? '');
    }
  }, [card.note, editingAnnotation]);

  // Report live card dimensions so SVG connectors and group bounding boxes stay exact
  useLayoutEffect(() => {
    const el = articleRef.current;
    if (!el) return;

    const report = () => {
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      if (width > 0 && height > 0) {
        onMeasure(card.id, { width, height });
      }
    };

    report();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => report());
      observer.observe(el);
      return () => observer.disconnect();
    }
    return undefined;
  }, [card.id, onMeasure, expanded, card.note]);

  // Auto-size detective note textarea height
  useLayoutEffect(() => {
    if (card.type !== 'note') return;
    const ta = noteTextareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.max(68, ta.scrollHeight)}px`;
  }, [card.type, card.note]);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    if (editingAnnotation) {
      annotationInputRef.current?.focus();
    }
  }, [editingAnnotation]);

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== card.title) {
      onUpdateTitle(card.id, trimmed);
    } else {
      setTitleDraft(card.title);
    }
    setEditingTitle(false);
  };

  const handleTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      commitTitle();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setTitleDraft(card.title);
      setEditingTitle(false);
    }
  };

  const commitAnnotation = () => {
    const trimmed = annotationDraft.trim();
    if (trimmed !== (card.note ?? '').trim()) {
      onUpdateNote(card.id, trimmed);
    }
    setEditingAnnotation(false);
  };

  const handleAnnotationKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      commitAnnotation();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setAnnotationDraft(card.note ?? '');
      setEditingAnnotation(false);
    }
  };

  const rowColumns = card.columns ?? Object.keys(card.row ?? {});
  const visibleColumns = expanded
    ? rowColumns
    : rowColumns.slice(0, DEFAULT_VISIBLE_FIELDS);
  const hiddenCount = Math.max(0, rowColumns.length - DEFAULT_VISIBLE_FIELDS);

  const cellDisplay = formatFieldValue(card.cellValue);
  const hasSql = Boolean(card.sourceQuery && card.sourceQuery.trim());

  const borderClass = isLinkSource
    ? 'border-[#D4A359] ring-2 ring-[#D4A359]/30'
    : isLinkTargetHover
      ? 'border-[#D4A359] ring-2 ring-[#D4A359]/45'
      : isSelected || isDragging
        ? 'border-[#D4A359]'
        : 'border-[#222831] hover:border-[#2E3642]';

  const zIndexClass = isDragging
    ? 'z-40'
    : isSqlOpen
      ? 'z-30'
      : isSelected || isLinkSource
        ? 'z-20'
        : 'z-10';

  return (
    <article
      ref={articleRef}
      data-card-id={card.id}
      data-card-type={card.type}
      data-selected={isSelected ? 'true' : 'false'}
      data-testid={`evidence-card-${card.id}`}
      onPointerDown={(e) => onPointerDownCard(e, card)}
      style={{
        transform: `translate3d(${card.position.x}px, ${card.position.y}px, 0)`,
      }}
      className={`group/card pointer-events-auto absolute top-0 left-0 select-none rounded-md border bg-[#13171D] transition-[border-color,box-shadow] duration-150 ${CARD_WIDTH_CLASS[card.type]} ${borderClass} ${zIndexClass} ${
        isLinkMode
          ? 'cursor-crosshair'
          : isDragging
            ? 'cursor-grabbing'
            : 'cursor-grab'
      }`}
    >
      {/* Left & Right Connection Anchor Handles (hover / selected / link mode) */}
      <button
        type="button"
        aria-label={`Connect from left of ${card.title}`}
        title="Drag to connect to another card"
        onPointerDown={(e) => {
          e.stopPropagation();
          onStartLinkDrag(e, card.id, 'left');
        }}
        onClick={(e) => e.stopPropagation()}
        className={`absolute top-1/2 -left-[7px] z-20 flex h-3.5 w-3.5 -translate-y-1/2 cursor-crosshair items-center justify-center rounded-full border border-[#D4A359] bg-[#0B0D10] transition-opacity duration-150 hover:scale-110 hover:bg-[#D4A359] focus-visible:opacity-100 ${
          isSelected || isLinkMode || isLinkSource
            ? 'opacity-100'
            : 'opacity-0 group-hover/card:opacity-100'
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#D4A359]" />
      </button>

      <button
        type="button"
        aria-label={`Connect from right of ${card.title}`}
        title="Drag to connect to another card"
        onPointerDown={(e) => {
          e.stopPropagation();
          onStartLinkDrag(e, card.id, 'right');
        }}
        onClick={(e) => e.stopPropagation()}
        className={`absolute top-1/2 -right-[7px] z-20 flex h-3.5 w-3.5 -translate-y-1/2 cursor-crosshair items-center justify-center rounded-full border border-[#D4A359] bg-[#0B0D10] transition-opacity duration-150 hover:scale-110 hover:bg-[#D4A359] focus-visible:opacity-100 ${
          isSelected || isLinkMode || isLinkSource
            ? 'opacity-100'
            : 'opacity-0 group-hover/card:opacity-100'
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#D4A359]" />
      </button>

      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#222831] px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 font-mono text-[9px] font-medium tracking-[0.08em] text-[#656E78]">
            {CARD_TYPE_TAG[card.type]}
          </span>

          {editingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              value={titleDraft}
              aria-label={`Edit title for ${card.title}`}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={handleTitleKeyDown}
              className="min-w-0 flex-1 rounded border border-[#D4A359]/60 bg-[#0B0D10] px-1.5 py-0.5 text-xs font-medium text-[#E6EDF3] focus:outline-none"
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
                setEditingTitle(true);
              }}
              title="Double-click to rename card"
              className="min-w-0 flex-1 truncate text-left text-xs font-medium text-[#E6EDF3] hover:text-[#D4A359] focus:outline-none"
            >
              {card.title}
            </button>
          )}
        </div>

        {/* Hover-only Header Actions */}
        <div
          className={`flex shrink-0 items-center gap-0.5 transition-opacity duration-150 ${
            isSelected || isSqlOpen
              ? 'opacity-100'
              : 'opacity-0 group-hover/card:opacity-100 focus-within:opacity-100'
          }`}
        >
          {hasSql && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSqlPopover(card.id);
              }}
              aria-expanded={isSqlOpen}
              aria-label={`View source SQL for ${card.title}`}
              title="View source SQL"
              className={`inline-flex h-5 w-5 items-center justify-center rounded transition-colors ${
                isSqlOpen
                  ? 'bg-[#D4A359]/15 text-[#D4A359]'
                  : 'text-[#656E78] hover:bg-[#1B212B] hover:text-[#E6EDF3]'
              }`}
            >
              <Code2 className="h-3 w-3" strokeWidth={1.6} />
            </button>
          )}

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRemove(card.id);
            }}
            aria-label={`Unpin ${card.title}`}
            title={card.type === 'note' ? 'Delete note' : 'Unpin from board'}
            className="inline-flex h-5 w-5 items-center justify-center rounded text-[#656E78] transition-colors hover:bg-[#1B212B] hover:text-[#F85149]"
          >
            <X className="h-3 w-3" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Anchored Source SQL Popover */}
      {isSqlOpen && hasSql && (
        <div
          role="region"
          aria-label={`Source SQL for ${card.title}`}
          onPointerDown={(e) => e.stopPropagation()}
          className="border-b border-[#222831] bg-[#0B0D10] px-3 py-2"
        >
          <div className="mb-1 flex items-center justify-between text-[10px] text-[#656E78]">
            <span>Source query</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSqlPopover(card.id);
              }}
              aria-label="Close source SQL"
              className="text-[#656E78] hover:text-[#E6EDF3]"
            >
              Close
            </button>
          </div>
          <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px] leading-relaxed text-[#8B949E]">
            {card.sourceQuery}
          </pre>
        </div>
      )}

      {/* Card Body by Type */}
      {card.type === 'row' && (
        <div className="px-3 py-2.5">
          <dl className="space-y-1.5 font-mono text-[11px] tabular-nums">
            {visibleColumns.map((col) => {
              const formatted = formatFieldValue(card.row?.[col]);
              return (
                <div
                  key={col}
                  className="flex items-baseline justify-between gap-3 border-b border-[#222831]/60 pb-1 last:border-b-0 last:pb-0"
                >
                  <dt className="shrink-0 text-[#656E78]">{col}</dt>
                  <dd
                    title={formatted.text}
                    className="truncate text-right text-[#E6EDF3]"
                  >
                    {formatted.isNull ? (
                      <span className="inline-block rounded border border-[#222831] bg-[#0B0D10] px-1 py-0.2 text-[10px] italic text-[#656E78]">
                        NULL
                      </span>
                    ) : (
                      formatted.text
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>

          {hiddenCount > 0 && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }}
              aria-expanded={expanded}
              className="mt-2 font-mono text-[10px] text-[#8B949E] transition-colors hover:text-[#D4A359]"
            >
              {expanded ? 'Show less' : `+${hiddenCount} more`}
            </button>
          )}
        </div>
      )}

      {card.type === 'cell' && (
        <div className="px-3 py-2.5">
          <div className="truncate font-mono text-[10px] text-[#656E78]">
            {card.cellColumn ?? 'value'}
          </div>
          <div
            title={cellDisplay.text}
            className="mt-1 break-words font-mono text-sm font-medium leading-snug text-[#E6EDF3] tabular-nums"
          >
            {cellDisplay.isNull ? (
              <span className="inline-block rounded border border-[#222831] bg-[#0B0D10] px-1.5 py-0.5 text-xs italic text-[#656E78]">
                NULL
              </span>
            ) : (
              cellDisplay.text
            )}
          </div>
        </div>
      )}

      {card.type === 'note' && (
        <div className="px-3 py-2.5">
          <textarea
            ref={noteTextareaRef}
            value={card.note ?? ''}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdateNote(card.id, e.target.value)}
            aria-label={`Note content for ${card.title}`}
            rows={3}
            placeholder="Record a hypothesis, timeline gap, or motive..."
            className="w-full resize-none overflow-hidden rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-2 text-xs leading-relaxed text-[#C9D1D9] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
          />
        </div>
      )}

      {/* Quiet Inline Annotation Footer for Row & Cell cards */}
      {card.type !== 'note' && (
        <div
          className={
            editingAnnotation || (card.note && card.note.trim())
              ? 'border-t border-[#222831]/80 px-3 py-1.5'
              : 'px-3 pb-2 -mt-1 flex items-center justify-end'
          }
        >
          {editingAnnotation ? (
            <input
              ref={annotationInputRef}
              type="text"
              value={annotationDraft}
              aria-label={`Annotation for ${card.title}`}
              placeholder="Add detective note..."
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => setAnnotationDraft(e.target.value)}
              onBlur={commitAnnotation}
              onKeyDown={handleAnnotationKeyDown}
              className="w-full rounded border border-[#D4A359]/50 bg-[#0B0D10] px-2 py-1 text-[11px] text-[#E6EDF3] placeholder-[#656E78] focus:outline-none"
            />
          ) : card.note && card.note.trim() ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setEditingAnnotation(true);
              }}
              title="Edit detective annotation"
              className="block w-full truncate text-left text-[11px] text-[#D4A359]/90 transition-colors hover:text-[#D4A359]"
            >
              {card.note}
            </button>
          ) : (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setEditingAnnotation(true);
              }}
              className={`inline-flex items-center gap-1 text-[10px] text-[#656E78] transition-opacity duration-150 hover:text-[#D4A359] focus-visible:opacity-100 ${
                isSelected
                  ? 'opacity-85'
                  : 'opacity-0 group-hover/card:opacity-100'
              }`}
            >
              <MessageSquarePlus className="h-3 w-3 shrink-0" strokeWidth={1.6} />
              <span>+ Note</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
}
