import { describe, expect, it } from 'vitest';
import {
  addLinkInState,
  addNoteCardInState,
  createGroupInState,
  createInitialBoardState,
  moveGroupWithMembersInState,
  parsePersistedBoardState,
  removeCardsInState,
  removeLinksInState,
  reverseLinkInState,
  setViewportInState,
  togglePinCellInState,
  togglePinRowInState,
  ungroupInState,
  updateCardInState,
  updateGroupInState,
  updateLinkInState,
} from './useEvidenceStore';
import { getCardRect, rectsIntersect } from '../utils/boardGeometry';

const CASE_ID = 'case-01';

const SAMPLE_COLS = ['event_id', 'full_name', 'zone_name', 'exit_at'];
const SAMPLE_ROW_A = {
  event_id: 402,
  full_name: 'Marcus Vance',
  zone_name: 'Meridian Vault C',
  exit_at: null,
};
const SAMPLE_ROW_B = {
  event_id: 404,
  full_name: 'Julian Mercer',
  zone_name: 'East Loading Bay',
  exit_at: null,
};

describe('useEvidenceStore pure state & persistence', () => {
  it('pins and unpins rows with deterministic IDs and non-overlapping placement', () => {
    let state = createInitialBoardState();

    const first = togglePinRowInState(state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_A,
    });
    expect(first.isPinned).toBe(true);
    expect(first.state.cards).toHaveLength(1);
    expect(first.state.cards[0].type).toBe('row');
    expect(first.state.cards[0].title).toBe('Marcus Vance — Meridian Vault C');

    const second = togglePinRowInState(first.state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_B,
    });
    expect(second.isPinned).toBe(true);
    expect(second.state.cards).toHaveLength(2);

    const rectA = getCardRect(second.state.cards[0]);
    const rectB = getCardRect(second.state.cards[1]);
    expect(rectsIntersect(rectA, rectB, 0)).toBe(false);

    // Toggling the same row again unpins it cleanly
    const toggledOff = togglePinRowInState(second.state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_A,
    });
    expect(toggledOff.isPinned).toBe(false);
    expect(toggledOff.state.cards).toHaveLength(1);
    expect(toggledOff.state.cards[0].id).toBe(second.cardId);
  });

  it('pins and unpins individual cells as compact cell cards', () => {
    let state = createInitialBoardState();

    const cellPin = togglePinCellInState(state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_A,
      cellColumn: 'zone_name',
      cellValue: 'Meridian Vault C',
    });

    expect(cellPin.isPinned).toBe(true);
    expect(cellPin.state.cards).toHaveLength(1);
    const card = cellPin.state.cards[0];
    expect(card.type).toBe('cell');
    expect(card.cellColumn).toBe('zone_name');
    expect(card.cellValue).toBe('Meridian Vault C');
    expect(card.sourceQuery).toBe('SELECT * FROM access_events');

    // Pinning another cell in the same row creates a distinct non-overlapping card
    const secondCell = togglePinCellInState(cellPin.state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_A,
      cellColumn: 'exit_at',
      cellValue: null,
    });
    expect(secondCell.isPinned).toBe(true);
    expect(secondCell.state.cards).toHaveLength(2);
    expect(secondCell.state.cards[1].cellValue).toBeNull();

    // Unpinning the first cell removes only that cell card
    const unpinned = togglePinCellInState(secondCell.state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_A,
      cellColumn: 'zone_name',
      cellValue: 'Meridian Vault C',
    });
    expect(unpinned.isPinned).toBe(false);
    expect(unpinned.state.cards).toHaveLength(1);
    expect(unpinned.state.cards[0].cellColumn).toBe('exit_at');
  });

  it('groups selected cards, moves member cards with the group, and preserves cards on ungroup', () => {
    let state = createInitialBoardState();
    const r1 = togglePinRowInState(state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_A,
    });
    state = r1.state;

    const r2 = togglePinRowInState(state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_B,
    });
    state = r2.state;

    const noteOut = addNoteCardInState(state, CASE_ID, { x: 900, y: 600 });
    state = noteOut.state;

    // Group the two pinned rows
    const grouped = createGroupInState(state, CASE_ID, {
      cardIds: [r1.cardId, r2.cardId],
      label: 'Night Shift Timeline',
      tone: 'amber',
    });
    state = grouped.state;

    expect(state.groups).toHaveLength(1);
    expect(grouped.group.label).toBe('Night Shift Timeline');
    expect(grouped.group.tone).toBe('amber');

    const card1Before = state.cards.find((c) => c.id === r1.cardId)!;
    const card2Before = state.cards.find((c) => c.id === r2.cardId)!;
    const noteBefore = state.cards.find((c) => c.id === noteOut.card.id)!;

    expect(card1Before.groupId).toBe(grouped.group.id);
    expect(card2Before.groupId).toBe(grouped.group.id);
    expect(noteBefore.groupId).toBeNull();

    // Dragging the group moves member cards by exact delta and leaves non-members untouched
    state = moveGroupWithMembersInState(state, grouped.group.id, {
      x: grouped.group.position.x + 120,
      y: grouped.group.position.y + 80,
    });

    const card1After = state.cards.find((c) => c.id === r1.cardId)!;
    const card2After = state.cards.find((c) => c.id === r2.cardId)!;
    const noteAfter = state.cards.find((c) => c.id === noteOut.card.id)!;

    expect(card1After.position).toEqual({
      x: card1Before.position.x + 120,
      y: card1Before.position.y + 80,
    });
    expect(card2After.position).toEqual({
      x: card2Before.position.x + 120,
      y: card2Before.position.y + 80,
    });
    expect(noteAfter.position).toEqual(noteBefore.position);

    // Resizing & renaming group
    state = updateGroupInState(state, grouped.group.id, {
      label: 'Vault Overrides',
      tone: 'crimson',
      size: { width: 720, height: 340 },
    });
    expect(state.groups[0].label).toBe('Vault Overrides');
    expect(state.groups[0].tone).toBe('crimson');
    expect(state.groups[0].size).toEqual({ width: 720, height: 340 });

    // Ungroup removes group frame while preserving all cards and clearing groupId
    state = ungroupInState(state, grouped.group.id);
    expect(state.groups).toHaveLength(0);
    expect(state.cards).toHaveLength(3);
    expect(state.cards.every((c) => c.groupId === null)).toBe(true);
  });

  it('creates directional links, prevents self-links and duplicates, and cascades link deletion when a card is deleted', () => {
    let state = createInitialBoardState();
    const c1 = addNoteCardInState(state, CASE_ID, { x: 80, y: 80 });
    state = c1.state;
    const c2 = addNoteCardInState(state, CASE_ID, { x: 460, y: 120 });
    state = c2.state;
    const c3 = addNoteCardInState(state, CASE_ID, { x: 240, y: 380 });
    state = c3.state;

    // Prevent self-link
    const selfAttempt = addLinkInState(state, CASE_ID, {
      fromCardId: c1.card.id,
      toCardId: c1.card.id,
    });
    expect(selfAttempt.link).toBeNull();
    expect(selfAttempt.state.links).toHaveLength(0);

    // Create valid link
    const link1 = addLinkInState(state, CASE_ID, {
      fromCardId: c1.card.id,
      toCardId: c2.card.id,
      label: 'Alibi Contradicted',
      tone: 'contradiction',
    });
    expect(link1.link).not.toBeNull();
    state = link1.state;

    // Prevent exact duplicate link
    const dupAttempt = addLinkInState(state, CASE_ID, {
      fromCardId: c1.card.id,
      toCardId: c2.card.id,
    });
    expect(dupAttempt.link).toBeNull();
    expect(dupAttempt.existingLinkId).toBe(link1.link!.id);
    expect(dupAttempt.state.links).toHaveLength(1);

    // Create second link between c2 -> c3
    const link2 = addLinkInState(state, CASE_ID, {
      fromCardId: c2.card.id,
      toCardId: c3.card.id,
      label: 'Paid Off',
      tone: 'confirmed',
    });
    state = link2.state;
    expect(state.links).toHaveLength(2);

    // Update label & reverse direction on link1
    state = updateLinkInState(state, link1.link!.id, {
      label: 'Timeline Gap',
      tone: 'neutral',
    });
    state = reverseLinkInState(state, link1.link!.id);
    const updated1 = state.links.find((l) => l.id === link1.link!.id)!;
    expect(updated1.label).toBe('Timeline Gap');
    expect(updated1.tone).toBe('neutral');
    expect(updated1.fromCardId).toBe(c2.card.id);
    expect(updated1.toCardId).toBe(c1.card.id);

    // Deleting c2 cascades and removes BOTH links attached to c2
    state = removeCardsInState(state, [c2.card.id]);
    expect(state.cards).toHaveLength(2);
    expect(state.links).toHaveLength(0);

    // Create a link between c1 -> c3 and delete it directly
    const link3 = addLinkInState(state, CASE_ID, {
      fromCardId: c1.card.id,
      toCardId: c3.card.id,
    });
    state = removeLinksInState(link3.state, [link3.link!.id]);
    expect(state.links).toHaveLength(0);
  });

  it('persists and parses board state cleanly and migrates legacy Task 03 pinned rows', () => {
    let state = createInitialBoardState();
    const pinned = togglePinRowInState(state, CASE_ID, {
      sourceQuery: 'SELECT * FROM access_events',
      columns: SAMPLE_COLS,
      row: SAMPLE_ROW_A,
    });
    state = updateCardInState(pinned.state, pinned.cardId, {
      title: 'Vault Override #402',
      note: 'No exit swipe recorded',
    });
    state = setViewportInState(state, { pan: { x: -120, y: 45 }, zoom: 1.25 });

    const serialized = JSON.stringify(state);
    const restored = parsePersistedBoardState(serialized, CASE_ID);

    expect(restored.cards).toHaveLength(1);
    expect(restored.cards[0].title).toBe('Vault Override #402');
    expect(restored.cards[0].note).toBe('No exit swipe recorded');
    expect(restored.viewport).toEqual({ pan: { x: -120, y: 45 }, zoom: 1.25 });

    // Legacy v1 Task 03 array migration
    const legacyJson = JSON.stringify([
      {
        id: 'ev-case-01-legacy',
        caseId: CASE_ID,
        sourceQuery: 'SELECT * FROM access_events',
        columns: SAMPLE_COLS,
        row: SAMPLE_ROW_A,
        pinnedAt: 1700000000000,
        position: { x: 140, y: 90 },
      },
    ]);
    const migrated = parsePersistedBoardState(null, CASE_ID, legacyJson);
    expect(migrated.cards).toHaveLength(1);
    expect(migrated.cards[0].id).toBe('ev-case-01-legacy');
    expect(migrated.cards[0].type).toBe('row');
    expect(migrated.cards[0].position).toEqual({ x: 140, y: 90 });
  });
});
