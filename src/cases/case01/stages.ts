import type { CaseStageUnlock } from '../../types/case';

export const CASE_01_STAGE_COMMS_SQL = `
CREATE TABLE encrypted_chat_logs (
  id INTEGER PRIMARY KEY,
  sender_handle TEXT NOT NULL,
  recipient_handle TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  message_text TEXT NOT NULL
);

INSERT INTO encrypted_chat_logs (id, sender_handle, recipient_handle, sent_at, message_text) VALUES
  (701, 'vesper', 'quill', '2026-11-14T22:51:10Z', 'Left the cold-storage ledger on Clara desk before clocking out.'),
  (702, 'ledger', 'audit-bot', '2026-11-14T23:33:05Z', 'Starting quarterly backup tape rotation in Server Room B.'),
  (703, 'broker_zero', 'nighthawk', '2026-11-14T23:36:12Z', 'Window opens in four minutes. Loop floor four and pull Vault Sector 4 drive.'),
  (704, 'nighthawk', 'broker_zero', '2026-11-14T23:41:08Z', 'Vault 4 manual override tripped. Archivist saw the swap—sealing chamber and holding for east exit.'),
  (705, 'pulse', 'switch', '2026-11-14T23:43:55Z', 'Seeing a brief UPS sag on wing C. Checking Server Rm B racks now.'),
  (706, 'dockside', 'tarmac', '2026-11-14T23:58:20Z', 'Compactor lockup at midnight, then closing bay shutters.'),
  (707, 'broker_zero', 'NIGHTHAWK', '2026-11-15T00:12:40Z', 'Van is clear at east service alley. Move in three.'),
  (708, 'NIGHTHAWK', 'broker_zero', '2026-11-15T00:17:02Z', 'Exiting East Loading Bay via manual override. Drive secured, burning handset BRN-7741.'),
  (709, 'coil', 'hvac-dispatch', '2026-11-15T00:25:19Z', 'Filter job in sector 4 finished at 21:42, heading back to drop off contractor key.'),
  (710, 'beacon', 'gatekeeper', '2026-11-15T00:36:44Z', 'Floor 4 cameras back online. Sweeping corridor A next.'),
  (711, 'anchor', 'pulse', '2026-11-15T00:54:12Z', 'Archive DVR copy ready in Security Control.'),
  (712, 'ledger', 'vesper', '2026-11-15T01:49:30Z', 'Compliance logs exported cleanly—no anomalies in Server Room B.'),
  (713, 'broker_zero', 'nighthawk', '2026-11-15T02:02:11Z', 'Payload verified. Settlement cleared.'),
  (714, 'quill', 'vesper', '2026-11-15T02:18:45Z', 'Security says Clara never swiped out of Vault Sector 4.'),
  (715, 'broker_zero', 'halden_audit', '2026-11-15T02:14:00Z', 'Kestrel Meridian Hldgs clearance confirmed. Relay +1-555-019-4821 rotating to Chicago desk.');
`;

export const CASE_01_STAGES: CaseStageUnlock[] = [
  {
    id: 'stage-01-comms',
    title: 'Decrypted Relay Chat Archive',
    trigger: {
      type: 'query_fingerprint',
      requiredHashes: [
        'b3f270a1f3e41aa3c931d691ecc9d741ff11bb255a21f7b5f65e0dec809fb4a5',
      ],
    },
    unlockSql: CASE_01_STAGE_COMMS_SQL,
    newTables: ['encrypted_chat_logs'],
    unlockDispatch: {
      id: 'disp-103',
      sender: 'Informant // "Rook"',
      senderRole: 'Encrypted Tip Line',
      subject: 'Archive Decrypted: Handle-to-Alias Mismatch in encrypted_chat_logs',
      timestamp: '03:18 UTC',
      priority: 'urgent',
      stageId: 'stage-01-comms',
      excerpt:
        'Burner relay decrypted into encrypted_chat_logs. Handles use mixed casing—normalize personnel.alias with TRIM() and LOWER().',
      body: [
        'Pulling that burner handle tripped the handset relay buffer. Fifteen cached messages are now live in encrypted_chat_logs.',
        'Watch the join: chat handles appear in both lowercase and uppercase, while personnel.alias carries leading/trailing spaces. Match them using LOWER(TRIM(...)) to prove who coordinated the Vault Sector 4 drive swap.',
      ].join('\n\n'),
      attachmentLabel: 'encrypted_chat_logs.sqlite',
    },
  },
];
