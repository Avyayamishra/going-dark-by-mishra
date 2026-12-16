import {
  buildStorageKey,
  readStorage,
  removeStorage,
  writeStorage,
  type StorageBackend,
} from '../store/storage';
import type { BuilderDraft, BuilderTable } from '../types/communityCase';

export const BUILDER_DRAFT_STORAGE_KEY = buildStorageKey('builder-draft');

function generateShortRandomSalt(): string {
  const bytes = new Uint8Array(6);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `gd-comm-${hex}`;
}

export function createEmptyBuilderDraft(): BuilderDraft {
  return {
    id: 'comm-draft',
    salt: generateShortRandomSalt(),
    title: '',
    author: '',
    tier: 'detective',
    summary: '',
    estimatedMinutes: 10,
    openingDispatch: {
      sender: 'Duty Officer',
      senderRole: 'Incident Desk',
      subject: '',
      timestamp: 'Day 1 · 08:00',
      body: '',
    },
    includeInformantTip: false,
    informantDispatch: {
      sender: 'Anonymous Source',
      senderRole: 'Tip Line',
      subject: '',
      timestamp: 'Day 1 · 09:30',
      body: '',
    },
    tables: [],
    suspects: [
      { id: 'suspect-1', label: '', subtitle: '' },
      { id: 'suspect-2', label: '', subtitle: '' },
    ],
    motives: [
      { id: 'motive-1', label: '' },
      { id: 'motive-2', label: '' },
    ],
    methods: [
      { id: 'method-1', label: '' },
      { id: 'method-2', label: '' },
    ],
    correctSuspectId: 'suspect-1',
    correctMotiveId: 'motive-1',
    correctMethodId: 'method-1',
    evidenceAnchors: [''],
    minEvidenceCards: 1,
    requiredEvidenceMatches: 1,
    debriefHeadline: '',
    debriefSummary: '',
    debriefKeyFindings: [''],
  };
}

export function createStarterTemplateTables(): BuilderTable[] {
  return [
    {
      id: 'starter-staff',
      sourceFileName: 'staff.csv',
      name: 'staff',
      columns: [
        { sourceName: 'badge_id', name: 'badge_id', type: 'TEXT', isPrimaryKey: true },
        { sourceName: 'full_name', name: 'full_name', type: 'TEXT', isPrimaryKey: false },
        { sourceName: 'department', name: 'department', type: 'TEXT', isPrimaryKey: false },
        { sourceName: 'clearance', name: 'clearance', type: 'INTEGER', isPrimaryKey: false },
      ],
      rows: [
        { badge_id: 'B-104', full_name: 'Elena Vance', department: 'Security', clearance: 3 },
        { badge_id: 'B-219', full_name: 'Marcus Bell', department: 'Infrastructure', clearance: 4 },
        { badge_id: 'B-307', full_name: 'Priya Nair', department: 'Finance', clearance: 2 },
        { badge_id: 'B-412', full_name: 'Owen Mercer', department: 'Operations', clearance: 3 },
      ],
    },
    {
      id: 'starter-door-logs',
      sourceFileName: 'door_logs.csv',
      name: 'door_logs',
      columns: [
        { sourceName: 'log_id', name: 'log_id', type: 'INTEGER', isPrimaryKey: true },
        {
          sourceName: 'badge_id',
          name: 'badge_id',
          type: 'TEXT',
          isPrimaryKey: false,
          foreignKey: { targetTable: 'staff', targetColumn: 'badge_id' },
        },
        { sourceName: 'door_name', name: 'door_name', type: 'TEXT', isPrimaryKey: false },
        { sourceName: 'logged_at', name: 'logged_at', type: 'TEXT', isPrimaryKey: false },
        { sourceName: 'status', name: 'status', type: 'TEXT', isPrimaryKey: false },
      ],
      rows: [
        { log_id: 901, badge_id: 'B-104', door_name: 'Lobby North', logged_at: '2026-11-04 21:10:00', status: 'GRANTED' },
        { log_id: 902, badge_id: 'B-307', door_name: 'Finance Wing', logged_at: '2026-11-04 22:05:12', status: 'GRANTED' },
        { log_id: 903, badge_id: 'B-219', door_name: 'Vault 4B', logged_at: '2026-11-05 02:14:48', status: 'OVERRIDE' },
        { log_id: 904, badge_id: 'B-412', door_name: 'Loading Bay', logged_at: '2026-11-05 06:40:00', status: 'GRANTED' },
        { log_id: 905, badge_id: 'B-104', door_name: 'Vault 4B', logged_at: '2026-11-05 07:02:19', status: 'DENIED' },
      ],
    },
  ];
}

