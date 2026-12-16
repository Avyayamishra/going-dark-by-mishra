import type {
  BriefingDispatch,
  EvidenceCardData,
  EvidenceConnection,
  QueryHistoryEntry,
  QueryResultRow,
  SchemaTable,
} from '../types/workspace';

export const CASE_METADATA = {
  code: 'CASE 01',
  title: 'THE VANISHING',
  badge: 'CASE 01 // THE VANISHING',
  suspectNames: [
    'Elena Rostova',
    'Marcus Vance',
    'Dr. Aris Thorne',
    'Julian Mercer',
    'Sora Takahashi',
  ],
};

export const MOCK_DISPATCHES: BriefingDispatch[] = [
  {
    id: 'disp-001',
    sender: 'Det. Priya Nair',
    senderRole: 'Homicide & Missing Persons',
    subject: 'Initial Intake: Night Shift Blackout at Meridian Annex',
    timestamp: '02:14 UTC',
    priority: 'urgent',
    excerpt:
      'Lead archivist Clara Lin never exited Building C after the 23:40 power drop. Badge logs are incomplete.',
    body: [
      'Clara Lin clocked into the Meridian Annex Vault at 21:08 and failed to appear for the morning handover. Security cameras on Floor 4 looped static for eleven minutes starting at 23:40.',
      'We have secured an unredacted mirror of the building SQLite archive. Expect dirty timestamps, orphaned foreign keys, and missing badge exits.',
      'Start by cross-referencing the suspects table against access_events between 23:30 and 00:15. Pin any anomalous rows directly to your Evidence Board before drafting an accusation.',
    ],
    attachmentLabel: 'meridian_annex_mirror.sqlite',
  },
  {
    id: 'disp-002',
    sender: 'Forensics Desk',
    senderRole: 'Telecom Subpoena Unit',
    subject: 'Addendum: Burner Tower Dump Appended to call_logs',
    timestamp: '03:02 UTC',
    priority: 'standard',
    excerpt:
      'Unregistered SIM handshakes near the East Loading Bay have been merged into call_logs with NULL caller names.',
    body: [
      'Carrier records from Cell Tower 14B arrived twenty minutes ago and were appended directly to call_logs. Several short-duration calls lack registered subscriber IDs and appear as NULL.',
      'Pay close attention to outbound calls lasting under 45 seconds immediately preceding the vault door override.',
    ],
    attachmentLabel: 'tower_14b_delta.csv',
  },
];

export const MOCK_SCHEMA_TABLES: SchemaTable[] = [
  {
    name: 'suspects',
    rowCount: 18,
    description: 'Personnel and contractors with Meridian Annex clearance.',
    columns: [
      { name: 'suspect_id', type: 'INTEGER', key: 'PK' },
      { name: 'full_name', type: 'TEXT' },
      { name: 'department', type: 'TEXT' },
      { name: 'badge_code', type: 'TEXT' },
      { name: 'alibi_status', type: 'TEXT', nullable: true },
    ],
  },
  {
    name: 'call_logs',
    rowCount: 142,
    description: 'Subpoenaed telecom records and Cell Tower 14B dumps.',
    columns: [
      { name: 'call_id', type: 'INTEGER', key: 'PK' },
      { name: 'caller_id', type: 'INTEGER', key: 'FK', references: 'suspects.suspect_id', nullable: true },
      { name: 'receiver_number', type: 'TEXT' },
      { name: 'called_at', type: 'TEXT' },
      { name: 'duration_sec', type: 'INTEGER' },
      { name: 'cell_tower', type: 'TEXT', nullable: true },
    ],
  },
  {
    name: 'access_events',
    rowCount: 319,
    description: 'RFID badge swipes and manual door overrides across Building C.',
    columns: [
      { name: 'event_id', type: 'INTEGER', key: 'PK' },
      { name: 'suspect_id', type: 'INTEGER', key: 'FK', references: 'suspects.suspect_id' },
      { name: 'zone_name', type: 'TEXT' },
      { name: 'swiped_at', type: 'TEXT' },
      { name: 'exit_at', type: 'TEXT', nullable: true },
      { name: 'override_flag', type: 'INTEGER' },
    ],
  },
];

