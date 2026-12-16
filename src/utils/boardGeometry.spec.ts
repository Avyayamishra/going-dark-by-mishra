import { describe, expect, it } from 'vitest';
import type { EvidenceCard, EvidenceGroup } from '../store/useEvidenceStore';
import {
  DEFAULT_CARD_SIZES,
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  computeAutoPlacement,
  computeBoundingGroupRect,
  computeDraftLinkGeometry,
  computeFitViewViewport,
  computeLinkGeometry,
  computeZoomAroundPoint,
  cubicBezierPoint,
  findContainingGroupId,
  getCardAnchors,
  getCardRect,
  isPointInGroup,
  rectsIntersect,
  screenToBoardPoint,
} from './boardGeometry';

describe('boardGeometry', () => {
  it('computes right-to-left horizontal bezier anchors and exact midpoint', () => {
    const leftCard = { x: 100, y: 100, width: 200, height: 100 };
    const rightCard = { x: 500, y: 100, width: 200, height: 100 };

    const geom = computeLinkGeometry(leftCard, rightCard);

    expect(geom.startSide).toBe('right');
    expect(geom.endSide).toBe('left');
    expect(geom.start).toEqual({ x: 300, y: 150 });
    expect(geom.end).toEqual({ x: 500, y: 150 });
    expect(geom.midpoint.x).toBeCloseTo(400, 3);
    expect(geom.midpoint.y).toBeCloseTo(150, 3);
    expect(geom.path.startsWith('M 300.0 150.0 C')).toBe(true);
  });

  it('computes left-to-right and vertical anchor pairs based on relative card placement', () => {
    const a = { x: 600, y: 100, width: 200, height: 100 };
    const b = { x: 100, y: 120, width: 200, height: 100 };
    const reverseHoriz = computeLinkGeometry(a, b);
    expect(reverseHoriz.startSide).toBe('left');
    expect(reverseHoriz.endSide).toBe('right');

    const topCard = { x: 200, y: 60, width: 200, height: 100 };
    const bottomCard = { x: 210, y: 420, width: 200, height: 100 };
    const vert = computeLinkGeometry(topCard, bottomCard);
    expect(vert.startSide).toBe('bottom');
    expect(vert.endSide).toBe('top');
    expect(vert.start).toEqual({ x: 300, y: 160 });
    expect(vert.end).toEqual({ x: 310, y: 420 });
  });

  it('evaluates cubic bezier midpoint accurately at t=0.5', () => {
    const mid = cubicBezierPoint(
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 200 },
      { x: 200, y: 200 },
      0.5
    );
    expect(mid.x).toBeCloseTo(100, 5);
    expect(mid.y).toBeCloseTo(100, 5);
  });

  it('builds draft link curve from handle anchor to cursor', () => {
    const anchors = getCardAnchors({ x: 50, y: 80, width: 240, height: 120 });
    const draft = computeDraftLinkGeometry(anchors.right, 'right', {
      x: 520,
      y: 260,
    });
    expect(draft.start).toEqual({ x: 290, y: 140 });
    expect(draft.end).toEqual({ x: 520, y: 260 });
    expect(draft.endSide).toBe('left');
  });

  it('detects point containment and chooses smallest overlapping group', () => {
    const outer: Pick<EvidenceGroup, 'id' | 'position' | 'size'> = {
      id: 'g-outer',
      position: { x: 0, y: 0 },
      size: { width: 800, height: 600 },
    };
    const inner: Pick<EvidenceGroup, 'id' | 'position' | 'size'> = {
      id: 'g-inner',
      position: { x: 100, y: 100 },
      size: { width: 300, height: 220 },
    };

    expect(isPointInGroup({ x: 200, y: 200 }, inner)).toBe(true);
    expect(isPointInGroup({ x: 50, y: 50 }, inner)).toBe(false);

    const cardInsideInner = { x: 150, y: 150, width: 100, height: 80 };
    expect(findContainingGroupId(cardInsideInner, [outer, inner])).toBe(
      'g-inner'
    );

    const cardOnlyInOuter = { x: 550, y: 400, width: 100, height: 80 };
    expect(findContainingGroupId(cardOnlyInOuter, [outer, inner])).toBe(
      'g-outer'
    );

    const cardOutsideAll = { x: 950, y: 800, width: 100, height: 80 };
    expect(findContainingGroupId(cardOutsideAll, [outer, inner])).toBeNull();
  });

  it('computes a padded bounding group frame around multiple cards', () => {
    const bounds = computeBoundingGroupRect([
      { x: 100, y: 120, width: 272, height: 150 },
      { x: 420, y: 200, width: 224, height: 92 },
    ]);

    expect(bounds.position).toEqual({ x: 76, y: 72 });
    expect(bounds.size.width).toBe(592); // (644 - 100) + 24 + 24
    expect(bounds.size.height).toBe(244); // (292 - 120) + 48 + 24
  });

  it('places sequentially pinned cards in non-overlapping positions', () => {
    const cards: Array<Pick<EvidenceCard, 'id' | 'type' | 'position'>> = [];

    for (let i = 0; i < 8; i += 1) {
      const type = i % 3 === 1 ? 'cell' : 'row';
      const pos = computeAutoPlacement(cards, type);
      const newRect = {
        x: pos.x,
        y: pos.y,
        width: DEFAULT_CARD_SIZES[type].width,
        height: DEFAULT_CARD_SIZES[type].height,
      };

      for (const existing of cards) {
        const existingRect = getCardRect(existing);
        expect(rectsIntersect(newRect, existingRect, 0)).toBe(false);
      }

      cards.push({ id: `c-${i}`, type, position: pos });
    }
  });

  it('clamps zoom to [0.5, 1.5] and keeps cursor board coordinate anchored during zoom', () => {
    expect(clampZoom(0.1)).toBe(MIN_ZOOM);
    expect(clampZoom(3.2)).toBe(MAX_ZOOM);
    expect(clampZoom(1.125)).toBe(1.125);

    const initial = { pan: { x: 120, y: -40 }, zoom: 1 };
    const cursor = { x: 480, y: 300 };
    const worldBefore = screenToBoardPoint(cursor, initial);
    const zoomed = computeZoomAroundPoint(initial, 1.35, cursor);
    const worldAfter = screenToBoardPoint(cursor, zoomed);

    expect(zoomed.zoom).toBe(1.35);
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 1);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 1);
  });

  it('computes Fit View viewport centering all cards and groups cleanly', () => {
    const cards: Array<Pick<EvidenceCard, 'id' | 'type' | 'position'>> = [
      { id: 'c1', type: 'row', position: { x: 800, y: 600 } },
      { id: 'c2', type: 'cell', position: { x: 1200, y: 700 } },
    ];
    const groups: Array<Pick<EvidenceGroup, 'position' | 'size'>> = [];

    const fit = computeFitViewViewport(cards, groups, {
      width: 1200,
      height: 800,
    });

    expect(fit.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    expect(fit.zoom).toBeLessThanOrEqual(MAX_ZOOM);

    // Content center should project near horizontal center of the 1200px container
    const minX = 800;
    const maxX = 1200 + DEFAULT_CARD_SIZES.cell.width;
    const contentCenterX = (minX + maxX) / 2;
    const projectedX = contentCenterX * fit.zoom + fit.pan.x;
    expect(Math.abs(projectedX - 600)).toBeLessThanOrEqual(2);
  });
});
