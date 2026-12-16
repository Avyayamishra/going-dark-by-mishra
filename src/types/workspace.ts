export type WorkspaceViewMode = 'workspace' | 'split' | 'board';
export type DrawerTab = 'briefing' | 'schema';
export type SchemaSubView = 'tables' | 'er' | 'manual';

export interface BriefingDispatch {
  id: string;
  sender: string;
  senderRole: string;
  subject: string;
  timestamp: string;
  priority: 'urgent' | 'standard';
  excerpt: string;
  body: string[];
  attachmentLabel?: string;
}

export interface SchemaColumn {
  name: string;
  type: string;
  key?: 'PK' | 'FK';
  references?: string;
  nullable?: boolean;
}

export interface SchemaTable {
  name: string;
  rowCount: number;
  description: string;
  columns: SchemaColumn[];
}

export type CellValue = string | number | null;

export interface QueryResultRow {
  id: string;
  sourceTable: string;
  values: Record<string, CellValue>;
}

export interface QueryResultSet {
  columns: string[];
  rows: QueryResultRow[];
  executionMs: number;
  sourceTable: string;
  error?: string;
}

export interface QueryHistoryEntry {
  id: string;
  sql: string;
  timestamp: string;
  rowCount: number;
}

export interface EvidenceCardField {
  label: string;
  value: string;
  isNull?: boolean;
}

export interface EvidenceCardData {
  id: string;
  sourceRowId?: string;
  kind: 'record' | 'note';
  title: string;
  sourceLabel: string;
  timestamp: string;
  x: number;
  y: number;
  fields?: EvidenceCardField[];
  noteText?: string;
}

export interface EvidenceConnection {
  id: string;
  fromId: string;
  toId: string;
  label: string;
}

export interface SortConfig {
  column: string;
  direction: 'asc' | 'desc';
}

export interface PersistedWorkspaceLayout {
  drawerOpen: boolean;
  drawerTab: DrawerTab;
  viewMode: WorkspaceViewMode;
  editorSplitPercent: number;
  readDispatchIds: string[];
  pinnedRowIds: string[];
  accuseModalOpen: boolean;
}
