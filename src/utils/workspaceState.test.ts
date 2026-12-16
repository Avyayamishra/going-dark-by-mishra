import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LAYOUT,
  clampSplitPercent,
  filterSchemaTables,
  parsePersistedLayout,
  runMockSqlQuery,
  sortQueryRows,
  togglePinnedRowState,
} from './workspaceState';
import {
  DEFAULT_QUERY_ROWS,
  INITIAL_EVIDENCE_CARDS,
  MOCK_SCHEMA_TABLES,
} from '../data/mockCase';

test('parsePersistedLayout falls back safely on null or corrupt JSON', () => {
  assert.deepEqual(parsePersistedLayout(null), DEFAULT_LAYOUT);
  assert.deepEqual(parsePersistedLayout('{not-valid-json'), DEFAULT_LAYOUT);
});

test('parsePersistedLayout preserves valid fields and clamps split percentage', () => {
  const saved = JSON.stringify({
    drawerOpen: false,
    drawerTab: 'schema',
    viewMode: 'board',
    editorSplitPercent: 95,
    readDispatchIds: ['disp-001'],
    pinnedRowIds: ['row-ae-402', 'row-ae-404'],
    accuseModalOpen: true,
  });

  const parsed = parsePersistedLayout(saved);
  assert.equal(parsed.drawerOpen, false);
  assert.equal(parsed.drawerTab, 'schema');
  assert.equal(parsed.viewMode, 'board');
  assert.equal(parsed.editorSplitPercent, 72);
  assert.deepEqual(parsed.readDispatchIds, ['disp-001']);
  assert.deepEqual(parsed.pinnedRowIds, ['row-ae-402', 'row-ae-404']);
  assert.equal(parsed.accuseModalOpen, true);
  assert.equal(clampSplitPercent(10), 24);
});

test('filterSchemaTables matches table names, column names, and key badges', () => {
  assert.equal(filterSchemaTables(MOCK_SCHEMA_TABLES, '').length, 3);

  const byTable = filterSchemaTables(MOCK_SCHEMA_TABLES, 'call_logs');
  assert.equal(byTable.length, 1);
  assert.equal(byTable[0].name, 'call_logs');

  const byColumn = filterSchemaTables(MOCK_SCHEMA_TABLES, 'override_flag');
  assert.equal(byColumn.length, 1);
  assert.equal(byColumn[0].name, 'access_events');
  assert.equal(byColumn[0].columns.length, 1);
  assert.equal(byColumn[0].columns[0].name, 'override_flag');
});

test('sortQueryRows sorts strings and numbers while keeping NULL values last', () => {
  const ascByExit = sortQueryRows(DEFAULT_QUERY_ROWS, {
    column: 'exit_at',
    direction: 'asc',
  });
  assert.equal(ascByExit[0].values.exit_at, '2026-11-14 23:39:04');
  assert.equal(ascByExit[ascByExit.length - 1].values.exit_at, null);
  assert.equal(ascByExit[ascByExit.length - 2].values.exit_at, null);

  const descById = sortQueryRows(DEFAULT_QUERY_ROWS, {
    column: 'event_id',
    direction: 'desc',
  });
  assert.equal(descById[0].values.event_id, 405);
  assert.equal(descById[descById.length - 1].values.event_id, 401);
});

test('runMockSqlQuery resolves table queries and rejects empty or mutating queries', () => {
  const emptyRes = runMockSqlQuery('   ');
  assert.ok(emptyRes.error);
  assert.equal(emptyRes.rows.length, 0);

  const dropRes = runMockSqlQuery('DROP TABLE suspects;');
  assert.ok(dropRes.error);

  const callRes = runMockSqlQuery('SELECT * FROM call_logs WHERE duration_sec < 45;');
  assert.equal(callRes.error, undefined);
  assert.equal(callRes.sourceTable, 'call_logs');
  assert.equal(callRes.rows.length, 3);

  const nullExitRes = runMockSqlQuery('SELECT * FROM access_events WHERE exit_at IS NULL;');
  assert.equal(nullExitRes.rows.length, 2);
});

test('togglePinnedRowState pins and unpins rows in sync with non-overlapping evidence cards', () => {
  const targetRow = DEFAULT_QUERY_ROWS[3]; // row-ae-404 (Julian Mercer)
  const initialPinned = ['row-ae-402'];

  const pinned = togglePinnedRowState(initialPinned, INITIAL_EVIDENCE_CARDS, targetRow);
  assert.equal(pinned.isNowPinned, true);
  assert.ok(pinned.pinnedRowIds.includes('row-ae-404'));
  const addedCard = pinned.cards.find((c) => c.sourceRowId === 'row-ae-404');
  if (!addedCard) {
    assert.fail('Expected newly pinned evidence card to be created');
  }
  assert.equal(addedCard.timestamp, '23:46:55 UTC');
  for (const existing of INITIAL_EVIDENCE_CARDS) {
    const overlaps: boolean =
      Math.abs(existing.x - addedCard.x) < 280 && Math.abs(existing.y - addedCard.y) < 180;
    assert.equal(overlaps, false);
  }

  const unpinned = togglePinnedRowState(pinned.pinnedRowIds, pinned.cards, targetRow);
  assert.equal(unpinned.isNowPinned, false);
  assert.equal(unpinned.pinnedRowIds.includes('row-ae-404'), false);
  assert.equal(unpinned.cards.some((c) => c.sourceRowId === 'row-ae-404'), false);
});
