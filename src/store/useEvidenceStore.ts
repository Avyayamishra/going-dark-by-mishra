import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CARD_SIZES,
  DEFAULT_EMPTY_GROUP_SIZE,
  MIN_GROUP_SIZE,
  type Point,
  type Size,
  clampZoom,
  computeAutoPlacement,
  computeBoundingGroupRect,
  getCardRect,
} from '../utils/boardGeometry';
import { caseBoardKey, readStorageRaw, writeStorage } from './storage';

export type EvidenceCardType = 'row' | 'cell' | 'note';

export interface EvidenceCard {
  id: string;
  caseId: string;
  type: EvidenceCardType;
  title: string;
  sourceQuery?: string;
  columns?: string[];
  row?: Record<string, unknown>;
  cellColumn?: string;
  cellValue?: unknown;
  note?: string;
  position: { x: number; y: number };
  groupId?: string | null;
  pinnedAt: number;
}

export type EvidenceGroupTone = 'default' | 'amber' | 'crimson' | 'emerald';

export interface EvidenceGroup {
  id: string;
  caseId: string;
  label: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  tone: EvidenceGroupTone;
}

export type EvidenceLinkTone = 'neutral' | 'contradiction' | 'confirmed';

export interface EvidenceLink {
  id: string;
  caseId: string;
  fromCardId: string;
  toCardId: string;
  label: string;
  tone: EvidenceLinkTone;
}

export interface BoardViewport {
  pan: { x: number; y: number };
  zoom: number;
}

export interface EvidenceBoardState {
  cards: EvidenceCard[];
  groups: EvidenceGroup[];
  links: EvidenceLink[];
  viewport: BoardViewport;
}

export interface PinEvidenceInput {
  sourceQuery: string;
  columns: string[];
  row: Record<string, unknown>;
  note?: string;
}

export interface PinCellEvidenceInput {
  sourceQuery: string;
  columns: string[];
  row: Record<string, unknown>;
  cellColumn: string;
  cellValue: unknown;
  note?: string;
}

export interface CreateGroupOptions {
  cardIds?: string[];
  position?: Point;
  size?: Size;
  label?: string;
  tone?: EvidenceGroupTone;
  measuredSizes?: Readonly<Record<string, Size>>;
}

export interface CreateLinkInput {
  fromCardId: string;
  toCardId: string;
  label?: string;
  tone?: EvidenceLinkTone;
}

export const GROUP_TONES: readonly EvidenceGroupTone[] = [
  'default',
  'amber',
  'crimson',
  'emerald',
];

export const LINK_LABEL_PRESETS: readonly string[] = [
  'Alibi Contradicted',
  'Paid Off',
  'Same Location',
  'Alias Match',
  'Timeline Gap',
];

export function legacyEvidenceStorageKey(caseId: string): string {
  return `going-dark.pinned-evidence.${caseId}.v1`;
}

export function legacyBoardV2StorageKey(caseId: string): string {
  return `going-dark.evidence-board.${caseId}.v2`;
}

export function evidenceStorageKey(caseId: string): string {
  return caseBoardKey(caseId);
}

export function createInitialBoardState(): EvidenceBoardState {
  return {
    cards: [],
    groups: [],
    links: [],
    viewport: {
      pan: { x: 0, y: 0 },
      zoom: 1,
    },
  };
}

