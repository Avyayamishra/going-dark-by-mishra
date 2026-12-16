import type {
  EvidenceCard,
  EvidenceLink,
  EvidenceLinkTone,
} from '../../store/useEvidenceStore';
import {
  type AnchorSide,
  type LinkGeometry,
  type Point,
  type Size,
  computeDraftLinkGeometry,
  computeLinkGeometry,
  getCardRect,
} from '../../utils/boardGeometry';

export interface DraftLinkState {
  fromCardId: string;
  startPoint: Point;
  startSide: AnchorSide;
  currentPoint: Point;
  hoveredTargetId: string | null;
}

export interface ComputedLinkItem {
  link: EvidenceLink;
  geometry: LinkGeometry;
}

export interface ConnectionLayerProps {
  cards: readonly EvidenceCard[];
  links: readonly EvidenceLink[];
  measuredSizes: Readonly<Record<string, Size>>;
  selectedLinkId: string | null;
  draftLink: DraftLinkState | null;
  onSelectLink: (linkId: string) => void;
}

const TONE_STROKE: Record<EvidenceLinkTone, string> = {
  neutral: '#6E7681',
  contradiction: '#F85149',
  confirmed: '#3FB950',
};

const TONE_PILL_STYLE: Record<EvidenceLinkTone, string> = {
  neutral: 'border-[#222831] text-[#8B949E] hover:border-[#6E7681] hover:text-[#E6EDF3]',
  contradiction:
    'border-[#F85149]/45 text-[#F85149] hover:border-[#F85149]',
  confirmed:
    'border-[#3FB950]/45 text-[#3FB950] hover:border-[#3FB950]',
};

export function ConnectionLayer({
  cards,
  links,
  measuredSizes,
  selectedLinkId,
  draftLink,
  onSelectLink,
}: ConnectionLayerProps) {
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  const computedLinks: ComputedLinkItem[] = [];
  for (const link of links) {
    const fromCard = cardMap.get(link.fromCardId);
    const toCard = cardMap.get(link.toCardId);
    if (!fromCard || !toCard) continue;
    const fromRect = getCardRect(fromCard, measuredSizes);
    const toRect = getCardRect(toCard, measuredSizes);
    computedLinks.push({
      link,
      geometry: computeLinkGeometry(fromRect, toRect),
    });
  }

  let draftGeom: LinkGeometry | null = null;
  if (draftLink) {
    const hoveredTarget = draftLink.hoveredTargetId
      ? cardMap.get(draftLink.hoveredTargetId)
      : null;
    if (hoveredTarget) {
      const fromCard = cardMap.get(draftLink.fromCardId);
      if (fromCard) {
        draftGeom = computeLinkGeometry(
          getCardRect(fromCard, measuredSizes),
          getCardRect(hoveredTarget, measuredSizes)
        );
      }
    }
    if (!draftGeom) {
      draftGeom = computeDraftLinkGeometry(
        draftLink.startPoint,
        draftLink.startSide,
        draftLink.currentPoint
      );
    }
  }

  return (
    <>
      {/* SVG Bezier Curves & Directional Arrowheads */}
      <svg
        aria-hidden="true"
        data-testid="connection-svg-layer"
        className="pointer-events-none absolute inset-0 z-[5] h-full w-full overflow-visible"
      >
        <defs>
          {(
            [
              ['neutral', '#6E7681'],
              ['contradiction', '#F85149'],
              ['confirmed', '#3FB950'],
              ['selected', '#D4A359'],
              ['draft', '#D4A359'],
            ] as const
          ).map(([key, color]) => (
            <marker
              key={key}
              id={`arrow-${key}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill={color} />
            </marker>
          ))}
        </defs>

        {computedLinks.map(({ link, geometry }) => {
          const isSelected = selectedLinkId === link.id;
          const stroke = isSelected ? '#D4A359' : TONE_STROKE[link.tone];
          const markerKey = isSelected ? 'selected' : link.tone;

          return (
            <g key={link.id} data-link-id={link.id}>
              {/* Wide transparent click target for effortless selection */}
              <path
                d={geometry.path}
                fill="none"
                stroke="transparent"
                strokeWidth="16"
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectLink(link.id);
                }}
              />

              {/* Crisp bezier connector */}
              <path
                d={geometry.path}
                fill="none"
                stroke={stroke}
                strokeOpacity={isSelected ? 0.95 : 0.78}
                strokeWidth={isSelected ? 2 : 1.5}
                markerEnd={`url(#arrow-${markerKey})`}
              />

              {/* Subtle start anchor dot */}
              <circle
                cx={geometry.start.x}
                cy={geometry.start.y}
                r="2.5"
                fill={stroke}
                fillOpacity="0.85"
              />
            </g>
          );
        })}

        {/* Live dashed amber draft bezier while dragging from a connection handle */}
        {draftGeom && (
          <g data-testid="draft-connection-line">
            <path
              d={draftGeom.path}
              fill="none"
              stroke="#D4A359"
              strokeOpacity="0.85"
              strokeWidth="1.75"
              strokeDasharray="5 4"
              markerEnd="url(#arrow-draft)"
            />
            <circle
              cx={draftGeom.start.x}
              cy={draftGeom.start.y}
              r="3"
              fill="#D4A359"
            />
          </g>
        )}
      </svg>

      {/* Midpoint Label Pills Layer */}
      {computedLinks.map(({ link, geometry }) => {
        const isSelected = selectedLinkId === link.id;
        const hasLabel = link.label.trim().length > 0;

        return (
          <button
            key={link.id}
            type="button"
            data-testid={`link-pill-${link.id}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onSelectLink(link.id);
            }}
            aria-label={
              hasLabel
                ? `Edit connection label: ${link.label}`
                : 'Add connection label'
            }
            style={{
              left: `${geometry.midpoint.x}px`,
              top: `${geometry.midpoint.y}px`,
            }}
            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border bg-[#0B0D10] px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
              isSelected
                ? 'z-[25] border-[#D4A359] text-[#D4A359]'
                : `z-[8] ${TONE_PILL_STYLE[link.tone]}`
            }`}
          >
            {hasLabel ? link.label : 'Label…'}
          </button>
        );
      })}
    </>
  );
}
