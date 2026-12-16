import type {
  BoardViewport,
  EvidenceCard,
  EvidenceCardType,
  EvidenceGroup,
} from '../store/useEvidenceStore';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type AnchorSide = 'left' | 'right' | 'top' | 'bottom';

export interface CardAnchors {
  left: Point;
  right: Point;
  top: Point;
  bottom: Point;
}

export interface LinkGeometry {
  start: Point;
  end: Point;
  c1: Point;
  c2: Point;
  midpoint: Point;
  path: string;
  startSide: AnchorSide;
  endSide: AnchorSide;
}

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 1.5;

export const DEFAULT_CARD_SIZES: Record<EvidenceCardType, Size> = {
  row: { width: 272, height: 158 },
  cell: { width: 224, height: 92 },
  note: { width: 240, height: 148 },
};

export const DEFAULT_EMPTY_GROUP_SIZE: Size = { width: 340, height: 240 };
export const MIN_GROUP_SIZE: Size = { width: 220, height: 140 };

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) * 1000) / 1000;
}

export function getEstimatedCardSize(
  card: Pick<EvidenceCard, 'id' | 'type'>,
  measuredSizes?: Readonly<Record<string, Size>>
): Size {
  const measured = measuredSizes?.[card.id];
  if (measured && measured.width > 0 && measured.height > 0) {
    return measured;
  }
  return DEFAULT_CARD_SIZES[card.type] ?? DEFAULT_CARD_SIZES.row;
}

export function getCardRect(
  card: Pick<EvidenceCard, 'id' | 'type' | 'position'>,
  measuredSizes?: Readonly<Record<string, Size>>
): Rect {
  const size = getEstimatedCardSize(card, measuredSizes);
  return {
    x: card.position.x,
    y: card.position.y,
    width: size.width,
    height: size.height,
  };
}

export function getRectCenter(rect: Rect): Point {
  return {
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
  };
}

export function getCardAnchors(rect: Rect): CardAnchors {
  return {
    left: { x: rect.x, y: rect.y + rect.height / 2 },
    right: { x: rect.x + rect.width, y: rect.y + rect.height / 2 },
    top: { x: rect.x + rect.width / 2, y: rect.y },
    bottom: { x: rect.x + rect.width / 2, y: rect.y + rect.height },
  };
}

export function cubicBezierPoint(
  p0: Point,
  c1: Point,
  c2: Point,
  p3: Point,
  t: number
): Point {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: mt3 * p0.x + 3 * mt2 * t * c1.x + 3 * mt * t2 * c2.x + t3 * p3.x,
    y: mt3 * p0.y + 3 * mt2 * t * c1.y + 3 * mt * t2 * c2.y + t3 * p3.y,
  };
}

function sideNormal(side: AnchorSide): Point {
  switch (side) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'top':
      return { x: 0, y: -1 };
    case 'bottom':
      return { x: 0, y: 1 };
  }
}

function buildCurveFromAnchors(
  start: Point,
  startSide: AnchorSide,
  end: Point,
  endSide: AnchorSide
): LinkGeometry {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  const handleLen = Math.max(44, Math.min(180, dist * 0.38));

  const n1 = sideNormal(startSide);
  const n2 = sideNormal(endSide);

  const c1: Point = {
    x: start.x + n1.x * handleLen,
    y: start.y + n1.y * handleLen,
  };
  const c2: Point = {
    x: end.x + n2.x * handleLen,
    y: end.y + n2.y * handleLen,
  };

  const midpoint = cubicBezierPoint(start, c1, c2, end, 0.5);
  const path = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;

  return {
    start,
    end,
    c1,
    c2,
    midpoint,
    path,
    startSide,
    endSide,
  };
}

/**
 * Selects the cleanest edge anchor pair between two cards and returns the
 * cubic bezier SVG path + exact t=0.5 curve midpoint for label pill placement.
 */
