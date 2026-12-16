import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type {
  BoardViewport,
  CreateGroupOptions,
  CreateLinkInput,
  EvidenceCard as EvidenceCardModel,
  EvidenceGroup,
  EvidenceGroupTone,
  EvidenceLink,
} from '../../store/useEvidenceStore';
import {
  DEFAULT_CARD_SIZES,
  DEFAULT_EMPTY_GROUP_SIZE,
  MIN_GROUP_SIZE,
  type AnchorSide,
  type Point,
  type Rect,
  type Size,
  boardToScreenPoint,
  computeFitViewViewport,
  computeLinkGeometry,
  computeZoomAroundPoint,
  findContainingGroupId,
  getCardAnchors,
  getCardRect,
  rectsIntersect,
  screenToBoardPoint,
} from '../../utils/boardGeometry';
import { BoardToolbar } from './BoardToolbar';
import { ConnectionLayer, type DraftLinkState } from './ConnectionLayer';
import { EvidenceCard } from './EvidenceCard';
import { EvidenceGroupNode } from './EvidenceGroupNode';
import { LinkLabelPopover } from './LinkLabelPopover';

export interface EvidenceBoardProps {
  cards: EvidenceCardModel[];
  groups: EvidenceGroup[];
  links: EvidenceLink[];
  viewport: BoardViewport;
  onAddNote: (position?: Point) => EvidenceCardModel;
  onUpdateCard: (
    cardId: string,
    patch: Partial<
      Pick<EvidenceCardModel, 'title' | 'note' | 'position' | 'groupId'>
    >
  ) => void;
  onMoveCards: (
    updates: readonly { id: string; position: Point; groupId?: string | null }[]
  ) => void;
  onRemoveCards: (cardIds: readonly string[]) => void;
  onCreateGroup: (options?: CreateGroupOptions) => EvidenceGroup;
  onUpdateGroup: (
    groupId: string,
    patch: Partial<Pick<EvidenceGroup, 'label' | 'position' | 'size' | 'tone'>>
  ) => void;
  onMoveGroupWithMembers: (groupId: string, nextPosition: Point) => void;
  onUngroup: (groupId: string) => void;
  onAddLink: (input: CreateLinkInput) => {
    link: EvidenceLink | null;
    existingLinkId?: string;
  };
  onUpdateLink: (
    linkId: string,
    patch: Partial<Pick<EvidenceLink, 'label' | 'tone'>>
  ) => void;
  onReverseLink: (linkId: string) => void;
  onRemoveLinks: (linkIds: readonly string[]) => void;
  onViewportChange: (
    next: BoardViewport | ((prev: BoardViewport) => BoardViewport)
  ) => void;
  shortcutsDisabled?: boolean;
}

type ActiveInteraction =
  | {
      kind: 'pan';
      pointerId: number;
      startClient: Point;
      origPan: Point;
    }
  | {
      kind: 'drag-cards';
      pointerId: number;
      primaryCardId: string;
      startClient: Point;
      origins: Record<string, Point>;
      hasMoved: boolean;
    }
  | {
      kind: 'drag-group';
      pointerId: number;
      groupId: string;
      startClient: Point;
      origPos: Point;
    }
  | {
      kind: 'resize-group';
      pointerId: number;
      groupId: string;
      startClient: Point;
      origSize: Size;
    }
  | {
      kind: 'drag-link';
      pointerId: number;
      fromCardId: string;
      startPoint: Point;
      startSide: AnchorSide;
    }
  | {
      kind: 'marquee';
      pointerId: number;
      startBoard: Point;
      currentBoard: Point;
    };

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return Boolean(
    el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable ||
      el.closest('.cm-editor')
  );
}