function hashString(raw: string): string {
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Deterministic row fingerprint so pinning/unpinning the same record across
 * Active Results and Compare Snapshot A stays completely synchronized.
 */
export function buildEvidenceItemId(
  caseId: string,
  columns: readonly string[],
  row: Record<string, unknown>
): string {
  const signature = columns.map((col) => [col, row[col] ?? null]);
  const raw = `${caseId}|${JSON.stringify(signature)}`;
  return `ev-${caseId}-${hashString(raw)}`;
}

/**
 * Deterministic cell fingerprint so pinning/unpinning an individual cell from
 * ResultsTable stays synchronized and prevents duplicate pins of the same cell.
 */
export function buildCellEvidenceId(
  caseId: string,
  columns: readonly string[],
  row: Record<string, unknown>,
  cellColumn: string
): string {
  const rowSignature = columns.map((col) => [col, row[col] ?? null]);
  const raw = `${caseId}|cell|${cellColumn}|${JSON.stringify(rowSignature)}`;
  return `ev-cell-${caseId}-${hashString(raw)}`;
}

export function deriveRowCardTitle(
  columns: readonly string[],
  row: Record<string, unknown>
): string {
  const fullName = row.full_name ?? row.name ?? row.suspect_name;
  const zoneName = row.zone_name ?? row.location;
  const receiverNumber = row.receiver_number ?? row.phone_number;
  const department = row.department;

  if (typeof fullName === 'string' && fullName.trim()) {
    if (typeof zoneName === 'string' && zoneName.trim()) {
      return `${fullName} — ${zoneName}`;
    }
    if (typeof department === 'string' && department.trim()) {
      return `${fullName} — ${department}`;
    }
    return fullName;
  }

  if (typeof receiverNumber === 'string' && receiverNumber.trim()) {
    return `Call · ${receiverNumber}`;
  }

  if (typeof zoneName === 'string' && zoneName.trim()) {
    return zoneName;
  }

  const firstCol = columns[0];
  if (firstCol) {
    const val = row[firstCol];
    return `${firstCol}: ${val === null || val === undefined ? 'NULL' : String(val)}`;
  }

  return 'Query Row';
}

export function deriveCellCardTitle(
  cellColumn: string,
  row?: Record<string, unknown>
): string {
  const contextName = row?.full_name ?? row?.zone_name ?? row?.receiver_number;
  if (typeof contextName === 'string' && contextName.trim()) {
    return `${contextName} · ${cellColumn}`;
  }
  return cellColumn;
}

function generateLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function togglePinRowInState(
  state: EvidenceBoardState,
  caseId: string,
  input: PinEvidenceInput,
  measuredSizes?: Readonly<Record<string, Size>>
): { state: EvidenceBoardState; isPinned: boolean; cardId: string } {
  const id = buildEvidenceItemId(caseId, input.columns, input.row);
  const exists = state.cards.some((c) => c.id === id);

  if (exists) {
    return {
      state: removeCardsInState(state, [id]),
      isPinned: false,
      cardId: id,
    };
  }

  const position = computeAutoPlacement(state.cards, 'row', measuredSizes);
  const created: EvidenceCard = {
    id,
    caseId,
    type: 'row',
    title: deriveRowCardTitle(input.columns, input.row),
    sourceQuery: input.sourceQuery.trim(),
    columns: [...input.columns],
    row: { ...input.row },
    note: input.note,
    position,
    groupId: null,
    pinnedAt: Date.now(),
  };

  return {
    state: {
      ...state,
      cards: [...state.cards, created],
    },
    isPinned: true,
    cardId: id,
  };
}

export function togglePinCellInState(
  state: EvidenceBoardState,
  caseId: string,
  input: PinCellEvidenceInput,
  measuredSizes?: Readonly<Record<string, Size>>
): { state: EvidenceBoardState; isPinned: boolean; cardId: string } {
  const id = buildCellEvidenceId(
    caseId,
    input.columns,
    input.row,
    input.cellColumn
  );
  const exists = state.cards.some((c) => c.id === id);

  if (exists) {
    return {
      state: removeCardsInState(state, [id]),
      isPinned: false,
      cardId: id,
    };
  }

  const position = computeAutoPlacement(state.cards, 'cell', measuredSizes);
  const created: EvidenceCard = {
    id,
    caseId,
    type: 'cell',
    title: deriveCellCardTitle(input.cellColumn, input.row),
    sourceQuery: input.sourceQuery.trim(),
    columns: [...input.columns],
    row: { ...input.row },
    cellColumn: input.cellColumn,
    cellValue: input.cellValue,
    note: input.note,
    position,
    groupId: null,
    pinnedAt: Date.now(),
  };

  return {
    state: {
      ...state,
      cards: [...state.cards, created],
    },
    isPinned: true,
    cardId: id,
  };
}

export function addNoteCardInState(
  state: EvidenceBoardState,
  caseId: string,
  position?: Point,
  measuredSizes?: Readonly<Record<string, Size>>
): { state: EvidenceBoardState; card: EvidenceCard } {
  const noteCount = state.cards.filter((c) => c.type === 'note').length + 1;
  const resolvedPos = position
    ? { x: Math.round(position.x), y: Math.round(position.y) }
    : computeAutoPlacement(state.cards, 'note', measuredSizes);

  const card: EvidenceCard = {
    id: generateLocalId('note'),
    caseId,
    type: 'note',
    title: `Field Note #${noteCount}`,
    note: '',
    position: resolvedPos,
    groupId: null,
    pinnedAt: Date.now(),
  };

  return {
    state: {
      ...state,
      cards: [...state.cards, card],
    },
    card,
  };
}

export function updateCardInState(
  state: EvidenceBoardState,
  cardId: string,
  patch: Partial<Pick<EvidenceCard, 'title' | 'note' | 'position' | 'groupId'>>
): EvidenceBoardState {
  let changed = false;
  const nextCards = state.cards.map((card) => {
    if (card.id !== cardId) return card;
    changed = true;
    return {
      ...card,
      ...patch,
      position: patch.position
        ? { x: Math.round(patch.position.x), y: Math.round(patch.position.y) }
        : card.position,
    };
  });
  return changed ? { ...state, cards: nextCards } : state;
}

export function moveCardsInState(
  state: EvidenceBoardState,
  updates: readonly {
    id: string;
    position: Point;
    groupId?: string | null;
  }[]
): EvidenceBoardState {
  if (updates.length === 0) return state;
  const map = new Map(updates.map((u) => [u.id, u]));
  let changed = false;

  const nextCards = state.cards.map((card) => {
    const u = map.get(card.id);
    if (!u) return card;
    changed = true;
    return {
      ...card,
      position: { x: Math.round(u.position.x), y: Math.round(u.position.y) },
      groupId: u.groupId !== undefined ? u.groupId : card.groupId,
    };
  });

  return changed ? { ...state, cards: nextCards } : state;
}

/**
 * Referential integrity: deleting/unpinning any card automatically removes all
 * EvidenceLinks where that card is either fromCardId or toCardId.
 */
export function removeCardsInState(
  state: EvidenceBoardState,
  cardIds: readonly string[]
): EvidenceBoardState {
  if (cardIds.length === 0) return state;
  const removeSet = new Set(cardIds);
  const nextCards = state.cards.filter((card) => !removeSet.has(card.id));
  if (nextCards.length === state.cards.length) return state;

  const nextLinks = state.links.filter(
    (link) => !removeSet.has(link.fromCardId) && !removeSet.has(link.toCardId)
  );

  return {
    ...state,
    cards: nextCards,
    links: nextLinks,
  };
}

export function createGroupInState(
  state: EvidenceBoardState,
  caseId: string,
  options: CreateGroupOptions = {}
): { state: EvidenceBoardState; group: EvidenceGroup } {
  const groupId = generateLocalId('grp');
  const memberIds = (options.cardIds ?? []).filter((id) =>
    state.cards.some((c) => c.id === id)
  );
  const groupNumber = state.groups.length + 1;
  const label = options.label?.trim() || `Lead Group ${groupNumber}`;
  const tone: EvidenceGroupTone = options.tone ?? 'default';

  let position: Point;
  let size: Size;

  if (memberIds.length >= 2) {
    const memberSet = new Set(memberIds);
    const memberRects = state.cards
      .filter((c) => memberSet.has(c.id))
      .map((c) => getCardRect(c, options.measuredSizes));
    const bounds = computeBoundingGroupRect(memberRects);
    position = bounds.position;
    size = bounds.size;
  } else {
    size = options.size
      ? {
          width: Math.max(MIN_GROUP_SIZE.width, Math.round(options.size.width)),
          height: Math.max(
            MIN_GROUP_SIZE.height,
            Math.round(options.size.height)
          ),
        }
      : { ...DEFAULT_EMPTY_GROUP_SIZE };
    position = options.position
      ? { x: Math.round(options.position.x), y: Math.round(options.position.y) }
      : {
          x: Math.round(120 + (state.groups.length % 4) * 40),
          y: Math.round(100 + (state.groups.length % 4) * 32),
        };
  }

  const group: EvidenceGroup = {
    id: groupId,
    caseId,
    label,
    position,
    size,
    tone,
  };

  const memberSet = new Set(memberIds);
  const nextCards =
    memberSet.size >= 2
      ? state.cards.map((card) =>
          memberSet.has(card.id) ? { ...card, groupId } : card
        )
      : state.cards;

  return {
    state: {
      ...state,
      cards: nextCards,
      groups: [...state.groups, group],
    },
    group,
  };
}

export function updateGroupInState(
  state: EvidenceBoardState,
  groupId: string,
  patch: Partial<Pick<EvidenceGroup, 'label' | 'position' | 'size' | 'tone'>>
): EvidenceBoardState {
  let changed = false;
  const nextGroups = state.groups.map((group) => {
    if (group.id !== groupId) return group;
    changed = true;
    return {
      ...group,
      ...patch,
      position: patch.position
        ? { x: Math.round(patch.position.x), y: Math.round(patch.position.y) }
        : group.position,
      size: patch.size
        ? {
            width: Math.max(MIN_GROUP_SIZE.width, Math.round(patch.size.width)),
            height: Math.max(
              MIN_GROUP_SIZE.height,
              Math.round(patch.size.height)
            ),
          }
        : group.size,
    };
  });
  return changed ? { ...state, groups: nextGroups } : state;
}

/**
 * Moves a group to nextPosition and translates all member cards by the exact
 * same delta so group dragging moves its contents seamlessly together.
 */
export function moveGroupWithMembersInState(
  state: EvidenceBoardState,
  groupId: string,
  nextPosition: Point
): EvidenceBoardState {
  const targetGroup = state.groups.find((g) => g.id === groupId);
  if (!targetGroup) return state;

  const targetX = Math.round(nextPosition.x);
  const targetY = Math.round(nextPosition.y);
  const dx = targetX - targetGroup.position.x;
  const dy = targetY - targetGroup.position.y;
  if (dx === 0 && dy === 0) return state;

  const nextGroups = state.groups.map((group) =>
    group.id === groupId
      ? { ...group, position: { x: targetX, y: targetY } }
      : group
  );

  const nextCards = state.cards.map((card) =>
    card.groupId === groupId
      ? {
          ...card,
          position: {
            x: Math.round(card.position.x + dx),
            y: Math.round(card.position.y + dy),
          },
        }
      : card
  );

  return {
    ...state,
    groups: nextGroups,
    cards: nextCards,
  };
}

/**
 * Referential integrity: ungrouping removes the group frame and clears
 * groupId on its member cards without deleting the cards.
 */
export function ungroupInState(
  state: EvidenceBoardState,
  groupId: string
): EvidenceBoardState {
  const exists = state.groups.some((g) => g.id === groupId);
  if (!exists) return state;

  return {
    ...state,
    groups: state.groups.filter((g) => g.id !== groupId),
    cards: state.cards.map((card) =>
      card.groupId === groupId ? { ...card, groupId: null } : card
    ),
  };
}

export function addLinkInState(
  state: EvidenceBoardState,
  caseId: string,
  input: CreateLinkInput
): {
  state: EvidenceBoardState;
  link: EvidenceLink | null;
  existingLinkId?: string;
} {
  const { fromCardId, toCardId } = input;
  if (!fromCardId || !toCardId || fromCardId === toCardId) {
    return { state, link: null };
  }

  const hasFrom = state.cards.some((c) => c.id === fromCardId);
  const hasTo = state.cards.some((c) => c.id === toCardId);
  if (!hasFrom || !hasTo) {
    return { state, link: null };
  }

  const duplicate = state.links.find(
    (l) => l.fromCardId === fromCardId && l.toCardId === toCardId
  );
  if (duplicate) {
    return { state, link: null, existingLinkId: duplicate.id };
  }

  const link: EvidenceLink = {
    id: generateLocalId('lnk'),
    caseId,
    fromCardId,
    toCardId,
    label: input.label?.trim() ?? '',
    tone: input.tone ?? 'neutral',
  };

  return {
    state: {
      ...state,
      links: [...state.links, link],
    },
    link,
  };
}

export function updateLinkInState(
  state: EvidenceBoardState,
  linkId: string,
  patch: Partial<Pick<EvidenceLink, 'label' | 'tone'>>
): EvidenceBoardState {
  let changed = false;
  const nextLinks = state.links.map((link) => {
    if (link.id !== linkId) return link;
    changed = true;
    return {
      ...link,
      ...patch,
    };
  });
  return changed ? { ...state, links: nextLinks } : state;
}

export function reverseLinkInState(
  state: EvidenceBoardState,
  linkId: string
): EvidenceBoardState {
  const target = state.links.find((l) => l.id === linkId);
  if (!target) return state;

  // Prevent reversing into an already-existing identical directional edge
  const wouldDuplicate = state.links.some(
    (l) =>
      l.id !== linkId &&
      l.fromCardId === target.toCardId &&
      l.toCardId === target.fromCardId
  );
  if (wouldDuplicate) return state;

  return {
    ...state,
    links: state.links.map((l) =>
      l.id === linkId
        ? { ...l, fromCardId: l.toCardId, toCardId: l.fromCardId }
        : l
    ),
  };
}

export function removeLinksInState(
  state: EvidenceBoardState,
  linkIds: readonly string[]
): EvidenceBoardState {
  if (linkIds.length === 0) return state;
  const removeSet = new Set(linkIds);
  const nextLinks = state.links.filter((l) => !removeSet.has(l.id));
  if (nextLinks.length === state.links.length) return state;
  return {
    ...state,
    links: nextLinks,
  };
}

export function setViewportInState(
  state: EvidenceBoardState,
  viewport: BoardViewport
): EvidenceBoardState {
  return {
    ...state,
    viewport: {
      pan: {
        x: Number.isFinite(viewport.pan.x) ? viewport.pan.x : 0,
        y: Number.isFinite(viewport.pan.y) ? viewport.pan.y : 0,
      },
      zoom: clampZoom(viewport.zoom),
    },
  };
}

const VALID_CARD_TYPES = new Set<EvidenceCardType>(['row', 'cell', 'note']);
const VALID_GROUP_TONES = new Set<EvidenceGroupTone>(GROUP_TONES);
const VALID_LINK_TONES = new Set<EvidenceLinkTone>([
  'neutral',
  'contradiction',
  'confirmed',
]);

export function parsePersistedBoardState(
  raw: string | null,
  caseId: string,
  legacyRaw?: string | null
): EvidenceBoardState {
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<EvidenceBoardState>;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.cards)) {
        const groups: EvidenceGroup[] = Array.isArray(parsed.groups)
          ? parsed.groups
              .filter(
                (g): g is EvidenceGroup =>
                  Boolean(
                    g &&
                      typeof g === 'object' &&
                      typeof g.id === 'string' &&
                      g.position &&
                      typeof g.position.x === 'number' &&
                      typeof g.position.y === 'number' &&
                      g.size &&
                      typeof g.size.width === 'number' &&
                      typeof g.size.height === 'number'
                  )
              )
              .map((g) => ({
                id: g.id,
                caseId: g.caseId || caseId,
                label: typeof g.label === 'string' ? g.label : 'Group',
                position: { x: g.position.x, y: g.position.y },
                size: {
                  width: Math.max(MIN_GROUP_SIZE.width, g.size.width),
                  height: Math.max(MIN_GROUP_SIZE.height, g.size.height),
                },
                tone: VALID_GROUP_TONES.has(g.tone) ? g.tone : 'default',
              }))
          : [];

        const validGroupIds = new Set(groups.map((g) => g.id));

        const cards: EvidenceCard[] = parsed.cards
          .filter(
            (c): c is EvidenceCard =>
              Boolean(
                c &&
                  typeof c === 'object' &&
                  typeof c.id === 'string' &&
                  VALID_CARD_TYPES.has(c.type) &&
                  c.position &&
                  typeof c.position.x === 'number' &&
                  typeof c.position.y === 'number'
              )
          )
          .map((c) => ({
            ...c,
            caseId: c.caseId || caseId,
            title: typeof c.title === 'string' ? c.title : 'Evidence',
            groupId:
              typeof c.groupId === 'string' && validGroupIds.has(c.groupId)
                ? c.groupId
                : null,
            pinnedAt: typeof c.pinnedAt === 'number' ? c.pinnedAt : Date.now(),
          }));

        const validCardIds = new Set(cards.map((c) => c.id));

        const links: EvidenceLink[] = Array.isArray(parsed.links)
          ? parsed.links
              .filter(
                (l): l is EvidenceLink =>
                  Boolean(
                    l &&
                      typeof l === 'object' &&
                      typeof l.id === 'string' &&
                      typeof l.fromCardId === 'string' &&
                      typeof l.toCardId === 'string' &&
                      l.fromCardId !== l.toCardId &&
                      validCardIds.has(l.fromCardId) &&
                      validCardIds.has(l.toCardId)
                  )
              )
              .map((l) => ({
                id: l.id,
                caseId: l.caseId || caseId,
                fromCardId: l.fromCardId,
                toCardId: l.toCardId,
                label: typeof l.label === 'string' ? l.label : '',
                tone: VALID_LINK_TONES.has(l.tone) ? l.tone : 'neutral',
              }))
          : [];

        const rawVp = parsed.viewport;
        const viewport: BoardViewport =
          rawVp &&
          typeof rawVp === 'object' &&
          rawVp.pan &&
          typeof rawVp.pan.x === 'number' &&
          typeof rawVp.pan.y === 'number'
            ? {
                pan: { x: rawVp.pan.x, y: rawVp.pan.y },
                zoom: clampZoom(
                  typeof rawVp.zoom === 'number' ? rawVp.zoom : 1
                ),
              }
            : { pan: { x: 0, y: 0 }, zoom: 1 };

        return { cards, groups, links, viewport };
      }
    } catch {
      // Fall through to legacy migration or empty state
    }
  }

  // Migrate Task 03 legacy PinnedEvidenceItem[] if present
  if (legacyRaw) {
    try {
      const legacyParsed = JSON.parse(legacyRaw);
      if (Array.isArray(legacyParsed)) {
        const migratedCards: EvidenceCard[] = [];
        for (const item of legacyParsed) {
          if (
            item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            Array.isArray(item.columns) &&
            item.row &&
            typeof item.row === 'object'
          ) {
            const pos =
              item.position &&
              typeof item.position.x === 'number' &&
              typeof item.position.y === 'number'
                ? { x: item.position.x, y: item.position.y }
                : computeAutoPlacement(migratedCards, 'row');
            migratedCards.push({
              id: item.id,
              caseId: typeof item.caseId === 'string' ? item.caseId : caseId,
              type: 'row',
              title: deriveRowCardTitle(item.columns, item.row),
              sourceQuery:
                typeof item.sourceQuery === 'string' ? item.sourceQuery : '',
              columns: [...item.columns],
              row: { ...item.row },
              note: typeof item.note === 'string' ? item.note : undefined,
              position: pos,
              groupId: null,
              pinnedAt:
                typeof item.pinnedAt === 'number' ? item.pinnedAt : Date.now(),
            });
          }
        }
        return {
          ...createInitialBoardState(),
          cards: migratedCards,
        };
      }
    } catch {
      // Ignore corrupt legacy data
    }
  }

  return createInitialBoardState();
}

