import {
  CALL_LOGS_MOCK_ROWS,
  DEFAULT_QUERY_COLUMNS,
  DEFAULT_QUERY_ROWS,
  INITIAL_PINNED_ROW_IDS,
  SUSPECTS_MOCK_ROWS,
} from '../data/mockCase';
import type {
  DrawerTab,
  EvidenceCardData,
  PersistedWorkspaceLayout,
  QueryResultRow,
  QueryResultSet,
  SchemaTable,
  SortConfig,
  WorkspaceViewMode,
} from '../types/workspace';

export const LEGACY_LAYOUT_STORAGE_KEY = 'going-dark.workspace.layout.v1';
export const LAYOUT_STORAGE_KEY = 'going-dark:v1:layout';
export const CARDS_STORAGE_KEY = 'going-dark.workspace.evidence.v1';

export const DEFAULT_LAYOUT: PersistedWorkspaceLayout = {
  drawerOpen: true,
  drawerTab: 'briefing',
  viewMode: 'workspace',
  editorSplitPercent: 42,
  readDispatchIds: [],
  pinnedRowIds: [...INITIAL_PINNED_ROW_IDS],
  accuseModalOpen: false,
};

const VALID_DRAWER_TABS: DrawerTab[] = ['briefing', 'schema'];
const VALID_VIEW_MODES: WorkspaceViewMode[] = ['workspace', 'split', 'board'];

export function clampSplitPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LAYOUT.editorSplitPercent;
  return Math.min(72, Math.max(24, Math.round(value)));
}

export function parsePersistedLayout(raw: string | null): PersistedWorkspaceLayout {
  if (!raw) return { ...DEFAULT_LAYOUT };
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceLayout>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_LAYOUT };
    }
    return {
      drawerOpen:
        typeof parsed.drawerOpen === 'boolean' ? parsed.drawerOpen : DEFAULT_LAYOUT.drawerOpen,
      drawerTab:
        parsed.drawerTab && VALID_DRAWER_TABS.includes(parsed.drawerTab)
          ? parsed.drawerTab
          : DEFAULT_LAYOUT.drawerTab,
      viewMode:
        parsed.viewMode && VALID_VIEW_MODES.includes(parsed.viewMode)
          ? parsed.viewMode
          : DEFAULT_LAYOUT.viewMode,
      editorSplitPercent:
        typeof parsed.editorSplitPercent === 'number'
          ? clampSplitPercent(parsed.editorSplitPercent)
          : DEFAULT_LAYOUT.editorSplitPercent,
      readDispatchIds: Array.isArray(parsed.readDispatchIds)
        ? parsed.readDispatchIds.filter((id): id is string => typeof id === 'string')
        : [...DEFAULT_LAYOUT.readDispatchIds],
      pinnedRowIds: Array.isArray(parsed.pinnedRowIds)
        ? parsed.pinnedRowIds.filter((id): id is string => typeof id === 'string')
        : [...DEFAULT_LAYOUT.pinnedRowIds],
      accuseModalOpen:
        typeof parsed.accuseModalOpen === 'boolean'
          ? parsed.accuseModalOpen
          : DEFAULT_LAYOUT.accuseModalOpen,
    };
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

export function filterSchemaTables(tables: SchemaTable[], query: string): SchemaTable[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return tables;

  return tables
    .map((table) => {
      const tableMatches =
        table.name.toLowerCase().includes(normalized) ||
        table.description.toLowerCase().includes(normalized);
      if (tableMatches) {
        return table;
      }
      const matchingColumns = table.columns.filter(
        (col) =>
          col.name.toLowerCase().includes(normalized) ||
          col.type.toLowerCase().includes(normalized) ||
          (col.key && col.key.toLowerCase().includes(normalized))
      );
      if (matchingColumns.length > 0) {
        return { ...table, columns: matchingColumns };
      }
      return null;
    })
    .filter((t): t is SchemaTable => t !== null);
}

export function sortQueryRows(
  rows: QueryResultRow[],
  sort: SortConfig | null
): QueryResultRow[] {
  if (!sort) return rows;
  const { column, direction } = sort;
  const multiplier = direction === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    const valA = a.values[column];
    const valB = b.values[column];

    // Always place NULL values at the bottom regardless of sort direction
    if (valA === null && valB === null) return 0;
    if (valA === null || valA === undefined) return 1;
    if (valB === null || valB === undefined) return -1;

    if (typeof valA === 'number' && typeof valB === 'number') {
      return (valA - valB) * multiplier;
    }

    return String(valA).localeCompare(String(valB), undefined, { numeric: true }) * multiplier;
  });
}