export function EvidenceBoard({
  cards,
  groups,
  links,
  viewport,
  onAddNote,
  onUpdateCard,
  onMoveCards,
  onRemoveCards,
  onCreateGroup,
  onUpdateGroup,
  onMoveGroupWithMembers,
  onUngroup,
  onAddLink,
  onUpdateLink,
  onReverseLink,
  onRemoveLinks,
  onViewportChange,
  shortcutsDisabled = false,
}: EvidenceBoardProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const interactionRef = useRef<ActiveInteraction | null>(null);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const [containerSize, setContainerSize] = useState<Size>({
    width: 960,
    height: 680,
  });
  const [measuredSizes, setMeasuredSizes] = useState<Record<string, Size>>({});

  // Selection & transient interaction states
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [openSqlCardId, setOpenSqlCardId] = useState<string | null>(null);

  // Link creation states
  const [isLinkMode, setIsLinkMode] = useState(false);
  const [linkSourceCardId, setLinkSourceCardId] = useState<string | null>(null);
  const [draftLink, setDraftLink] = useState<DraftLinkState | null>(null);

  // Visual drag feedback
  const [isPanning, setIsPanning] = useState(false);
  const [draggingCardIdSet, setDraggingCardIdSet] = useState<Set<string>>(
    () => new Set()
  );
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const [hoveredDropGroupId, setHoveredDropGroupId] = useState<string | null>(
    null
  );
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null);
  const [animateViewport, setAnimateViewport] = useState(false);
  const animateTimerRef = useRef<number | null>(null);

  const selectedCardSet = useMemo(
    () => new Set(selectedCardIds),
    [selectedCardIds]
  );

  // Keep selections clean if cards/groups/links are removed externally (e.g., unpinned from table)
  useEffect(() => {
    const validCards = new Set(cards.map((c) => c.id));
    setSelectedCardIds((prev) => {
      const filtered = prev.filter((id) => validCards.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
    if (linkSourceCardId && !validCards.has(linkSourceCardId)) {
      setLinkSourceCardId(null);
    }
    if (openSqlCardId && !validCards.has(openSqlCardId)) {
      setOpenSqlCardId(null);
    }
  }, [cards, linkSourceCardId, openSqlCardId]);

  useEffect(() => {
    if (selectedGroupId && !groups.some((g) => g.id === selectedGroupId)) {
      setSelectedGroupId(null);
    }
  }, [groups, selectedGroupId]);

  useEffect(() => {
    if (selectedLinkId && !links.some((l) => l.id === selectedLinkId)) {
      setSelectedLinkId(null);
    }
  }, [links, selectedLinkId]);

  // Measure board container for accurate Fit View, wheel zoom, and popover clamping
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateSize());
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, []);

  // Non-passive wheel listener so trackpad pinch & mouse wheel zoom smoothly around pointer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // Allow scrolling inside an open SQL popover or note textarea without zooming the board
      const target = e.target as HTMLElement | null;
      if (target?.closest('pre, textarea')) {
        return;
      }

      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorInContainer: Point = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };

      const sensitivity = e.ctrlKey ? 0.008 : 0.0016;
      const factor = Math.exp(-e.deltaY * sensitivity);

      onViewportChange((prev) =>
        computeZoomAroundPoint(prev, prev.zoom * factor, cursorInContainer)
      );
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [onViewportChange]);

  useEffect(() => {
    return () => {
      if (animateTimerRef.current !== null) {
        window.clearTimeout(animateTimerRef.current);
      }
    };
  }, []);

  // Keyboard shortcuts: Delete/Backspace & Escape when board is active and not typing
  useEffect(() => {
    if (shortcutsDisabled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      if (e.key === 'Escape') {
        if (
          isLinkMode ||
          linkSourceCardId ||
          draftLink ||
          selectedLinkId ||
          openSqlCardId ||
          selectedCardIds.length > 0 ||
          selectedGroupId
        ) {
          e.preventDefault();
          setIsLinkMode(false);
          setLinkSourceCardId(null);
          setDraftLink(null);
          setSelectedLinkId(null);
          setOpenSqlCardId(null);
          setSelectedCardIds([]);
          setSelectedGroupId(null);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedLinkId) {
          e.preventDefault();
          onRemoveLinks([selectedLinkId]);
          setSelectedLinkId(null);
          return;
        }
        if (selectedGroupId) {
          e.preventDefault();
          onUngroup(selectedGroupId);
          setSelectedGroupId(null);
          return;
        }
        if (selectedCardIds.length > 0) {
          e.preventDefault();
          onRemoveCards(selectedCardIds);
          setSelectedCardIds([]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isLinkMode,
    linkSourceCardId,
    draftLink,
    selectedLinkId,
    openSqlCardId,
    selectedCardIds,
    selectedGroupId,
    shortcutsDisabled,
    onRemoveLinks,
    onUngroup,
    onRemoveCards,
  ]);

  const handleMeasureCard = useCallback((cardId: string, size: Size) => {
    setMeasuredSizes((prev) => {
      const existing = prev[cardId];
      if (
        existing &&
        Math.abs(existing.width - size.width) < 1 &&
        Math.abs(existing.height - size.height) < 1
      ) {
        return prev;
      }
      return { ...prev, [cardId]: size };
    });
  }, []);

  const triggerSmoothViewport = useCallback(
    (next: BoardViewport) => {
      setAnimateViewport(true);
      onViewportChange(next);
      if (animateTimerRef.current !== null) {
        window.clearTimeout(animateTimerRef.current);
      }
      animateTimerRef.current = window.setTimeout(() => {
        setAnimateViewport(false);
      }, 220);
    },
    [onViewportChange]
  );

  const getViewportCenterBoardPoint = useCallback((): Point => {
    return screenToBoardPoint(
      { x: containerSize.width / 2, y: containerSize.height / 2 },
      viewportRef.current
    );
  }, [containerSize.height, containerSize.width]);

  const getBoardPointFromClient = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: clientX, y: clientY };
      return screenToBoardPoint(
        { x: clientX - rect.left, y: clientY - rect.top },
        viewportRef.current
      );
    },
    []
  );

  const captureBoardPointer = (pointerId: number) => {
    try {
      containerRef.current?.setPointerCapture(pointerId);
    } catch {
      // Ignore synthetic events in headless environments without active pointer
    }
  };

  const releaseBoardPointer = (pointerId: number) => {
    try {
      if (containerRef.current?.hasPointerCapture(pointerId)) {
        containerRef.current.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore
    }
  };

  // Canvas background pointer down: Pan OR Shift+Drag Marquee selection
  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;

    setSelectedLinkId(null);
    setOpenSqlCardId(null);

    if (isLinkMode) {
      setLinkSourceCardId(null);
      return;
    }

    if (e.shiftKey) {
      const startBoard = getBoardPointFromClient(e.clientX, e.clientY);
      captureBoardPointer(e.pointerId);
      interactionRef.current = {
        kind: 'marquee',
        pointerId: e.pointerId,
        startBoard,
        currentBoard: startBoard,
      };
      setMarqueeRect({ x: startBoard.x, y: startBoard.y, width: 0, height: 0 });
      setSelectedGroupId(null);
      return;
    }

    setSelectedCardIds([]);
    setSelectedGroupId(null);
    captureBoardPointer(e.pointerId);
    setIsPanning(true);
    interactionRef.current = {
      kind: 'pan',
      pointerId: e.pointerId,
      startClient: { x: e.clientX, y: e.clientY },
      origPan: { ...viewportRef.current.pan },
    };
  };

  // Card pointer down: Link Mode selection OR Select/Multi-select + Drag
  const handleCardPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, card: EvidenceCardModel) => {
      if (e.button !== 0) return;
      e.stopPropagation();

      setSelectedLinkId(null);
      setSelectedGroupId(null);

      // Toolbar click-to-connect Link Mode: Card A -> Card B
      if (isLinkMode) {
        if (!linkSourceCardId) {
          setLinkSourceCardId(card.id);
          setSelectedCardIds([card.id]);
          return;
        }
        if (linkSourceCardId === card.id) {
          setLinkSourceCardId(null);
          return;
        }
        const outcome = onAddLink({
          fromCardId: linkSourceCardId,
          toCardId: card.id,
        });
        const targetLinkId = outcome.link?.id ?? outcome.existingLinkId ?? null;
        setLinkSourceCardId(null);
        setIsLinkMode(false);
        setSelectedCardIds([]);
        if (targetLinkId) {
          setSelectedLinkId(targetLinkId);
        }
        return;
      }

      let nextSelection: string[];
      if (e.shiftKey) {
        if (selectedCardSet.has(card.id)) {
          nextSelection = selectedCardIds.filter((id) => id !== card.id);
          setSelectedCardIds(nextSelection);
          return;
        }
        nextSelection = [...selectedCardIds, card.id];
        setSelectedCardIds(nextSelection);
      } else if (selectedCardSet.has(card.id)) {
        nextSelection = selectedCardIds;
      } else {
        nextSelection = [card.id];
        setSelectedCardIds(nextSelection);
      }

      const origins: Record<string, Point> = {};
      for (const id of nextSelection) {
        const match = cards.find((c) => c.id === id);
        if (match) {
          origins[id] = { ...match.position };
        }
      }

      captureBoardPointer(e.pointerId);
      setDraggingCardIdSet(new Set(nextSelection));
      interactionRef.current = {
        kind: 'drag-cards',
        pointerId: e.pointerId,
        primaryCardId: card.id,
        startClient: { x: e.clientX, y: e.clientY },
        origins,
        hasMoved: false,
      };
    },
    [
      cards,
      isLinkMode,
      linkSourceCardId,
      onAddLink,
      selectedCardIds,
      selectedCardSet,
    ]
  );

  // Start dragging a connection line directly from a card's left/right anchor dot
  const handleStartLinkDrag = useCallback(
    (
      e: ReactPointerEvent<HTMLButtonElement>,
      fromCardId: string,
      side: AnchorSide
    ) => {
      if (e.button !== 0) return;
      e.stopPropagation();

      const fromCard = cards.find((c) => c.id === fromCardId);
      if (!fromCard) return;

      const anchors = getCardAnchors(getCardRect(fromCard, measuredSizes));
      const startPoint = anchors[side];
      const currentPoint = getBoardPointFromClient(e.clientX, e.clientY);

      setSelectedLinkId(null);
      setOpenSqlCardId(null);
      captureBoardPointer(e.pointerId);

      interactionRef.current = {
        kind: 'drag-link',
        pointerId: e.pointerId,
        fromCardId,
        startPoint,
        startSide: side,
      };

      setDraftLink({
        fromCardId,
        startPoint,
        startSide: side,
        currentPoint,
        hoveredTargetId: null,
      });
    },
    [cards, getBoardPointFromClient, measuredSizes]
  );

  // Group header drag (moves group + all member cards together)
  const handleGroupPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, group: EvidenceGroup) => {
      if (e.button !== 0) return;
      e.stopPropagation();

      setSelectedCardIds([]);
      setSelectedLinkId(null);
      setOpenSqlCardId(null);
      setSelectedGroupId(group.id);

      captureBoardPointer(e.pointerId);
      setDraggingGroupId(group.id);
      interactionRef.current = {
        kind: 'drag-group',
        pointerId: e.pointerId,
        groupId: group.id,
        startClient: { x: e.clientX, y: e.clientY },
        origPos: { ...group.position },
      };
    },
    []
  );

  // Group bottom-right resize handle
  const handleGroupResizePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, group: EvidenceGroup) => {
      if (e.button !== 0) return;
      e.stopPropagation();

      setSelectedGroupId(group.id);
      captureBoardPointer(e.pointerId);
      interactionRef.current = {
        kind: 'resize-group',
        pointerId: e.pointerId,
        groupId: group.id,
        startClient: { x: e.clientX, y: e.clientY },
        origSize: { ...group.size },
      };
    },
    []
  );

  // Unified high-frequency pointermove handler (60fps)
  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const active = interactionRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    const zoom = viewportRef.current.zoom;

    if (active.kind === 'pan') {
      const dx = e.clientX - active.startClient.x;
      const dy = e.clientY - active.startClient.y;
      onViewportChange((prev) => ({
        ...prev,
        pan: {
          x: Math.round(active.origPan.x + dx),
          y: Math.round(active.origPan.y + dy),
        },
      }));
      return;
    }

    if (active.kind === 'drag-cards') {
      const dx = (e.clientX - active.startClient.x) / zoom;
      const dy = (e.clientY - active.startClient.y) / zoom;
      if (!active.hasMoved && Math.hypot(dx, dy) < 2) return;
      active.hasMoved = true;

      const updates = Object.entries(active.origins).map(([id, orig]) => ({
        id,
        position: {
          x: Math.round(orig.x + dx),
          y: Math.round(orig.y + dy),
        },
      }));
      onMoveCards(updates);

      // Highlight drop-target group based on primary dragged card center
      const primaryCard = cards.find((c) => c.id === active.primaryCardId);
      const primaryOrig = active.origins[active.primaryCardId];
      if (primaryCard && primaryOrig) {
        const nextRect = getCardRect(
          {
            id: primaryCard.id,
            type: primaryCard.type,
            position: {
              x: Math.round(primaryOrig.x + dx),
              y: Math.round(primaryOrig.y + dy),
            },
          },
          measuredSizes
        );
        setHoveredDropGroupId(findContainingGroupId(nextRect, groups));
      }
      return;
    }

    if (active.kind === 'drag-group') {
      const dx = (e.clientX - active.startClient.x) / zoom;
      const dy = (e.clientY - active.startClient.y) / zoom;
      onMoveGroupWithMembers(active.groupId, {
        x: Math.round(active.origPos.x + dx),
        y: Math.round(active.origPos.y + dy),
      });
      return;
    }

    if (active.kind === 'resize-group') {
      const dx = (e.clientX - active.startClient.x) / zoom;
      const dy = (e.clientY - active.startClient.y) / zoom;
      onUpdateGroup(active.groupId, {
        size: {
          width: Math.max(
            MIN_GROUP_SIZE.width,
            Math.round(active.origSize.width + dx)
          ),
          height: Math.max(
            MIN_GROUP_SIZE.height,
            Math.round(active.origSize.height + dy)
          ),
        },
      });
      return;
    }

    if (active.kind === 'drag-link') {
      const boardPt = getBoardPointFromClient(e.clientX, e.clientY);
      let hoveredTargetId: string | null = null;
      for (const candidate of cards) {
        if (candidate.id === active.fromCardId) continue;
        const rect = getCardRect(candidate, measuredSizes);
        if (
          boardPt.x >= rect.x - 8 &&
          boardPt.x <= rect.x + rect.width + 8 &&
          boardPt.y >= rect.y - 8 &&
          boardPt.y <= rect.y + rect.height + 8
        ) {
          hoveredTargetId = candidate.id;
          break;
        }
      }
      setDraftLink({
        fromCardId: active.fromCardId,
        startPoint: active.startPoint,
        startSide: active.startSide,
        currentPoint: boardPt,
        hoveredTargetId,
      });
      return;
    }

    if (active.kind === 'marquee') {
      const currentBoard = getBoardPointFromClient(e.clientX, e.clientY);
      active.currentBoard = currentBoard;
      const rect: Rect = {
        x: Math.min(active.startBoard.x, currentBoard.x),
        y: Math.min(active.startBoard.y, currentBoard.y),
        width: Math.abs(currentBoard.x - active.startBoard.x),
        height: Math.abs(currentBoard.y - active.startBoard.y),
      };
      setMarqueeRect(rect);

      const hits = cards
        .filter((card) =>
          rectsIntersect(getCardRect(card, measuredSizes), rect)
        )
        .map((c) => c.id);
      setSelectedCardIds(hits);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    const active = interactionRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    releaseBoardPointer(e.pointerId);
    interactionRef.current = null;

    if (active.kind === 'pan') {
      setIsPanning(false);
      return;
    }

    if (active.kind === 'drag-cards') {
      setDraggingCardIdSet(new Set());
      setHoveredDropGroupId(null);

      // Update spatial group membership on drop for every moved card
      if (active.hasMoved) {
        const zoom = viewportRef.current.zoom;
        const dx = (e.clientX - active.startClient.x) / zoom;
        const dy = (e.clientY - active.startClient.y) / zoom;

        const membershipUpdates = Object.entries(active.origins)
          .map(([id, orig]) => {
            const card = cards.find((c) => c.id === id);
            if (!card) return null;
            const finalPos = {
              x: Math.round(orig.x + dx),
              y: Math.round(orig.y + dy),
            };
            const finalRect = getCardRect(
              { id: card.id, type: card.type, position: finalPos },
              measuredSizes
            );
            const containingGroupId = findContainingGroupId(finalRect, groups);
            return {
              id,
              position: finalPos,
              groupId: containingGroupId,
            };
          })
          .filter(
            (
              item
            ): item is { id: string; position: Point; groupId: string | null } =>
              item !== null
          );

        if (membershipUpdates.length > 0) {
          onMoveCards(membershipUpdates);
        }
      }
      return;
    }

    if (active.kind === 'drag-group') {
      setDraggingGroupId(null);
      return;
    }

    if (active.kind === 'drag-link') {
      const targetId = draftLink?.hoveredTargetId ?? null;
      setDraftLink(null);
      if (targetId && targetId !== active.fromCardId) {
        const outcome = onAddLink({
          fromCardId: active.fromCardId,
          toCardId: targetId,
        });
        const nextLinkId = outcome.link?.id ?? outcome.existingLinkId ?? null;
        if (nextLinkId) {
          setSelectedLinkId(nextLinkId);
          setSelectedCardIds([]);
          setSelectedGroupId(null);
        }
      }
      return;
    }

    if (active.kind === 'marquee') {
      setMarqueeRect(null);
    }
  };

  // Toolbar Actions
  const handleAddNoteAtCenter = useCallback(() => {
    const center = getViewportCenterBoardPoint();
    const noteSize = DEFAULT_CARD_SIZES.note;
    const jitter = (cards.filter((c) => c.type === 'note').length % 5) * 18;
    const created = onAddNote({
      x: Math.round(center.x - noteSize.width / 2 + jitter),
      y: Math.round(center.y - noteSize.height / 2 + jitter),
    });
    setSelectedCardIds([created.id]);
    setSelectedGroupId(null);
    setSelectedLinkId(null);
  }, [cards, getViewportCenterBoardPoint, onAddNote]);

  const handleGroupAction = useCallback(() => {
    if (selectedCardIds.length >= 2) {
      const group = onCreateGroup({
        cardIds: selectedCardIds,
        measuredSizes,
      });
      setSelectedCardIds([]);
      setSelectedGroupId(group.id);
      setSelectedLinkId(null);
      return;
    }

    const center = getViewportCenterBoardPoint();
    const group = onCreateGroup({
      position: {
        x: Math.round(center.x - DEFAULT_EMPTY_GROUP_SIZE.width / 2),
        y: Math.round(center.y - DEFAULT_EMPTY_GROUP_SIZE.height / 2),
      },
    });
    setSelectedCardIds([]);
    setSelectedGroupId(group.id);
    setSelectedLinkId(null);
  }, [
    getViewportCenterBoardPoint,
    measuredSizes,
    onCreateGroup,
    selectedCardIds,
  ]);

  const handleToggleLinkMode = useCallback(() => {
    setIsLinkMode((prev) => {
      if (prev) {
        setLinkSourceCardId(null);
      }
      return !prev;
    });
    setSelectedLinkId(null);
  }, []);

  const handleFitView = useCallback(() => {
    const next = computeFitViewViewport(
      cards,
      groups,
      containerSize,
      measuredSizes
    );
    triggerSmoothViewport(next);
  }, [cards, groups, containerSize, measuredSizes, triggerSmoothViewport]);

  const handleResetZoom = useCallback(() => {
    const next = computeZoomAroundPoint(viewportRef.current, 1, {
      x: containerSize.width / 2,
      y: containerSize.height / 2,
    });
    triggerSmoothViewport(next);
  }, [containerSize.height, containerSize.width, triggerSmoothViewport]);

  const handleSelectLink = useCallback((linkId: string) => {
    setSelectedLinkId(linkId);
    setSelectedCardIds([]);
    setSelectedGroupId(null);
    setIsLinkMode(false);
    setLinkSourceCardId(null);
  }, []);

  const handleToggleSqlPopover = useCallback((cardId: string) => {
    setOpenSqlCardId((prev) => (prev === cardId ? null : cardId));
  }, []);

  // Compute screen-anchored position for the active LinkLabelPopover
  const activeLinkPopoverData = useMemo(() => {
    if (!selectedLinkId) return null;
    const link = links.find((l) => l.id === selectedLinkId);
    if (!link) return null;
    const fromCard = cards.find((c) => c.id === link.fromCardId);
    const toCard = cards.find((c) => c.id === link.toCardId);
    if (!fromCard || !toCard) return null;

    const geom = computeLinkGeometry(
      getCardRect(fromCard, measuredSizes),
      getCardRect(toCard, measuredSizes)
    );
    const anchorScreen = boardToScreenPoint(geom.midpoint, viewport);
    return { link, anchorScreen };
  }, [cards, links, measuredSizes, selectedLinkId, viewport]);

  const memberCountByGroup = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const card of cards) {
      if (card.groupId) {
        counts[card.groupId] = (counts[card.groupId] ?? 0) + 1;
      }
    }
    return counts;
  }, [cards]);

  const isEmpty = cards.length === 0 && groups.length === 0;
  const dotStep = Math.max(10, 24 * viewport.zoom);

  return (
    <section
      ref={containerRef}
      aria-label="Evidence Board"
      data-testid="evidence-board"
      data-card-count={cards.length}
      data-group-count={groups.length}
      data-link-count={links.length}
      data-zoom={Math.round(viewport.zoom * 100)}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        backgroundColor: '#0B0D10',
        backgroundImage: 'radial-gradient(circle, #222831 1px, transparent 1px)',
        backgroundSize: `${dotStep}px ${dotStep}px`,
        backgroundPosition: `${viewport.pan.x}px ${viewport.pan.y}px`,
      }}
      className={`relative h-full min-h-0 flex-1 overflow-hidden select-none ${
        isLinkMode
          ? 'cursor-crosshair'
          : isPanning
            ? 'cursor-grabbing'
            : 'cursor-grab'
      }`}
    >
      {/* Subtle Top-Left Board Counter */}
      <div className="pointer-events-none absolute top-3.5 left-4 z-20 flex items-center gap-2 text-xs text-[#8B949E]">
        <span className="font-medium text-[#E6EDF3]">Evidence Board</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono text-[11px] tabular-nums">
          {cards.length} {cards.length === 1 ? 'card' : 'cards'}
          {links.length > 0
            ? ` · ${links.length} ${links.length === 1 ? 'link' : 'links'}`
            : ''}
        </span>
      </div>

      {/* Quiet Link Mode Indicator */}
      {isLinkMode && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-3.5 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#D4A359]/40 bg-[#13171D]/92 px-3 py-1 text-[11px] text-[#D4A359] backdrop-blur-sm"
        >
          {linkSourceCardId
            ? 'Select a second card to complete link · Esc to cancel'
            : 'Link mode: select first card · Esc to cancel'}
        </div>
      )}

      {/* Transformed Infinite Board Stage */}
      <div
        data-testid="evidence-board-stage"
        style={{
          transform: `translate3d(${viewport.pan.x}px, ${viewport.pan.y}px, 0) scale(${viewport.zoom})`,
          transformOrigin: '0 0',
        }}
        className={`pointer-events-none absolute top-0 left-0 h-full w-full ${
          animateViewport ? 'transition-transform duration-200 ease-out' : ''
        }`}
      >
        {/* Layer 1 (Back): Evidence Group Containers */}
        <div className="pointer-events-none absolute inset-0 z-0">
          {groups.map((group) => (
            <EvidenceGroupNode
              key={group.id}
              group={group}
              memberCount={memberCountByGroup[group.id] ?? 0}
              isSelected={selectedGroupId === group.id}
              isDragging={draggingGroupId === group.id}
              isDropTarget={hoveredDropGroupId === group.id}
              onPointerDownHeader={handleGroupPointerDown}
              onPointerDownResize={handleGroupResizePointerDown}
              onUpdateLabel={(id, label) => onUpdateGroup(id, { label })}
              onCycleTone={(id: string, tone: EvidenceGroupTone) =>
                onUpdateGroup(id, { tone })
              }
              onUngroup={(id) => {
                onUngroup(id);
                if (selectedGroupId === id) setSelectedGroupId(null);
              }}
            />
          ))}
        </div>

        {/* Layer 2: SVG Bezier Connections & Midpoint Label Pills */}
        <ConnectionLayer
          cards={cards}
          links={links}
          measuredSizes={measuredSizes}
          selectedLinkId={selectedLinkId}
          draftLink={draftLink}
          onSelectLink={handleSelectLink}
        />

        {/* Layer 3: Compact Evidence Cards */}
        <div className="pointer-events-none relative h-full w-full">
          {cards.map((card) => (
            <EvidenceCard
              key={card.id}
              card={card}
              isSelected={selectedCardSet.has(card.id)}
              isDragging={draggingCardIdSet.has(card.id)}
              isLinkMode={isLinkMode}
              isLinkSource={linkSourceCardId === card.id}
              isLinkTargetHover={draftLink?.hoveredTargetId === card.id}
              isSqlOpen={openSqlCardId === card.id}
              onToggleSqlPopover={handleToggleSqlPopover}
              onPointerDownCard={handleCardPointerDown}
              onStartLinkDrag={handleStartLinkDrag}
              onRemove={(cardId) => onRemoveCards([cardId])}
              onUpdateTitle={(cardId, title) => onUpdateCard(cardId, { title })}
              onUpdateNote={(cardId, note) => onUpdateCard(cardId, { note })}
              onMeasure={handleMeasureCard}
            />
          ))}
        </div>

        {/* Shift+Drag Marquee Selection Rectangle */}
        {marqueeRect && (
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${marqueeRect.x}px, ${marqueeRect.y}px, 0)`,
              width: `${marqueeRect.width}px`,
              height: `${marqueeRect.height}px`,
            }}
            className="pointer-events-none absolute top-0 left-0 z-50 rounded-sm border border-[#D4A359]/75 bg-[#D4A359]/10"
          />
        )}
      </div>

      {/* Anchored Inline Connection Label Editor Popover */}
      {activeLinkPopoverData && (
        <LinkLabelPopover
          link={activeLinkPopoverData.link}
          anchorScreen={activeLinkPopoverData.anchorScreen}
          containerSize={containerSize}
          onUpdateLink={onUpdateLink}
          onReverseLink={onReverseLink}
          onDeleteLink={(id) => {
            onRemoveLinks([id]);
            setSelectedLinkId(null);
          }}
          onClose={() => setSelectedLinkId(null)}
        />
      )}

      {/* Quiet Empty Board State */}
      {isEmpty && (
        <div
          data-testid="evidence-board-empty"
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-6 text-center"
        >
          <p className="max-w-sm text-xs leading-relaxed text-[#8B949E]">
            Pin query rows or cells from the SQL Terminal to start mapping clues,
            or add a note using the toolbar below.
          </p>
        </div>
      )}

      {/* Minimal Bottom-Center Floating Toolbar Pill */}
      <BoardToolbar
        selectedCardCount={selectedCardIds.length}
        isLinkMode={isLinkMode}
        linkSourceActive={Boolean(linkSourceCardId)}
        zoom={viewport.zoom}
        hasItems={!isEmpty}
        onAddNote={handleAddNoteAtCenter}
        onGroupAction={handleGroupAction}
        onToggleLinkMode={handleToggleLinkMode}
        onFitView={handleFitView}
        onResetZoom={handleResetZoom}
      />
    </section>
  );
}