function loadBoardState(caseId: string): EvidenceBoardState {
  const versioned = readStorageRaw(evidenceStorageKey(caseId), undefined, [
    legacyBoardV2StorageKey(caseId),
  ]);
  const legacyV1 = versioned
    ? null
    : readStorageRaw(legacyEvidenceStorageKey(caseId));
  return parsePersistedBoardState(versioned, caseId, legacyV1);
}

export interface UseEvidenceStoreReturn {
  // Core board state
  cards: EvidenceCard[];
  groups: EvidenceGroup[];
  links: EvidenceLink[];
  viewport: BoardViewport;

  // Row & Cell pinning
  pinnedIdSet: Set<string>;
  getRowEvidenceId: (
    columns: readonly string[],
    row: Record<string, unknown>
  ) => string;
  isRowPinned: (
    columns: readonly string[],
    row: Record<string, unknown>
  ) => boolean;
  togglePinRow: (input: PinEvidenceInput) => boolean;
  getCellEvidenceId: (
    columns: readonly string[],
    row: Record<string, unknown>,
    cellColumn: string
  ) => string;
  isCellPinned: (
    columns: readonly string[],
    row: Record<string, unknown>,
    cellColumn: string
  ) => boolean;
  togglePinCell: (input: PinCellEvidenceInput) => boolean;