export function computeLinkGeometry(fromRect: Rect, toRect: Rect): LinkGeometry {
  const fromCenter = getRectCenter(fromRect);
  const toCenter = getRectCenter(toRect);
  const dx = toCenter.x - fromCenter.x;
  const dy = toCenter.y - fromCenter.y;

  const fromAnchors = getCardAnchors(fromRect);
  const toAnchors = getCardAnchors(toRect);

  let startSide: AnchorSide;
  let endSide: AnchorSide;

  if (Math.abs(dx) >= Math.abs(dy) * 0.65) {
    if (dx >= 0) {
      startSide = 'right';
      endSide = 'left';
    } else {
      startSide = 'left';
      endSide = 'right';
    }
  } else if (dy >= 0) {
    startSide = 'bottom';
    endSide = 'top';
  } else {
    startSide = 'top';
    endSide = 'bottom';
  }

  return buildCurveFromAnchors(
    fromAnchors[startSide],
    startSide,
    toAnchors[endSide],
    endSide
  );
}

/**
 * Computes a live dashed bezier preview while dragging a connection from a card
 * handle toward a pointer location on the board.
 */
export function computeDraftLinkGeometry(
  start: Point,
  startSide: AnchorSide,
  targetPoint: Point
): LinkGeometry {
  const dx = targetPoint.x - start.x;
  const dy = targetPoint.y - start.y;
  let endSide: AnchorSide;
  if (Math.abs(dx) >= Math.abs(dy) * 0.65) {
    endSide = dx >= 0 ? 'left' : 'right';
  } else {
    endSide = dy >= 0 ? 'top' : 'bottom';
  }
  return buildCurveFromAnchors(start, startSide, targetPoint, endSide);
}

export function rectsIntersect(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x < b.x + b.width + margin &&
    a.x + a.width + margin > b.x &&
    a.y < b.y + b.height + margin &&
    a.y + a.height + margin > b.y
  );
}

export function isPointInGroup(
  point: Point,
  group: Pick<EvidenceGroup, 'position' | 'size'>
): boolean {
  return (
    point.x >= group.position.x &&
    point.x <= group.position.x + group.size.width &&
    point.y >= group.position.y &&
    point.y <= group.position.y + group.size.height
  );
}

/**
 * Returns the ID of the group whose bounds contain the card's center point.
 * When multiple groups overlap, prefers the smallest-area containing group.
 */
export function findContainingGroupId(
  cardRect: Rect,
  groups: readonly Pick<EvidenceGroup, 'id' | 'position' | 'size'>[]
): string | null {
  const center = getRectCenter(cardRect);
  const matching = groups.filter((group) => isPointInGroup(center, group));
  if (matching.length === 0) return null;
  if (matching.length === 1) return matching[0].id;

  matching.sort(
    (a, b) => a.size.width * a.size.height - b.size.width * b.size.height
  );
  return matching[0].id;
}

export interface GroupPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const DEFAULT_GROUP_PADDING: GroupPadding = {
  top: 48,
  right: 24,
  bottom: 24,
  left: 24,
};

/**
 * Computes a padded group frame tightly bounding the provided card rectangles.
 */