export function runMockSqlQuery(sql: string): QueryResultSet {
  const trimmed = sql.trim();
  if (!trimmed) {
    return {
      columns: [],
      rows: [],
      executionMs: 1,
      sourceTable: 'none',
      error: 'Query buffer is empty. Enter a SELECT statement to query the case archive.',
    };
  }

  const lower = trimmed.toLowerCase();
  if (!lower.startsWith('select') && !lower.startsWith('with') && !lower.startsWith('pragma')) {
    return {
      columns: [],
      rows: [],
      executionMs: 2,
      sourceTable: 'none',
      error: 'Read-only case archive: only SELECT, WITH, or PRAGMA inspection queries are permitted.',
    };
  }

  let rows: QueryResultRow[] = DEFAULT_QUERY_ROWS;
  let columns: string[] = DEFAULT_QUERY_COLUMNS;
  let sourceTable = 'access_events';

  if (lower.includes('call_logs') && !lower.includes('access_events')) {
    rows = CALL_LOGS_MOCK_ROWS;
    columns = Object.keys(CALL_LOGS_MOCK_ROWS[0].values);
    sourceTable = 'call_logs';
  } else if (lower.includes('suspects') && !lower.includes('access_events')) {
    rows = SUSPECTS_MOCK_ROWS;
    columns = Object.keys(SUSPECTS_MOCK_ROWS[0].values);
    sourceTable = 'suspects';
  }

  if (lower.includes('exit_at is null')) {
    rows = rows.filter((r) => r.values.exit_at === null);
  } else if (lower.includes('caller_id is null')) {
    rows = rows.filter((r) => r.values.caller_id === null);
  } else if (lower.includes('override_flag = 1')) {
    rows = rows.filter((r) => r.values.override_flag === 1);
  } else if (lower.includes('duration_sec < 45')) {
    rows = rows.filter(
      (r) => typeof r.values.duration_sec === 'number' && r.values.duration_sec < 45
    );
  }

  return {
    columns,
    rows,
    executionMs: Math.max(3, Math.min(19, Math.round(trimmed.length / 18))),
    sourceTable,
  };
}

const CANDIDATE_BOARD_SLOTS: Array<{ x: number; y: number }> = [
  { x: 492, y: 344 },
  { x: 880, y: 88 },
  { x: 880, y: 344 },
  { x: 64, y: 580 },
  { x: 492, y: 580 },
  { x: 880, y: 580 },
];

export function findOpenBoardPosition(
  existingCards: EvidenceCardData[]
): { x: number; y: number } {
  for (const slot of CANDIDATE_BOARD_SLOTS) {
    const collides = existingCards.some(
      (card) => Math.abs(card.x - slot.x) < 280 && Math.abs(card.y - slot.y) < 180
    );
    if (!collides) {
      return slot;
    }
  }
  const offset = (existingCards.length % 5) * 44;
  return { x: 492 + offset, y: 344 + offset };
}

function formatCompactTimestamp(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'Pinned';
  const timeMatch = raw.match(/\b(\d{2}:\d{2}:\d{2})\b/);
  if (timeMatch) {
    return `${timeMatch[1]} UTC`;
  }
  return raw;
}

export function createEvidenceCardFromRow(
  row: QueryResultRow,
  existingCards: EvidenceCardData[]
): EvidenceCardData {
  const entries = Object.entries(row.values);
  const primaryId = entries[0]?.[1] ?? row.id;
  const nameOrZone =
    row.values.full_name ?? row.values.receiver_number ?? row.values.zone_name ?? `Record #${primaryId}`;
  const secondary =
    row.values.zone_name && row.values.full_name
      ? ` — ${row.values.zone_name}`
      : row.values.department
        ? ` — ${row.values.department}`
        : '';

  const pos = findOpenBoardPosition(existingCards);
  return {
    id: `ev-pin-${row.id}`,
    sourceRowId: row.id,
    kind: 'record',
    title: `${nameOrZone}${secondary}`,
    sourceLabel: `${row.sourceTable} · #${primaryId}`,
    timestamp: formatCompactTimestamp(row.values.swiped_at ?? row.values.called_at),
    x: pos.x,
    y: pos.y,
    fields: entries.slice(1, 5).map(([key, val]) => ({
      label: key,
      value: val === null ? 'NULL' : String(val),
      isNull: val === null,
    })),
  };
}

export function togglePinnedRowState(
  pinnedRowIds: string[],
  cards: EvidenceCardData[],
  row: QueryResultRow
): { pinnedRowIds: string[]; cards: EvidenceCardData[]; isNowPinned: boolean } {
  const alreadyPinned = pinnedRowIds.includes(row.id);

  if (alreadyPinned) {
    return {
      pinnedRowIds: pinnedRowIds.filter((id) => id !== row.id),
      cards: cards.filter((card) => card.sourceRowId !== row.id),
      isNowPinned: false,
    };
  }

  const alreadyHasCard = cards.some((card) => card.sourceRowId === row.id);
  const nextCards = alreadyHasCard
    ? cards
    : [...cards, createEvidenceCardFromRow(row, cards)];

  return {
    pinnedRowIds: [...pinnedRowIds, row.id],
    cards: nextCards,
    isNowPinned: true,
  };
}