export const DEFAULT_SQL_QUERY = `SELECT
  a.event_id,
  s.full_name,
  a.zone_name,
  a.swiped_at,
  a.exit_at,
  a.override_flag
FROM access_events a
JOIN suspects s ON s.suspect_id = a.suspect_id
WHERE a.swiped_at >= '2026-11-14 23:30:00'
ORDER BY a.swiped_at ASC;`;

export const DEFAULT_QUERY_COLUMNS = [
  'event_id',
  'full_name',
  'zone_name',
  'swiped_at',
  'exit_at',
  'override_flag',
];

export const DEFAULT_QUERY_ROWS: QueryResultRow[] = [
  {
    id: 'row-ae-401',
    sourceTable: 'access_events',
    values: {
      event_id: 401,
      full_name: 'Elena Rostova',
      zone_name: 'Vault Corridor B',
      swiped_at: '2026-11-14 23:34:12',
      exit_at: '2026-11-14 23:39:04',
      override_flag: 0,
    },
  },
  {
    id: 'row-ae-402',
    sourceTable: 'access_events',
    values: {
      event_id: 402,
      full_name: 'Marcus Vance',
      zone_name: 'Meridian Vault C',
      swiped_at: '2026-11-14 23:38:47',
      exit_at: null,
      override_flag: 1,
    },
  },
  {
    id: 'row-ae-403',
    sourceTable: 'access_events',
    values: {
      event_id: 403,
      full_name: 'Dr. Aris Thorne',
      zone_name: 'Server Mezzanine',
      swiped_at: '2026-11-14 23:41:09',
      exit_at: '2026-11-14 23:54:22',
      override_flag: 0,
    },
  },
  {
    id: 'row-ae-404',
    sourceTable: 'access_events',
    values: {
      event_id: 404,
      full_name: 'Julian Mercer',
      zone_name: 'East Loading Bay',
      swiped_at: '2026-11-14 23:46:55',
      exit_at: null,
      override_flag: 1,
    },
  },
  {
    id: 'row-ae-405',
    sourceTable: 'access_events',
    values: {
      event_id: 405,
      full_name: 'Sora Takahashi',
      zone_name: 'North Atrium',
      swiped_at: '2026-11-14 23:58:18',
      exit_at: '2026-11-15 00:04:11',
      override_flag: 0,
    },
  },
];

export const SUSPECTS_MOCK_ROWS: QueryResultRow[] = [
  {
    id: 'row-sus-01',
    sourceTable: 'suspects',
    values: {
      suspect_id: 101,
      full_name: 'Elena Rostova',
      department: 'Archive Operations',
      badge_code: 'MRD-8812',
      alibi_status: 'Verified',
    },
  },
  {
    id: 'row-sus-02',
    sourceTable: 'suspects',
    values: {
      suspect_id: 102,
      full_name: 'Marcus Vance',
      department: 'Facilities Security',
      badge_code: 'MRD-4409',
      alibi_status: 'Unverified',
    },
  },
  {
    id: 'row-sus-03',
    sourceTable: 'suspects',
    values: {
      suspect_id: 103,
      full_name: 'Dr. Aris Thorne',
      department: 'Cold Storage Audit',
      badge_code: 'MRD-2174',
      alibi_status: 'Partial',
    },
  },
  {
    id: 'row-sus-04',
    sourceTable: 'suspects',
    values: {
      suspect_id: 104,
      full_name: 'Julian Mercer',
      department: 'Night Logistics',
      badge_code: 'MRD-9031',
      alibi_status: null,
    },
  },
  {
    id: 'row-sus-05',
    sourceTable: 'suspects',
    values: {
      suspect_id: 105,
      full_name: 'Sora Takahashi',
      department: 'Systems Compliance',
      badge_code: 'MRD-6150',
      alibi_status: 'Verified',
    },
  },
];

export const CALL_LOGS_MOCK_ROWS: QueryResultRow[] = [
  {
    id: 'row-cl-901',
    sourceTable: 'call_logs',
    values: {
      call_id: 901,
      caller_id: 102,
      receiver_number: '+1-555-0194',
      called_at: '2026-11-14 23:37:52',
      duration_sec: 31,
      cell_tower: 'TOWER-14B',
    },
  },
  {
    id: 'row-cl-902',
    sourceTable: 'call_logs',
    values: {
      call_id: 902,
      caller_id: null,
      receiver_number: '+1-555-0148',
      called_at: '2026-11-14 23:40:03',
      duration_sec: 19,
      cell_tower: 'TOWER-14B',
    },
  },
  {
    id: 'row-cl-903',
    sourceTable: 'call_logs',
    values: {
      call_id: 903,
      caller_id: 104,
      receiver_number: '+1-555-0194',
      called_at: '2026-11-14 23:45:11',
      duration_sec: 42,
      cell_tower: 'TOWER-14B',
    },
  },
  {
    id: 'row-cl-904',
    sourceTable: 'call_logs',
    values: {
      call_id: 904,
      caller_id: 103,
      receiver_number: '+1-555-0112',
      called_at: '2026-11-14 23:51:44',
      duration_sec: 118,
      cell_tower: null,
    },
  },
];