  // Cards
  addNoteCard: (position?: Point) => EvidenceCard;
  updateCard: (
    cardId: string,
    patch: Partial<Pick<EvidenceCard, 'title' | 'note' | 'position' | 'groupId'>>
  ) => void;
  moveCards: (
    updates: readonly { id: string; position: Point; groupId?: string | null }[]
  ) => void;
  removeCards: (cardIds: readonly string[]) => void;
  removePin: (id: string) => void;
  updatePinPosition: (id: string, x: number, y: number) => void;
  updatePinNote: (id: string, note: string) => void;

  // Groups
  createGroup: (options?: CreateGroupOptions) => EvidenceGroup;
  updateGroup: (
    groupId: string,
    patch: Partial<Pick<EvidenceGroup, 'label' | 'position' | 'size' | 'tone'>>
  ) => void;
  moveGroupWithMembers: (groupId: string, nextPosition: Point) => void;
  ungroup: (groupId: string) => void;

  // Links
  addLink: (input: CreateLinkInput) => {
    link: EvidenceLink | null;
    existingLinkId?: string;
  };
  updateLink: (
    linkId: string,
    patch: Partial<Pick<EvidenceLink, 'label' | 'tone'>>
  ) => void;
  reverseLink: (linkId: string) => void;
  removeLinks: (linkIds: readonly string[]) => void;

