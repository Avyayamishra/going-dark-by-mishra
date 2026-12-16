import type { CaseStageUnlock } from '../../types/case';

export const CASE_03_STAGE_RELAY_SQL = `
CREATE TABLE relay_intercepts (
  id INTEGER PRIMARY KEY,
  relay_node TEXT NOT NULL,
  sender_serial TEXT NOT NULL,
  intercepted_at TEXT NOT NULL,
  decoded_snippet TEXT NOT NULL,
  checksum TEXT NOT NULL
);

INSERT INTO relay_intercepts (id, relay_node, sender_serial, intercepted_at, decoded_snippet, checksum) VALUES
  (901, 'NODE-BOHEMIA-02', 'DEV-FLC-101', '2026-11-22T21:55:02Z', 'Prague drop confirmed sealed; awaiting morning control verification.', 'SHA-OK-101C'),
  (902, 'NODE-ALPINE-01', 'DEV-VLC-409', '2026-11-22T21:58:04Z', 'Zurich station token check complete; staying at Alpine safehouse.', 'SHA-OK-409B'),
  (903, 'NODE-SEINE-04', 'DEV-SPC-202', '2026-11-22T21:38:03Z', 'Paris courier pouch transferred; departing for Atlantic brief.', 'SHA-OK-202F'),
  (904, 'NODE-ALPINE-09', 'DEV-FLC-101', '2026-11-22T21:27:40Z', 'FALCON confirms sale of Prague dossier to external buyer.', 'CHK-INVALID-DECOY'),
  (905, 'NODE-BAVARIA-03', 'DEV-CPH-505', '2026-11-22T22:02:05Z', 'Munich relay heartbeat nominal; zero dropped frames.', 'SHA-OK-505A'),
  (906, 'NODE-ALPINE-09', 'DEV-CLN-991', '2026-11-22T21:29:21Z', 'Courier ledger transferred to EXT-HANDLER-07; Zurich cloned token burned; payment clearing confirmed.', 'SHA-OK-991A'),
  (907, 'NODE-ALPINE-09', 'DEV-CLN-991', '2026-11-22T21:31:06Z', 'Acknowledge kill-switch; returning to Vienna cover before morning.', 'SHA-OK-991B'),
  (908, 'NODE-DANUBE-05', 'DEV-ORN-606', '2026-11-22T22:15:03Z', 'Arrived Vienna Hbf from Istanbul leg; reporting to CTRL-EAST.', 'SHA-OK-606D'),
  (909, 'NODE-RHINE-04', 'DEV-QRT-212', '2026-11-22T22:18:02Z', 'Frankfurt uplink rotated; Berlin manifest closed.', 'SHA-OK-212E'),
  (910, 'NODE-SAVA-02', 'DEV-WRD-414', '2026-11-22T22:12:04Z', 'Zagreb standby report logged; awaiting dispatcher sign-off.', 'SHA-OK-414C'),
  (911, 'NODE-ALPINE-09', 'DEV-ARC-009', '2026-11-22T21:34:02Z', 'Kestrel Meridian Holdings relay lease extended; callback 15550194821 armed for Blackbox phase.', 'SHA-OK-009Z');
`;

export const CASE_03_STAGES: CaseStageUnlock[] = [
  {
    id: 'stage-03-relay-dump',
    title: 'Alpine Relay Intercept Buffer',
    trigger: {
      type: 'query_fingerprint',
      requiredHashes: [
        '4ffd6688b0df7b8a70b49bb1184810b13388002fdd46c9608c1db9d4c20bec60',
      ],
    },
    unlockSql: CASE_03_STAGE_RELAY_SQL,
    newTables: ['relay_intercepts'],
    unlockDispatch: {
      id: 'disp-303',
      sender: 'Tip Line // "Glass"',
      senderRole: 'Signals Counter-Intelligence',
      subject: 'Relay Buffer Mounted — Warning: Planted Decoy Snippet Detected',
      timestamp: '05:19 UTC',
      priority: 'urgent',
      stageId: 'stage-03-relay-dump',
      excerpt:
        'Eleven decoded intercepts are now live in relay_intercepts. Validate checksums—a rival handler planted one forged decoy.',
      body: [
        'Isolating that cloned device_serial unlocked our Alpine listening-post buffer. Eleven decoded transmissions are now mounted in relay_intercepts.',
        'Proceed carefully: counter-intel detected a forged decoy frame injected on NODE-ALPINE-09 to frame an innocent courier. Inspect the checksum column (valid frames begin with SHA-OK-) to verify the authentic confession before filing your accusation.',
      ].join('\n\n'),
      attachmentLabel: 'relay_intercepts.sqlite',
    },
  },
];