export function createStarterTemplateDraft(): BuilderDraft {
  return {
    id: 'comm-starter-vault',
    salt: 'gd-comm-vault4b-v1',
    title: 'The Vault 4B Override',
    author: 'Inspector Desk',
    tier: 'rookie',
    summary:
      'An encrypted ledger drive disappeared from Vault 4B overnight. Cross-reference staff clearances with door access logs to pinpoint the override.',
    estimatedMinutes: 8,
    openingDispatch: {
      sender: 'Captain Holt',
      senderRole: 'Night Watch',
      subject: 'Missing Cold-Storage Drive in Vault 4B',
      timestamp: 'Nov 05 · 07:30',
      body: `At 07:00 this morning, the morning audit crew found the backup ledger drive missing from Vault 4B. The outer lobby cameras cycled off for scheduled maintenance between 02:00 and 02:30, leaving only raw badge reader telemetry.\n\nWe pulled the staff directory and the overnight door logs into your terminal. Identify who entered Vault 4B during the camera blackout, why they targeted the cold-storage drive, and how they bypassed standard entry controls. Pin the corroborating door log row before filing your accusation.`,
    },
    includeInformantTip: true,
    informantDispatch: {
      sender: 'Systems Desk',
      senderRole: 'Physical Security',
      subject: 'Note on OVERRIDE status codes',
      timestamp: 'Nov 05 · 07:45',
      body: `Standard badge swipes log as GRANTED or DENIED. Only level-4 infrastructure badges can trigger an OVERRIDE status on high-security doors during camera maintenance windows.`,
    },
    tables: createStarterTemplateTables(),
    suspects: [
      { id: 'suspect-elena', label: 'Elena Vance', subtitle: 'Security · B-104' },
      { id: 'suspect-marcus', label: 'Marcus Bell', subtitle: 'Infrastructure · B-219' },
      { id: 'suspect-priya', label: 'Priya Nair', subtitle: 'Finance · B-307' },
    ],
    motives: [
      { id: 'motive-audit', label: 'Erase infrastructure audit logs' },
      { id: 'motive-payroll', label: 'Alter Q4 finance payroll' },
      { id: 'motive-cargo', label: 'Conceal loading bay shipment' },
    ],
    methods: [
      { id: 'method-override', label: 'Level-4 badge OVERRIDE during camera blackout' },
      { id: 'method-tailgate', label: 'Tailgated morning security shift' },
      { id: 'method-cloned', label: 'Cloned finance wing keycard' },
    ],
    correctSuspectId: 'suspect-marcus',
    correctMotiveId: 'motive-audit',
    correctMethodId: 'method-override',
    evidenceAnchors: ['B-219', '2026-11-05 02:14:48'],
    minEvidenceCards: 1,
    requiredEvidenceMatches: 1,
    debriefHeadline: 'Vault 4B Override Traced to Marcus Bell',
    debriefSummary: `Door log #903 captured badge B-219 triggering a level-4 OVERRIDE on Vault 4B at 02:14:48—directly inside the scheduled camera blackout. Cross-referencing staff records confirmed B-219 belongs to Infrastructure lead Marcus Bell.`,
    debriefKeyFindings: [
      'door_logs row 903 logged an OVERRIDE on Vault 4B at 2026-11-05 02:14:48.',
      'staff.badge_id = B-219 linked the level-4 override directly to Marcus Bell.',
    ],
  };
}

export function isDraftEffectivelyBlank(draft: BuilderDraft): boolean {
  const hasTitle = draft.title.trim().length > 0;
  const hasBody = draft.openingDispatch.body.trim().length > 0;
  const hasNamedSuspect = draft.suspects.some((s) => s.label.trim().length > 0);
  return !hasTitle && !hasBody && !hasNamedSuspect;
}

export function loadBuilderDraft(backend?: StorageBackend): BuilderDraft {
  const fallback = createEmptyBuilderDraft();
  const parsed = readStorage<Partial<BuilderDraft> | null>(
    BUILDER_DRAFT_STORAGE_KEY,
    null,
    backend
  );
  if (!parsed || typeof parsed !== 'object') {
    return fallback;
  }

  return {
    ...fallback,
    ...parsed,
    salt:
      typeof parsed.salt === 'string' && parsed.salt.trim()
        ? parsed.salt
        : fallback.salt,
    openingDispatch: {
      ...fallback.openingDispatch,
      ...(parsed.openingDispatch ?? {}),
    },
    informantDispatch: {
      ...fallback.informantDispatch,
      ...(parsed.informantDispatch ?? {}),
    },
    tables: Array.isArray(parsed.tables) ? parsed.tables : [],
    suspects:
      Array.isArray(parsed.suspects) && parsed.suspects.length >= 2
        ? parsed.suspects
        : fallback.suspects,
    motives:
      Array.isArray(parsed.motives) && parsed.motives.length >= 2
        ? parsed.motives
        : fallback.motives,
    methods:
      Array.isArray(parsed.methods) && parsed.methods.length >= 2
        ? parsed.methods
        : fallback.methods,
    evidenceAnchors:
      Array.isArray(parsed.evidenceAnchors) && parsed.evidenceAnchors.length > 0
        ? parsed.evidenceAnchors
        : fallback.evidenceAnchors,
    debriefKeyFindings:
      Array.isArray(parsed.debriefKeyFindings) &&
      parsed.debriefKeyFindings.length > 0
        ? parsed.debriefKeyFindings
        : fallback.debriefKeyFindings,
  };
}

export function saveBuilderDraft(
  draft: BuilderDraft,
  backend?: StorageBackend
): void {
  writeStorage(BUILDER_DRAFT_STORAGE_KEY, draft, backend);
}

export function clearBuilderDraft(backend?: StorageBackend): void {
  removeStorage(BUILDER_DRAFT_STORAGE_KEY, backend);
}