export function computeBoundingGroupRect(
  cardRects: readonly Rect[],
  padding: GroupPadding = DEFAULT_GROUP_PADDING
): { position: Point; size: Size } {
  if (cardRects.length === 0) {
    return {
      position: { x: 80, y: 80 },
      size: { ...DEFAULT_EMPTY_GROUP_SIZE },
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of cardRects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }

  const x = Math.round(minX - padding.left);
  const y = Math.round(minY - padding.top);
  const width = Math.max(
    MIN_GROUP_SIZE.width,
    Math.round(maxX - minX + padding.left + padding.right)
  );
  const height = Math.max(
    MIN_GROUP_SIZE.height,
    Math.round(maxY - minY + padding.top + padding.bottom)
  );

  return {
    position: { x, y },
    size: { width, height },
  };
}

/**
 * Assigns a clean, non-overlapping board position in a staggered grid/cascade
 * relative to existing cards so newly pinned rows/cells never stack invisibly.
 */
export function computeAutoPlacement(
  existingCards: readonly Pick<EvidenceCard, 'id' | 'type' | 'position'>[],
  newCardType: EvidenceCardType,
  measuredSizes?: Readonly<Record<string, Size>>,
  origin: Point = { x: 72, y: 76 }
): Point {
  const newSize = DEFAULT_CARD_SIZES[newCardType] ?? DEFAULT_CARD_SIZES.row;
  const existingRects = existingCards.map((card) =>
    getCardRect(card, measuredSizes)
  );

  if (existingRects.length === 0) {
    return { x: Math.round(origin.x), y: Math.round(origin.y) };
  }

  const colWidth = 304;
  const rowHeight = 196;
  const maxCols = 4;
  const margin = 20;

  for (let row = 0; row < 20; row += 1) {
    for (let col = 0; col < maxCols; col += 1) {
      const candidate: Rect = {
        x: Math.round(origin.x + col * colWidth + (row % 2) * 16),
        y: Math.round(origin.y + row * rowHeight),
        width: newSize.width,
        height: newSize.height,
      };
      const overlaps = existingRects.some((r) =>
        rectsIntersect(candidate, r, margin)
      );
      if (!overlaps) {
        return { x: candidate.x, y: candidate.y };
      }
    }
  }

  // Fallback diagonal cascade beyond grid
  const idx = existingCards.length;
  return {
    x: Math.round(origin.x + (idx % 6) * 40),
    y: Math.round(origin.y + Math.floor(idx / 6) * 40 + 48),
  };
}

export function screenToBoardPoint(
  screenPoint: Point,
  viewport: BoardViewport
): Point {
  return {
    x: (screenPoint.x - viewport.pan.x) / viewport.zoom,
    y: (screenPoint.y - viewport.pan.y) / viewport.zoom,
  };
}

export function boardToScreenPoint(
  boardPoint: Point,
  viewport: BoardViewport
): Point {
  return {
    x: boardPoint.x * viewport.zoom + viewport.pan.x,
    y: boardPoint.y * viewport.zoom + viewport.pan.y,
  };
}

/**
 * Zooms smoothly around the pointer position (relative to the board container)
 * so the point beneath the cursor remains stationary.
 */
export function computeZoomAroundPoint(
  viewport: BoardViewport,
  nextZoomRaw: number,
  cursorInContainer: Point
): BoardViewport {
  const nextZoom = clampZoom(nextZoomRaw);
  if (nextZoom === viewport.zoom) return viewport;

  const worldPoint = screenToBoardPoint(cursorInContainer, viewport);
  const nextPanX = cursorInContainer.x - worldPoint.x * nextZoom;
  const nextPanY = cursorInContainer.y - worldPoint.y * nextZoom;

  return {
    zoom: nextZoom,
    pan: {
      x: Math.round(nextPanX * 10) / 10,
      y: Math.round(nextPanY * 10) / 10,
    },
  };
}

/**
 * Computes a viewport pan & zoom that centers all cards and groups cleanly
 * inside the container with room for the bottom floating toolbar.
 */
export function computeFitViewViewport(
  cards: readonly Pick<EvidenceCard, 'id' | 'type' | 'position'>[],
  groups: readonly Pick<EvidenceGroup, 'position' | 'size'>[],
  containerSize: Size,
  measuredSizes?: Readonly<Record<string, Size>>
): BoardViewport {
  if (
    containerSize.width <= 0 ||
    containerSize.height <= 0 ||
    (cards.length === 0 && groups.length === 0)
  ) {
    return { pan: { x: 0, y: 0 }, zoom: 1 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const card of cards) {
    const r = getCardRect(card, measuredSizes);
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }

  for (const group of groups) {
    if (group.position.x < minX) minX = group.position.x;
    if (group.position.y < minY) minY = group.position.y;
    if (group.position.x + group.size.width > maxX) {
      maxX = group.position.x + group.size.width;
    }
    if (group.position.y + group.size.height > maxY) {
      maxY = group.position.y + group.size.height;
    }
  }

  const contentWidth = Math.max(1, maxX - minX);
  const contentHeight = Math.max(1, maxY - minY);

  const padX = 72;
  const padTop = 64;
  const padBottom = 104; // leave space for bottom floating toolbar

  const availW = Math.max(160, containerSize.width - padX * 2);
  const availH = Math.max(140, containerSize.height - padTop - padBottom);

  const fitScale = Math.min(availW / contentWidth, availH / contentHeight, 1.15);
  const zoom = clampZoom(fitScale);

  const contentCenterX = minX + contentWidth / 2;
  const contentCenterY = minY + contentHeight / 2;
  const targetCenterX = containerSize.width / 2;
  const targetCenterY = padTop + availH / 2;

  return {
    zoom,
    pan: {
      x: Math.round(targetCenterX - contentCenterX * zoom),
      y: Math.round(targetCenterY - contentCenterY * zoom),
    },
  };
}