  // Viewport & Board utilities
  setViewport: (
    next: BoardViewport | ((prev: BoardViewport) => BoardViewport)
  ) => void;
  clearBoard: () => void;
}

export function useEvidenceStore(caseId: string): UseEvidenceStoreReturn {
  const [boardState, setBoardState] = useState<{
    caseId: string;
    data: EvidenceBoardState;
  }>(() => ({
    caseId,
    data: loadBoardState(caseId),
  }));

  const board = boardState.caseId === caseId ? boardState.data : loadBoardState(caseId);
  const boardRef = useRef(board);
  boardRef.current = board;
  const loadedCaseIdRef = useRef(boardState.caseId);
  loadedCaseIdRef.current = boardState.caseId;

  const setBoard = useCallback(
    (
      updater:
        | EvidenceBoardState
        | ((prev: EvidenceBoardState) => EvidenceBoardState)
    ) => {
      setBoardState((prev) => {
        const base = prev.caseId === caseId ? prev.data : loadBoardState(caseId);
        const next = typeof updater === 'function' ? updater(base) : updater;
        boardRef.current = next;
        return { caseId, data: next };
      });
    },
    [caseId]
  );

  const persistTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const loaded = loadBoardState(caseId);
    boardRef.current = loaded;
    setBoardState({ caseId, data: loaded });
  }, [caseId]);

  // Debounced localStorage write so 60fps dragging/zooming never stalls the main thread
  useEffect(() => {
    if (boardState.caseId !== caseId) return;
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      writeStorage(evidenceStorageKey(caseId), boardState.data);
    }, 120);

    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
      }
    };
  }, [caseId, boardState]);

  // Flush latest state synchronously on page unload so rapid reloads never lose edits
  useEffect(() => {
    const flush = () => {
      if (loadedCaseIdRef.current === caseId) {
        writeStorage(evidenceStorageKey(caseId), boardRef.current);
      }
    };
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [caseId]);

  const pinnedIdSet = useMemo(
    () => new Set(board.cards.map((card) => card.id)),
    [board.cards]
  );

  const getRowEvidenceId = useCallback(
    (columns: readonly string[], row: Record<string, unknown>) =>
      buildEvidenceItemId(caseId, columns, row),
    [caseId]
  );

  const isRowPinned = useCallback(
    (columns: readonly string[], row: Record<string, unknown>) =>
      pinnedIdSet.has(buildEvidenceItemId(caseId, columns, row)),
    [caseId, pinnedIdSet]
  );

  const togglePinRow = useCallback(
    (input: PinEvidenceInput): boolean => {
      const outcome = togglePinRowInState(boardRef.current, caseId, input);
      boardRef.current = outcome.state;
      setBoard(outcome.state);
      return outcome.isPinned;
    },
    [caseId]
  );

  const getCellEvidenceId = useCallback(
    (
      columns: readonly string[],
      row: Record<string, unknown>,
      cellColumn: string
    ) => buildCellEvidenceId(caseId, columns, row, cellColumn),
    [caseId]
  );

  const isCellPinned = useCallback(
    (
      columns: readonly string[],
      row: Record<string, unknown>,
      cellColumn: string
    ) => pinnedIdSet.has(buildCellEvidenceId(caseId, columns, row, cellColumn)),
    [caseId, pinnedIdSet]
  );

  const togglePinCell = useCallback(
    (input: PinCellEvidenceInput): boolean => {
      const outcome = togglePinCellInState(boardRef.current, caseId, input);
      boardRef.current = outcome.state;
      setBoard(outcome.state);
      return outcome.isPinned;
    },
    [caseId]
  );

  const addNoteCard = useCallback(
    (position?: Point): EvidenceCard => {
      const outcome = addNoteCardInState(boardRef.current, caseId, position);
      boardRef.current = outcome.state;
      setBoard(outcome.state);
      return outcome.card;
    },
    [caseId]
  );

  const updateCard = useCallback(
    (
      cardId: string,
      patch: Partial<
        Pick<EvidenceCard, 'title' | 'note' | 'position' | 'groupId'>
      >
    ) => {
      setBoard((prev) => updateCardInState(prev, cardId, patch));
    },
    [setBoard]
  );

  const moveCards = useCallback(
    (
      updates: readonly {
        id: string;
        position: Point;
        groupId?: string | null;
      }[]
    ) => {
      setBoard((prev) => moveCardsInState(prev, updates));
    },
    [setBoard]
  );

  const removeCards = useCallback(
    (cardIds: readonly string[]) => {
      setBoard((prev) => removeCardsInState(prev, cardIds));
    },
    [setBoard]
  );

  const removePin = useCallback(
    (id: string) => {
      setBoard((prev) => removeCardsInState(prev, [id]));
    },
    [setBoard]
  );

  const updatePinPosition = useCallback(
    (id: string, x: number, y: number) => {
      setBoard((prev) => updateCardInState(prev, id, { position: { x, y } }));
    },
    [setBoard]
  );

  const updatePinNote = useCallback(
    (id: string, note: string) => {
      setBoard((prev) => updateCardInState(prev, id, { note }));
    },
    [setBoard]
  );

  const createGroup = useCallback(
    (options?: CreateGroupOptions): EvidenceGroup => {
      const outcome = createGroupInState(boardRef.current, caseId, options);
      boardRef.current = outcome.state;
      setBoard(outcome.state);
      return outcome.group;
    },
    [caseId, setBoard]
  );

  const updateGroup = useCallback(
    (
      groupId: string,
      patch: Partial<
        Pick<EvidenceGroup, 'label' | 'position' | 'size' | 'tone'>
      >
    ) => {
      setBoard((prev) => updateGroupInState(prev, groupId, patch));
    },
    [setBoard]
  );

  const moveGroupWithMembers = useCallback(
    (groupId: string, nextPosition: Point) => {
      setBoard((prev) =>
        moveGroupWithMembersInState(prev, groupId, nextPosition)
      );
    },
    [setBoard]
  );

  const ungroup = useCallback(
    (groupId: string) => {
      setBoard((prev) => ungroupInState(prev, groupId));
    },
    [setBoard]
  );

  const addLink = useCallback(
    (input: CreateLinkInput) => {
      const outcome = addLinkInState(boardRef.current, caseId, input);
      if (outcome.link) {
        boardRef.current = outcome.state;
        setBoard(outcome.state);
      }
      return {
        link: outcome.link,
        existingLinkId: outcome.existingLinkId,
      };
    },
    [caseId, setBoard]
  );

  const updateLink = useCallback(
    (linkId: string, patch: Partial<Pick<EvidenceLink, 'label' | 'tone'>>) => {
      setBoard((prev) => updateLinkInState(prev, linkId, patch));
    },
    [setBoard]
  );

  const reverseLink = useCallback(
    (linkId: string) => {
      setBoard((prev) => reverseLinkInState(prev, linkId));
    },
    [setBoard]
  );

  const removeLinks = useCallback(
    (linkIds: readonly string[]) => {
      setBoard((prev) => removeLinksInState(prev, linkIds));
    },
    [setBoard]
  );

  const setViewport = useCallback(
    (next: BoardViewport | ((prev: BoardViewport) => BoardViewport)) => {
      setBoard((prev) => {
        const resolved =
          typeof next === 'function' ? next(prev.viewport) : next;
        return setViewportInState(prev, resolved);
      });
    },
    [setBoard]
  );

  const clearBoard = useCallback(() => {
    setBoard(createInitialBoardState());
  }, [setBoard]);

  return {
    cards: board.cards,
    groups: board.groups,
    links: board.links,
    viewport: board.viewport,
    pinnedIdSet,
    getRowEvidenceId,
    isRowPinned,
    togglePinRow,
    getCellEvidenceId,
    isCellPinned,
    togglePinCell,
    addNoteCard,
    updateCard,
    moveCards,
    removeCards,
    removePin,
    updatePinPosition,
    updatePinNote,
    createGroup,
    updateGroup,
    moveGroupWithMembers,
    ungroup,
    addLink,
    updateLink,
    reverseLink,
    removeLinks,
    setViewport,
    clearBoard,
  };
}

export { DEFAULT_CARD_SIZES };