export const INITIAL_QUERY_HISTORY: QueryHistoryEntry[] = [
  {
    id: 'hist-1',
    sql: DEFAULT_SQL_QUERY,
    timestamp: '03:12 UTC',
    rowCount: 5,
  },
  {
    id: 'hist-2',
    sql: `SELECT call_id, caller_id, receiver_number, called_at, duration_sec, cell_tower\nFROM call_logs\nWHERE duration_sec < 45\nORDER BY called_at ASC;`,
    timestamp: '03:06 UTC',
    rowCount: 4,
  },
  {
    id: 'hist-3',
    sql: `SELECT suspect_id, full_name, department, badge_code, alibi_status\nFROM suspects\nORDER BY suspect_id ASC;`,
    timestamp: '02:58 UTC',
    rowCount: 5,
  },
];

export const INITIAL_PINNED_ROW_IDS: string[] = ['row-ae-402'];

export const INITIAL_EVIDENCE_CARDS: EvidenceCardData[] = [
  {
    id: 'ev-vault-override',
    sourceRowId: 'row-ae-402',
    kind: 'record',
    title: 'Marcus Vance — Meridian Vault C',
    sourceLabel: 'access_events · #402',
    timestamp: '23:38:47 UTC',
    x: 64,
    y: 72,
    fields: [
      { label: 'swiped_at', value: '2026-11-14 23:38:47' },
      { label: 'exit_at', value: 'NULL', isNull: true },
      { label: 'override_flag', value: '1 (Manual)' },
    ],
  },
  {
    id: 'ev-burner-call',
    sourceRowId: 'row-cl-901',
    kind: 'record',
    title: 'Outbound Call · +1-555-0194',
    sourceLabel: 'call_logs · #901',
    timestamp: '23:37:52 UTC',
    x: 492,
    y: 88,
    fields: [
      { label: 'caller_id', value: '102 (Marcus Vance)' },
      { label: 'duration_sec', value: '31s' },
      { label: 'cell_tower', value: 'TOWER-14B' },
    ],
  },
  {
    id: 'ev-loading-bay',
    kind: 'note',
    title: 'Timeline Gap — 23:40 Blackout',
    sourceLabel: 'Field Note · Case 01',
    timestamp: '03:15 UTC',
    x: 108,
    y: 344,
    noteText:
      'Vault override happened 55 seconds after the 31-second call on Tower 14B. No exit swipe recorded for Vance or Mercer during the 11-minute camera loop.',
  },
];

export const INITIAL_EVIDENCE_CONNECTIONS: EvidenceConnection[] = [
  {
    id: 'conn-1',
    fromId: 'ev-vault-override',
    toId: 'ev-burner-call',
    label: '55s prior',
  },
  {
    id: 'conn-2',
    fromId: 'ev-vault-override',
    toId: 'ev-loading-bay',
    label: 'missing exit',
  },
];

export const FIELD_MANUAL_SNIPPETS = [
  {
    title: 'Join Events to Suspects',
    description: 'Match foreign keys to uncover who held the badge.',
    sql: `SELECT s.full_name, a.zone_name, a.swiped_at\nFROM access_events a\nJOIN suspects s ON s.suspect_id = a.suspect_id;`,
  },
  {
    title: 'Find Missing Exits (NULL)',
    description: 'Locate records where a badge never swiped out.',
    sql: `SELECT * FROM access_events\nWHERE exit_at IS NULL;`,
  },
  {
    title: 'Filter Short Telecom Calls',
    description: 'Isolate brief burner calls on Tower 14B.',
    sql: `SELECT * FROM call_logs\nWHERE duration_sec < 45 AND cell_tower = 'TOWER-14B';`,
  },
];
