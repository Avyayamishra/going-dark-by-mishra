import type { CaseStageUnlock } from '../../types/case';

export const CASE_04_STAGE_BLACKBOX_SQL = `
CREATE TABLE blackbox_directives (
  id INTEGER PRIMARY KEY,
  directive_code TEXT NOT NULL UNIQUE,
  author_clearance TEXT NOT NULL,
  target_operation TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  payload_summary TEXT NOT NULL,
  auth_signature TEXT NOT NULL,
  FOREIGN KEY (author_clearance) REFERENCES bureau_dossiers(clearance_code)
);

INSERT INTO blackbox_directives (id, directive_code, author_clearance, target_operation, issued_at, payload_summary, auth_signature) VALUES
  (801, 'BLK-AUDIT-01', 'OVR-AT-02', 'VAULT-BACKUP-SYNC', '2026-11-14T20:00:00Z', 'Routine quarterly archival checksum verification across East Coast vaults.', 'SIG-VERIFIED-AT02'),
  (802, 'BLK-AUDIT-02', 'OVR-GP-04', 'Q4-BID-LOCK', '2026-11-18T17:55:00Z', 'Lock sealed-bid audit ledger prior to Chicago Q4 freight auction close.', 'SIG-VERIFIED-GP04'),
  (803, 'BLK-RELAY-03', 'OVR-LL-12', 'ALPINE-KEY-ROTATE', '2026-11-21T06:00:00Z', 'Scheduled quarterly rotation of Munich and Alpine relay session certificates.', 'SIG-VERIFIED-LL12'),
  (804, 'BLK-DECOY-04', 'OVR-AC-01', 'CHICAGO-LEDGER-WIPE', '2026-11-22T21:42:00Z', 'Order emergency purge of Meridian Freight Q4 auction files via Northstar Escrow.', 'SIG-MISMATCH-REVOKED'),
  (805, 'BLK-LEGAL-05', 'OVR-CD-03', 'SUBPOENA-HOLD-04', '2026-11-15T03:05:00Z', 'Preserve East Coast vault access logs and badge terminal snapshots under legal hold.', 'SIG-VERIFIED-CD03'),
  (806, 'BLK-CLEAR-06', 'OVR-MA-06', 'TREASURY-RECONCILE', '2026-11-19T12:15:00Z', 'Reconcile Q4 clearing balances across New York and Rotterdam custodial banks.', 'SIG-VERIFIED-MA06'),
  (807, 'BLK-OPS-07', 'OVR-HK-05', 'ZURICH-SAFEHOUSE', '2026-11-22T16:40:00Z', 'Extend Alpine station courier safehouse lease through end of Q4 cycle.', 'SIG-VERIFIED-HK05'),
  (808, 'BLK-SYS-08', 'OVR-ST-10', 'UPS-DIAGNOSTICS', '2026-11-15T00:15:00Z', 'Export wing C UPS telemetry after midnight voltage sag in Server Room B.', 'SIG-VERIFIED-ST10'),
  (809, 'BLK-GOING-DARK-01', 'OVR-VH-09', 'ALL-ARCHIVES-PURGE', '2026-11-22T21:45:00Z', 'Authorize Vault-4 ledger capture, Q4-Alpha bid siphon, and Alpine courier burn via KMH-ZRH-009; execute Bureau archive blackout at 06:00 UTC.', 'SIG-VERIFIED-VH09'),
  (810, 'BLK-STANDBY-10', 'OVR-IN-08', 'COURIER-CHECKIN', '2026-11-22T22:20:00Z', 'Confirm Prague post-op courier check-in queue awaiting morning control verification.', 'SIG-VERIFIED-IN08');
`;

export const CASE_04_STAGES: CaseStageUnlock[] = [
  {
    id: 'stage-04-blackbox',
    title: 'Blackbox Executive Directives Vault',
    trigger: {
      type: 'query_fingerprint',
      requiredHashes: [
        '16dc7b0f08cfd880bcf53c52e36b934a53faf83225cd701cb57c4d85cf05fd02',
      ],
    },
    unlockSql: CASE_04_STAGE_BLACKBOX_SQL,
    newTables: ['blackbox_directives'],
    unlockDispatch: {
      id: 'disp-403',
      sender: 'Director Mishra',
      senderRole: 'Bureau Oversight — Emergency Channel',
      subject: 'BLACKBOX VAULT UNSEALED: Executive Purge Directive Imminent',
      timestamp: '05:41 UTC',
      priority: 'urgent',
      stageId: 'stage-04-blackbox',
      excerpt:
        'Flagging the Zurich holding account tripped our Blackbox audit mirror. Ten executive directives are now mounted in main.blackbox_directives.',
      body: [
        'Isolating that Zurich syndicate clearing account unlocked the Bureau Blackbox mirror. Ten executive directives are now live in blackbox_directives.',
        'Watch for tampering: one directive carries a revoked signature meant to frame an executive. Join blackbox_directives back to bureau_dossiers, verify SIG-VERIFIED- signatures, and file the final accusation before the 06:00 UTC blackout.',
      ].join('\n\n'),
      attachmentLabel: 'blackbox_directives.sqlite',
    },
  },
];
