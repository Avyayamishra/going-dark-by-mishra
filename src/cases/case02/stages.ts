import type { CaseStageUnlock } from '../../types/case';

export const CASE_02_STAGE_WIRE_SQL = `
CREATE TABLE offshore_transfers (
  id INTEGER PRIMARY KEY,
  source_vendor_id INTEGER NOT NULL,
  beneficiary_alias TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  settled_at TEXT NOT NULL,
  memo TEXT,
  FOREIGN KEY (source_vendor_id) REFERENCES vendors(id)
);

INSERT INTO offshore_transfers (id, source_vendor_id, beneficiary_alias, amount_usd, settled_at, memo) VALUES
  (801, 304, 'RTM-PORT-OPS', 14200.00, '2026-10-04T11:20:00Z', 'Quarterly berth rebate'),
  (802, 312, 'NO-CHI-05', 8600.00, '2026-10-23T02:15:00Z', 'Q4-PRELIM-CONSULT'),
  (803, 301, 'CHI-FLEET-ESCROW', 12500.00, '2026-11-01T15:00:00Z', 'Annual fuel hedging'),
  (804, 308, 'NO-CHI-05', 38500.00, '2026-11-18T21:14:00Z', 'Q4-ALPHA-REBATE'),
  (805, 312, 'NO-CHI-05', 7900.00, '2026-11-16T03:40:00Z', 'Q4-ROUTE-DATA'),
  (806, 302, 'SEA-DOCK-RESERVE', 9800.00, '2026-11-12T18:30:00Z', 'Container lease renewal'),
  (807, 315, 'MIA-HARBOR-HOLD', 2800.00, '2026-11-15T14:22:00Z', NULL),
  (808, 308, 'BROKER-HOLDING-KY', 3100.00, '2026-11-19T01:05:00Z', 'Clearing fee'),
  (809, 309, 'NY-CUSTOMS-TRUST', 6100.00, '2026-11-14T16:12:00Z', 'Bonded tariff deposit'),
  (810, 304, 'EU-BUNKERING-01', 11400.00, '2026-11-19T10:45:00Z', 'Marine fuel settlement'),
  (811, 317, 'VH-09-ZURICH', 44200.00, '2026-11-19T02:30:00Z', 'KESTREL MERIDIAN // ref 555.019.4821 clearing');
`;

export const CASE_02_STAGES: CaseStageUnlock[] = [
  {
    id: 'stage-02-wire-ledger',
    title: 'Subpoenaed Offshore Wire Ledger',
    trigger: {
      type: 'query_fingerprint',
      requiredHashes: [
        '976512d0049995c3004004517474522e7ca1437c8173fb96e501af75afb84c8b',
      ],
    },
    unlockSql: CASE_02_STAGE_WIRE_SQL,
    newTables: ['offshore_transfers'],
    unlockDispatch: {
      id: 'disp-203',
      sender: 'Bureau Financial Audit',
      senderRole: 'Cross-Border Clearing Desk',
      subject: 'Subpoena Mounted: offshore_transfers Linked to Shell Entity',
      timestamp: '09:30 UTC',
      priority: 'urgent',
      stageId: 'stage-02-wire-ledger',
      excerpt:
        'Flagging the look-alike shell vendor unlocked eleven subpoenaed offshore wire records in offshore_transfers.',
      body: [
        'Your query isolated the unregistered look-alike shell vendor, triggering an expedited FinCEN subpoena. Eleven cross-border clearing wires are now mounted in offshore_transfers.',
        'Join offshore_transfers back to vendors and compare settlement timestamps, memos, and beneficiary_alias initials against your procurement suspect list.',
      ].join('\n\n'),
      attachmentLabel: 'offshore_transfers.sqlite',
    },
  },
];
