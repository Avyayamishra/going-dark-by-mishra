import type { CaseAccusationConfig } from '../../types/accusation';
import type { CaseDispatch, CaseTier } from '../../types/case';
import type { CaseHintTopic } from '../../types/hints';

export interface DailyMicroCaseTemplate {
  templateId: string;
  title: string;
  tier: CaseTier;
  summary: string;
  estimatedMinutes: number;
  parQueries: number;
  defaultQuery: string;
  initialDispatches: CaseDispatch[];
  sql: string;
  hints: CaseHintTopic[];
  accusation: Omit<CaseAccusationConfig, 'caseId' | 'caseCode' | 'caseTitle'>;
}

export const DAILY_MICRO_CASE_POOL: readonly DailyMicroCaseTemplate[] = [
  // 1. MIDNIGHT LEDGER — WHERE + LIKE + TRIM
  {
    templateId: 'midnight-ledger',
    title: 'MIDNIGHT LEDGER',
    tier: 'rookie',
    summary:
      'Bearer bonds worth $280,000 left Harbor Trust Vault under an unapproved manual override tag during the 01:00 UTC window.',
    estimatedMinutes: 5,
    parQueries: 5,
    defaultQuery: `SELECT id, transfer_ref, amount_usd, initiated_at
FROM bond_transfers
ORDER BY initiated_at DESC
LIMIT 12;`,
    initialDispatches: [
      {
        id: 'd01-brief',
        sender: 'Det. Priya Nair',
        senderRole: 'Financial Crimes Desk',
        subject: 'Daily Flash: Unapproved Bearer Bond Release at Harbor Trust',
        timestamp: '06:05 UTC',
        priority: 'urgent',
        excerpt:
          '$280,000 in custodial bonds cleared after midnight with a manual override reference.',
        body: `Harbor Trust Vault flagged an unauthorized $280,000 bearer bond release shortly after 01:00 UTC. Automated clearing tags start with AUTO-, whereas emergency desk overrides use the MAN- prefix.\n\nCross-reference bond_transfers against vault_clerks to isolate which Custody clerk pushed the manual release and pin the smoking-gun transfer record.`,
        attachmentLabel: 'harbor_trust_flash.sqlite',
      },
      {
        id: 'd01-tip',
        sender: 'Informant // "Rook"',
        senderRole: 'Field Tip',
        subject: 'Tip: Sloppy Department Spacing in Clerk Roster',
        timestamp: '06:08 UTC',
        priority: 'standard',
        excerpt:
          'Some department names in vault_clerks carry trailing spaces—use TRIM() when filtering.',
        body: `Quick heads-up: Harbor Trust's HR export leaves trailing spaces on certain department names (like 'Custody '). Wrap department comparisons in TRIM() and filter transfer_ref with LIKE 'MAN-%'.`,
      },
    ],
    sql: `PRAGMA foreign_keys = ON;
CREATE TABLE vault_clerks (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  shift_window TEXT NOT NULL,
  clearance TEXT NOT NULL
);
CREATE TABLE bond_transfers (
  id INTEGER PRIMARY KEY,
  clerk_id INTEGER NOT NULL REFERENCES vault_clerks(id),
  transfer_ref TEXT NOT NULL,
  counterparty TEXT NOT NULL,
  amount_usd INTEGER NOT NULL,
  initiated_at TEXT NOT NULL,
  override_note TEXT
);
INSERT INTO vault_clerks (id, full_name, department, shift_window, clearance) VALUES
  (11, 'Martin Hale', 'Custody', 'Day', 'L2'),
  (12, 'Priya Menon', 'Settlement', 'Night', 'L2'),
  (13, 'Owen Gallagher', 'Custody', 'Night', 'L3'),
  (14, 'Rachel Kline', 'Custody ', 'Night', 'L3'),
  (15, 'Darius Vance', 'Compliance', 'Day', 'L3'),
  (16, 'Nadia Osei', 'Settlement ', 'Night', 'L2'),
  (17, 'Kenji Mori', 'Treasury', 'Day', 'L2'),
  (18, 'Lydia Brooks', 'Custody', 'Day', 'L2'),
  (19, 'Samir Patel', 'Audit', 'Night', 'L3'),
  (20, 'Clara Novak', 'Treasury', 'Night', 'L2');
INSERT INTO bond_transfers (id, clerk_id, transfer_ref, counterparty, amount_usd, initiated_at, override_note) VALUES
  (401, 11, 'AUTO-101-HTV', 'Northstar Clearing', 42000, '2026-11-10T14:15:00Z', 'Routine batch'),
  (402, 12, 'AUTO-102-HTV', 'Caledonia Bond Desk', 65000, '2026-11-10T22:40:00Z', 'Routine batch'),
  (403, 13, 'AUTO-103-HTV', 'Vanguard Custody', 95000, '2026-11-10T23:05:00Z', 'Nightly sweep'),
  (404, 15, 'MAN-104-HTV', 'Federal Reserve Window', 150000, '2026-11-10T16:20:00Z', 'Approved compliance rebalance'),
  (405, 16, 'AUTO-105-HTV', 'Boreal Capital', 31000, '2026-11-10T23:30:00Z', 'Routine batch'),
  (406, 17, 'AUTO-106-HTV', 'Eastport Securities', 54000, '2026-11-10T17:10:00Z', 'Routine batch'),
  (407, 18, 'AUTO-107-HTV', 'Meridian Clearing', 28000, '2026-11-10T15:45:00Z', 'Routine batch'),
  (408, 19, 'MAN-108-HTV', 'Internal Escrow Test', 12000, '2026-11-11T00:15:00Z', 'Scheduled audit drill'),
  (409, 20, 'AUTO-109-HTV', 'Redwood Fixed Income', 76000, '2026-11-11T00:25:00Z', 'Nightly sweep'),
  (410, 12, 'AUTO-110-HTV', 'Beacon Asset Trust', 84000, '2026-11-11T00:40:00Z', 'Routine batch'),
  (411, 13, 'AUTO-111-HTV', 'Northstar Clearing', 110000, '2026-11-11T00:52:00Z', 'Nightly sweep'),
  (412, 16, 'AUTO-112-HTV', 'Caledonia Bond Desk', 47000, '2026-11-11T01:02:00Z', 'Routine batch'),
  (413, 11, 'AUTO-113-HTV', 'Vanguard Custody', 39000, '2026-11-10T13:10:00Z', 'Routine batch'),
  (414, 15, 'AUTO-114-HTV', 'Eastport Securities', 61000, '2026-11-10T15:00:00Z', 'Routine batch'),
  (415, 20, 'AUTO-115-HTV', 'Meridian Clearing', 53000, '2026-11-11T01:08:00Z', 'Routine batch'),
  (416, 13, 'MAN-116-HTV', 'Harbor Reserve Vault', 45000, '2026-11-10T21:15:00Z', 'Dual-signed liquidity move'),
  (417, 17, 'AUTO-117-HTV', 'Boreal Capital', 22000, '2026-11-10T18:05:00Z', 'Routine batch'),
  (418, 19, 'AUTO-118-HTV', 'Beacon Asset Trust', 88000, '2026-11-11T01:09:00Z', 'Routine batch'),
  (419, 14, 'MAN-774-HTV', 'Cayman Private Clearing', 280000, '2026-11-11T01:12:00Z', 'Brokerage margin call release - single key'),
  (420, 12, 'AUTO-120-HTV', 'Redwood Fixed Income', 44000, '2026-11-11T01:28:00Z', 'Routine batch'),
  (421, 16, 'AUTO-121-HTV', 'Northstar Clearing', 29000, '2026-11-11T01:40:00Z', 'Routine batch'),
  (422, 18, 'AUTO-122-HTV', 'Vanguard Custody', 51000, '2026-11-10T16:55:00Z', 'Routine batch'),
  (423, 13, 'AUTO-123-HTV', 'Caledonia Bond Desk', 67000, '2026-11-11T02:05:00Z', 'Nightly sweep'),
  (424, 20, 'AUTO-124-HTV', 'Eastport Securities', 33000, '2026-11-11T02:20:00Z', 'Routine batch');`,
    hints: [
      {
        id: 'd01-h1',
        title: 'Filter manual override transfers',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Narrow down the transfer ledger to rows that used a manual override prefix instead of automated clearing.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Inspect bond_transfers.transfer_ref and bond_transfers.amount_usd around the 01:00 UTC window.',
            highlightTables: ['bond_transfers'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Filter transfer references starting with MAN- and sort by amount:',
            sqlExample: `SELECT id, clerk_id, transfer_ref, amount_usd, initiated_at, override_note
FROM bond_transfers
WHERE transfer_ref LIKE 'MAN-%'
ORDER BY amount_usd DESC;`,
          },
        ],
      },
      {
        id: 'd01-h2',
        title: 'Join the clerk roster with TRIM()',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Match the flagged transfer to its authorizing clerk and clean trailing whitespace on department names.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Join bond_transfers.clerk_id to vault_clerks.id and normalize vault_clerks.department with TRIM().',
            highlightTables: ['vault_clerks', 'bond_transfers'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Join both tables and inspect Custody manual overrides:',
            sqlExample: `SELECT b.id, c.full_name, TRIM(c.department) AS dept, b.transfer_ref, b.amount_usd, b.override_note
FROM bond_transfers b
JOIN vault_clerks c ON c.id = b.clerk_id
WHERE b.transfer_ref LIKE 'MAN-%'
  AND TRIM(c.department) = 'Custody';`,
          },
        ],
      },
    ],
    accusation: {
      salt: 'going-dark::daily-01-midnight-ledger::v1',
      suspects: [
        { id: 'suspect-o-gallagher', label: 'Owen Gallagher', subtitle: 'Custody · Night Shift' },
        { id: 'suspect-r-kline', label: 'Rachel Kline', subtitle: 'Custody · Night Shift' },
        { id: 'suspect-s-patel', label: 'Samir Patel', subtitle: 'Audit · Night Shift' },
        { id: 'suspect-d-vance', label: 'Darius Vance', subtitle: 'Compliance · Day Shift' },
      ],
      motives: [
        { id: 'motive-margin-call', label: 'Cover Personal Brokerage Margin Call', subtitle: 'Diverted bearer bonds to satisfy an overnight private margin call' },
        { id: 'motive-audit-coverup', label: 'Conceal Missing Quarterly Reserves', subtitle: 'Masked an earlier settlement shortfall before morning reconciliation' },
        { id: 'motive-rival-bribe', label: 'Rival Desk Kickback', subtitle: 'Accepted an external payoff to redirect institutional clearing volume' },
      ],
      methods: [
        { id: 'method-manual-override', label: 'Single-Key Manual Transfer Override', subtitle: 'Bypassed automated clearing with a MAN- override code during the night shift' },
        { id: 'method-batch-spoof', label: 'Automated Batch Queue Injection', subtitle: 'Inserted forged entries into the routine AUTO- nightly sweep file' },
        { id: 'method-escrow-clone', label: 'Internal Audit Escrow Replay', subtitle: 'Replayed a prior scheduled audit drill token against live custody accounts' },
      ],
      minEvidenceCards: 1,
      solutionHash: '147bc137c0fc00b6bce5eec97b44e54d1de2fc119e80501dc452365abbb8bee2',
      requiredEvidenceHashes: [
        'd872ceb8aaf18623dc204f3e1774692d6b66d88a2481c8afb7c7957cb3ae4962',
        'b7843204dc9f7081536e30a7b6b695c6065d8ca7ecb80be0676550fb7f8d832e',
        '2fd16becac426eb7d06db0e6a59b813b3348c25b2ca80ee3fc00c54409f568b2',
      ],
      requiredEvidenceMatches: 1,
      debrief: {
        headline: 'Unauthorized Bond Release Traced to Night-Shift Custody Override',
        summary:
          'Filtering manual transfer references and trimming trailing HR department whitespace exposed Custody clerk Rachel Kline behind transfer MAN-774-HTV ($280,000) to Cayman Private Clearing at 01:12 UTC. Her single-key override bypassed dual-custody sign-off to cover a personal brokerage margin call.',
        keyFindings: [
          'Transfer #419 (MAN-774-HTV) moved $280,000 outside routine AUTO- sweeps.',
          'TRIM(department) revealed Rachel Kline was listed under "Custody " with trailing whitespace.',
          'Owen Gallagher’s earlier MAN-116-HTV transfer was a legitimate dual-signed liquidity move.',
        ],
      },
    },
  },

  // 2. SILENT HANDOFF — IS NULL + LEFT JOIN
  {
    templateId: 'silent-handoff',
    title: 'SILENT HANDOFF',
    tier: 'rookie',
    summary:
      'Master courier key K-09 vanished from Northgate Depot’s secure cage without an exit swipe or signed return receipt.',
    estimatedMinutes: 5,
    parQueries: 5,
    defaultQuery: `SELECT id, courier_id, key_tag, entry_time, exit_time
FROM cage_logs
ORDER BY entry_time DESC
LIMIT 12;`,
    initialDispatches: [
      {
        id: 'd02-brief',
        sender: 'Sgt. Elena Vance',
        senderRole: 'Depot Security Division',
        subject: 'Daily Flash: Missing Master Key K-09 at Northgate Depot',
        timestamp: '06:10 UTC',
        priority: 'urgent',
        excerpt:
          'Master key K-09 never returned to the key cabinet and one cage entry never logged an exit.',
        body: `During morning roll call at Northgate Depot, master locker key K-09 was missing from the dispatch cage. Every legitimate key checkout produces a signed row in key_receipts and a matching exit_time in cage_logs.\n\nFind which courier entered the cage with an unclosed exit (NULL) and no corresponding return receipt.`,
        attachmentLabel: 'northgate_depot_cage.sqlite',
      },
      {
        id: 'd02-tip',
        sender: 'Informant // "Rook"',
        senderRole: 'Field Tip',
        subject: 'Tip: Check Unmatched Receipts with LEFT JOIN',
        timestamp: '06:12 UTC',
        priority: 'standard',
        excerpt:
          'Two couriers forgot to badge out, but only one has no signed receipt in key_receipts.',
        body: `Remember: in SQL you must test missing timestamps with IS NULL (not = NULL). LEFT JOIN cage_logs to key_receipts to separate a forgotten exit badge from an actual stolen key.`,
      },
    ],
    sql: `PRAGMA foreign_keys = ON;
CREATE TABLE couriers (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  route_zone TEXT NOT NULL,
  status TEXT NOT NULL
);
CREATE TABLE cage_logs (
  id INTEGER PRIMARY KEY,
  courier_id INTEGER NOT NULL REFERENCES couriers(id),
  key_tag TEXT NOT NULL,
  entry_time TEXT NOT NULL,
  exit_time TEXT,
  gate_note TEXT NOT NULL
);
CREATE TABLE key_receipts (
  id INTEGER PRIMARY KEY,
  cage_log_id INTEGER NOT NULL REFERENCES cage_logs(id),
  signed_by TEXT NOT NULL,
  returned_at TEXT NOT NULL
);
INSERT INTO couriers (id, full_name, route_zone, status) VALUES
  (21, 'Hannah Lind', 'North Loop', 'Active'),
  (22, 'Tomasz Zielinski', 'Harbor Express', 'Active'),
  (23, 'Devon Okafor', 'East Rail', 'Active'),
  (24, 'Mei-Ling Wu', 'Central Hub', 'Active'),
  (25, 'Carlos Mendez', 'South Freight', 'Active'),
  (26, 'Freya Lindqvist', 'North Loop', 'Active'),
  (27, 'Victor Reyes', 'Airport Link', 'Active'),
  (28, 'Amina Farah', 'Central Hub', 'Active'),
  (29, 'Liam OConnor', 'Harbor Express', 'Active'),
  (30, 'Chloe Martin', 'East Rail', 'Active');
INSERT INTO cage_logs (id, courier_id, key_tag, entry_time, exit_time, gate_note) VALUES
  (201, 21, 'K-01', '2026-11-11T19:05:00Z', '2026-11-11T19:12:00Z', 'Standard pickup'),
  (202, 22, 'K-02', '2026-11-11T19:20:00Z', '2026-11-11T19:27:00Z', 'Standard pickup'),
  (203, 24, 'K-03', '2026-11-11T19:45:00Z', '2026-11-11T19:53:00Z', 'Standard pickup'),
  (204, 25, 'K-04', '2026-11-11T20:10:00Z', '2026-11-11T20:19:00Z', 'Standard pickup'),
  (205, 26, 'K-05', '2026-11-11T20:30:00Z', NULL, 'Tailgated behind cart - receipt filed'),
  (206, 27, 'K-06', '2026-11-11T20:55:00Z', '2026-11-11T21:04:00Z', 'Standard pickup'),
  (207, 28, 'K-07', '2026-11-11T21:15:00Z', '2026-11-11T21:22:00Z', 'Standard pickup'),
  (208, 29, 'K-08', '2026-11-11T21:40:00Z', '2026-11-11T21:49:00Z', 'Standard pickup'),
  (209, 30, 'K-10', '2026-11-11T22:05:00Z', '2026-11-11T22:13:00Z', 'Standard pickup'),
  (210, 21, 'K-11', '2026-11-11T22:30:00Z', '2026-11-11T22:38:00Z', 'Standard pickup'),
  (211, 23, 'K-09', '2026-11-11T23:14:00Z', NULL, 'Latch propped - side bay'),
  (212, 22, 'K-12', '2026-11-11T23:30:00Z', '2026-11-11T23:39:00Z', 'Standard pickup'),
  (213, 24, 'K-13', '2026-11-12T00:05:00Z', '2026-11-12T00:14:00Z', 'Standard pickup'),
  (214, 25, 'K-14', '2026-11-12T00:25:00Z', '2026-11-12T00:31:00Z', 'Standard pickup'),
  (215, 28, 'K-15', '2026-11-12T00:50:00Z', '2026-11-12T00:58:00Z', 'Standard pickup');
INSERT INTO key_receipts (id, cage_log_id, signed_by, returned_at) VALUES
  (301, 201, 'Desk Ops A', '2026-11-11T22:10:00Z'),
  (302, 202, 'Desk Ops A', '2026-11-11T22:30:00Z'),
  (303, 203, 'Desk Ops A', '2026-11-11T22:45:00Z'),
  (304, 204, 'Desk Ops B', '2026-11-11T23:05:00Z'),
  (305, 205, 'Desk Ops B', '2026-11-11T23:15:00Z'),
  (306, 206, 'Desk Ops B', '2026-11-11T23:40:00Z'),
  (307, 207, 'Desk Ops B', '2026-11-12T00:10:00Z'),
  (308, 208, 'Desk Ops C', '2026-11-12T00:25:00Z'),
  (309, 209, 'Desk Ops C', '2026-11-12T00:55:00Z'),
  (310, 210, 'Desk Ops C', '2026-11-12T01:20:00Z'),
  (311, 212, 'Desk Ops C', '2026-11-12T02:10:00Z'),
  (312, 213, 'Desk Ops C', '2026-11-12T02:35:00Z'),
  (313, 214, 'Desk Ops C', '2026-11-12T03:00:00Z'),
  (314, 215, 'Desk Ops C', '2026-11-12T03:20:00Z');`,
    hints: [
      {
        id: 'd02-h1',
        title: 'Find cage entries with NULL exits',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Look for couriers who entered the dispatch cage without recording an exit timestamp.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Filter cage_logs where exit_time IS NULL and join couriers to see their names.',
            highlightTables: ['cage_logs', 'couriers'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Check all unclosed cage entries:',
            sqlExample: `SELECT l.id, c.full_name, l.key_tag, l.entry_time, l.gate_note
FROM cage_logs l
JOIN couriers c ON c.id = l.courier_id
WHERE l.exit_time IS NULL;`,
          },
        ],
      },
      {
        id: 'd02-h2',
        title: 'Eliminate couriers who returned their key',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'One of the NULL-exit couriers filed a legitimate return receipt—find the entry with no receipt.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'LEFT JOIN cage_logs to key_receipts on key_receipts.cage_log_id = cage_logs.id and filter key_receipts.id IS NULL.',
            highlightTables: ['cage_logs', 'key_receipts'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Isolate the unreturned key entry:',
            sqlExample: `SELECT l.id, c.full_name, l.key_tag, l.gate_note
FROM cage_logs l
JOIN couriers c ON c.id = l.courier_id
LEFT JOIN key_receipts r ON r.cage_log_id = l.id
WHERE l.exit_time IS NULL AND r.id IS NULL;`,
          },
        ],
      },
    ],
    accusation: {
      salt: 'going-dark::daily-02-silent-handoff::v1',
      suspects: [
        { id: 'suspect-f-lindqvist', label: 'Freya Lindqvist', subtitle: 'North Loop Courier' },
        { id: 'suspect-d-okafor', label: 'Devon Okafor', subtitle: 'East Rail Courier' },
        { id: 'suspect-t-zielinski', label: 'Tomasz Zielinski', subtitle: 'Harbor Express Courier' },
        { id: 'suspect-c-martin', label: 'Chloe Martin', subtitle: 'East Rail Courier' },
      ],
      motives: [
        { id: 'motive-black-market', label: 'Broker Master Key to Fence Syndicate', subtitle: 'Planned to hand off master depot access for high-value freight theft' },
        { id: 'motive-route-sabotage', label: 'Delay Rival Route Shift', subtitle: 'Hid a route key to force overtime penalties on a rival team' },
        { id: 'motive-accidental-loss', label: 'Conceal Negligent Misplacement', subtitle: 'Avoided reporting a lost key during shift handover' },
      ],
      methods: [
        { id: 'method-unlogged-exit', label: 'Propped Side-Bay Exit Without Receipt', subtitle: 'Exited through a propped side bay latch without badging out or signing a return receipt' },
        { id: 'method-forged-receipt', label: 'Forged Desk Ops Sign-Off', subtitle: 'Entered a fake Desk Ops C signature into key_receipts' },
        { id: 'method-badge-swap', label: 'Borrowed Coworker Cage Badge', subtitle: 'Used another courier badge to log both entry and exit' },
      ],
      minEvidenceCards: 1,
      solutionHash: 'eda78b17df210eb19377583385180ae7145d965a355f7aa3a4172c177f4a16ea',
      requiredEvidenceHashes: [
        '19869e7f1ce2bc45e5f9973f9feb29e9b064d74002efe938acf0dd1dfe7c5d67',
        '76185a4cfded22930904cb3c88a9f2df5629448d32a2975a6a33f01c2b50432e',
        'd3cb2cef0520a2e79f3b01949f70743ac3373a47c69ae81eb534b06c881c814b',
        'e90c10601c84a8f211556dc2db70661888c7caf9f6d1c14a9ebbbd2f7c328761',
      ],
      requiredEvidenceMatches: 1,
      debrief: {
        headline: 'Missing Master Key K-09 Traced to Side-Bay Slip-Out',
        summary:
          'Checking NULL exit timestamps alongside LEFT JOIN against key_receipts cleared Freya Lindqvist (who returned K-05 with receipt #305) and isolated East Rail courier Devon Okafor. Cage log #211 recorded him pulling key K-09 at 23:14 UTC and leaving through a propped side-bay latch with no return receipt.',
        keyFindings: [
          'Two rows had NULL exits (#205 and #211), but #205 had a signed return receipt.',
          'Cage log #211 linked Devon Okafor to master key K-09 and note "Latch propped - side bay".',
          'No corresponding key_receipts record was ever logged for cage_log_id 211.',
        ],
      },
    },
  },

  // 3. SPLIT WIRE — GROUP BY + HAVING
  {
    templateId: 'split-wire',
    title: 'SPLIT WIRE',
    tier: 'detective',
    summary:
      'Alder Maritime requires audit sign-off above $5,000, yet someone structured four sub-threshold payouts totaling over $18,000.',
    estimatedMinutes: 5,
    parQueries: 5,
    defaultQuery: `SELECT id, approver_id, vendor_name, amount_usd, paid_at
FROM payouts
ORDER BY paid_at DESC
LIMIT 12;`,
    initialDispatches: [
      {
        id: 'd03-brief',
        sender: 'Inspector Mara Chen',
        senderRole: 'Procurement Audit Unit',
        subject: 'Daily Flash: Sub-$5,000 Payout Structuring at Alder Maritime',
        timestamp: '06:15 UTC',
        priority: 'urgent',
        excerpt:
          'Every individual invoice sat just under the $5,000 audit ceiling, masking an $18,000+ drain.',
        body: `Alder Maritime Freight enforces automatic audit review on any single vendor payout of $5,000 or more. Forensics suspects an approver split a kickback into multiple sub-$5,000 invoices to the same vendor.\n\nAggregate payouts by approver and vendor using GROUP BY and HAVING to expose the structured vendor and authorizing officer.`,
        attachmentLabel: 'alder_maritime_payouts.sqlite',
      },
      {
        id: 'd03-tip',
        sender: 'Informant // "Rook"',
        senderRole: 'Field Tip',
        subject: 'Tip: Aggregate Sub-Threshold Invoices',
        timestamp: '06:18 UTC',
        priority: 'standard',
        excerpt:
          'Filter to payouts < 5000, group by approver and vendor, and look for COUNT(*) >= 3 with SUM > 15000.',
        body: `Don't get distracted by large single legitimate invoices over $5,000—those went through normal audit. Filter WHERE amount_usd < 5000 before grouping, then check HAVING SUM(amount_usd) > 15000.`,
      },
    ],
    sql: `PRAGMA foreign_keys = ON;
CREATE TABLE approvers (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  division TEXT NOT NULL
);
CREATE TABLE payouts (
  id INTEGER PRIMARY KEY,
  approver_id INTEGER NOT NULL REFERENCES approvers(id),
  vendor_name TEXT NOT NULL,
  invoice_ref TEXT NOT NULL,
  amount_usd INTEGER NOT NULL,
  paid_at TEXT NOT NULL
);
INSERT INTO approvers (id, full_name, division) VALUES
  (31, 'Evelyn Ward', 'Port Operations'),
  (32, 'Bram Vermeer', 'Fleet Maintenance'),
  (33, 'Sonia Kapur', 'Fuel Procurement'),
  (34, 'Hector Alvarez', 'Dock Engineering'),
  (35, 'Marco Solis', 'Channel Contracting'),
  (36, 'Nora Callahan', 'Terminal IT'),
  (37, 'Jules Laurent', 'Customs Brokerage'),
  (38, 'Tarek Mansour', 'Safety Compliance');
INSERT INTO payouts (id, approver_id, vendor_name, invoice_ref, amount_usd, paid_at) VALUES
  (501, 31, 'Harbor Crane Works', 'HCW-101', 12400, '2026-11-08T10:15:00Z'),
  (502, 32, 'Baltic Diesel Parts', 'BDP-201', 4200, '2026-11-08T11:00:00Z'),
  (503, 32, 'Baltic Diesel Parts', 'BDP-202', 3900, '2026-11-09T11:30:00Z'),
  (504, 33, 'Oceanic Bunker Fuel', 'OBF-301', 24000, '2026-11-08T14:20:00Z'),
  (505, 34, 'Seawall Steel Supply', 'SSS-109', 4600, '2026-11-08T15:10:00Z'),
  (506, 35, 'Bluefin Dredging LLC', 'BFD-401', 4750, '2026-11-08T16:05:00Z'),
  (507, 36, 'SignalNet Marine', 'SNM-112', 3100, '2026-11-08T17:00:00Z'),
  (508, 37, 'ClearPort Customs', 'CPC-115', 2800, '2026-11-09T09:00:00Z'),
  (509, 35, 'Bluefin Dredging LLC', 'BFD-402', 4600, '2026-11-09T09:40:00Z'),
  (510, 31, 'Harbor Crane Works', 'HCW-102', 3400, '2026-11-09T10:20:00Z'),
  (511, 38, 'Beacon Safety Gear', 'BSG-220', 2150, '2026-11-09T12:15:00Z'),
  (512, 34, 'Seawall Steel Supply', 'SSS-110', 4400, '2026-11-09T13:05:00Z'),
  (513, 35, 'Bluefin Dredging LLC', 'BFD-403', 4800, '2026-11-09T16:45:00Z'),
  (514, 36, 'SignalNet Marine', 'SNM-113', 2950, '2026-11-09T17:30:00Z'),
  (515, 33, 'Oceanic Bunker Fuel', 'OBF-302', 19500, '2026-11-10T08:15:00Z'),
  (516, 37, 'ClearPort Customs', 'CPC-116', 2600, '2026-11-10T09:10:00Z'),
  (517, 35, 'Bluefin Dredging LLC', 'BFD-404', 4600, '2026-11-10T11:20:00Z'),
  (518, 32, 'Anchor Hydraulics', 'AHY-088', 4100, '2026-11-10T12:00:00Z'),
  (519, 38, 'Beacon Safety Gear', 'BSG-221', 1900, '2026-11-10T13:15:00Z'),
  (520, 31, 'Tidewater Tug Services', 'TTS-510', 14200, '2026-11-10T14:00:00Z'),
  (521, 34, 'Dockside Concrete', 'DCC-301', 3850, '2026-11-10T15:10:00Z'),
  (522, 36, 'SignalNet Marine', 'SNM-114', 2700, '2026-11-10T16:00:00Z'),
  (523, 35, 'Channel Buoy Works', 'CBW-201', 3200, '2026-11-10T16:30:00Z'),
  (524, 37, 'ClearPort Customs', 'CPC-117', 2400, '2026-11-10T17:10:00Z');`,
    hints: [
      {
        id: 'd03-h1',
        title: 'Group sub-$5,000 payouts by vendor',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Look for a single vendor receiving repeated invoices just below the $5,000 audit threshold.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Aggregate payouts.amount_usd grouped by payouts.approver_id and payouts.vendor_name where amount_usd < 5000.',
            highlightTables: ['payouts'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Sum sub-threshold payouts with GROUP BY and HAVING:',
            sqlExample: `SELECT approver_id, vendor_name, COUNT(*) AS invoice_count, SUM(amount_usd) AS total_usd
FROM payouts
WHERE amount_usd < 5000
GROUP BY approver_id, vendor_name
HAVING SUM(amount_usd) > 15000;`,
          },
        ],
      },
      {
        id: 'd03-h2',
        title: 'Join the approver directory',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Attach the approver’s full name to the grouped totals so you can verify who authorized the split invoices.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'JOIN approvers on approvers.id = payouts.approver_id.',
            highlightTables: ['approvers', 'payouts'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Identify the approver and shell vendor in one query:',
            sqlExample: `SELECT a.full_name, p.vendor_name, COUNT(*) AS invoice_count, SUM(p.amount_usd) AS total_usd
FROM payouts p
JOIN approvers a ON a.id = p.approver_id
WHERE p.amount_usd < 5000
GROUP BY a.full_name, p.vendor_name
HAVING COUNT(*) >= 3
ORDER BY total_usd DESC;`,
          },
        ],
      },
    ],
    accusation: {
      salt: 'going-dark::daily-03-split-wire::v1',
      suspects: [
        { id: 'suspect-m-solis', label: 'Marco Solis', subtitle: 'Channel Contracting' },
        { id: 'suspect-b-vermeer', label: 'Bram Vermeer', subtitle: 'Fleet Maintenance' },
        { id: 'suspect-h-alvarez', label: 'Hector Alvarez', subtitle: 'Dock Engineering' },
        { id: 'suspect-n-callahan', label: 'Nora Callahan', subtitle: 'Terminal IT' },
      ],
      motives: [
        { id: 'motive-kickback-split', label: 'Shell Vendor Kickback Funnel', subtitle: 'Siphoned contracting funds through an unregistered dredging shell' },
        { id: 'motive-budget-burn', label: 'Year-End Budget Padding', subtitle: 'Pre-paid routine dock maintenance before fiscal close' },
        { id: 'motive-emergency-repair', label: 'Unapproved Emergency Dredging', subtitle: 'Paid rush fees to clear a blocked berth without waiting for sign-off' },
      ],
      methods: [
        { id: 'method-threshold-smurfing', label: 'Sub-$5,000 Invoice Structuring', subtitle: 'Split $18,750 across four $4,600–$4,800 invoices to evade audit review' },
        { id: 'method-duplicate-billing', label: 'Duplicate Fuel Invoice Replay', subtitle: 'Submitted identical bunker fuel invoices twice in 48 hours' },
        { id: 'method-vendor-swap', label: 'Altered Vendor IBAN Routing', subtitle: 'Replaced an approved crane contractor’s bank account before settlement' },
      ],
      minEvidenceCards: 1,
      solutionHash: '03c821a41eb1fe8ce941fcad7f9fa43668adbec422092851ca8ac69aa9f78ba8',
      requiredEvidenceHashes: [
        'ae26cd4821bfad1a4a6b84abe0a93c80d6f742a6d5f1500bd1945753a55e40d2',
        'b51fc710d3f0ef74f2bdbaf9ea9a536a99664b98765f4a961c5d296d4f35dc87',
        'f448238c99014fb35adb2aaba368b5394982e36090f6027db6f2223d709e012c',
        '027cbd5db14fa72e629949ed6d9046e5ccfa7b6fd94c9b8837e9cbe3cba34c35',
      ],
      requiredEvidenceMatches: 1,
      debrief: {
        headline: 'Structured $18,750 Shell Payout Ring Exposed',
        summary:
          'Grouping sub-$5,000 invoices by approver and vendor exposed Channel Contracting officer Marco Solis approving four consecutive payouts (BFD-401 through BFD-404) totaling $18,750 to Bluefin Dredging LLC—each carefully sized just below the $5,000 audit ceiling.',
        keyFindings: [
          'Bluefin Dredging LLC received 4 invoices ($4,750 + $4,600 + $4,800 + $4,600 = $18,750) in 48 hours.',
          'Every invoice stayed under the $5,000 automatic audit review limit.',
          'All four approvals were signed exclusively by Marco Solis.',
        ],
      },
    },
  },

  // 4. CLOCK DRIFT — Timezone Offset Normalization (-05:00 vs Z)
  {
    templateId: 'clock-drift',
    title: 'CLOCK DRIFT',
    tier: 'detective',
    summary:
      'Meridian North Substation lost telemetry at 01:15 UTC, yet one keypad logged local -05:00 time to mask who entered minutes earlier.',
    estimatedMinutes: 5,
    parQueries: 5,
    defaultQuery: `SELECT id, tech_id, panel_code, swiped_at
FROM substation_swipes
ORDER BY swiped_at DESC
LIMIT 12;`,
    initialDispatches: [
      {
        id: 'd04-brief',
        sender: 'Det. Priya Nair',
        senderRole: 'Infrastructure Forensics',
        subject: 'Daily Flash: Telemetry Relay Blackout at 01:15 UTC',
        timestamp: '06:20 UTC',
        priority: 'urgent',
        excerpt:
          'Relay panel RELAY-N4 tripped offline at 2026-11-08 01:15 UTC—watch out for mixed timezone offsets.',
        body: `Telemetry at Meridian North Substation dropped dead at 2026-11-08T01:15:00Z. A naive text sort on swiped_at puts a decoy technician right near 01:15, because Panel RELAY-N4 logs local EST (-05:00) instead of UTC (Z).\n\nNormalize swiped_at with SQLite's datetime() function to pinpoint who actually swiped into the relay bay between 01:05 and 01:16 UTC.`,
        attachmentLabel: 'meridian_substation.sqlite',
      },
      {
        id: 'd04-tip',
        sender: 'Informant // "Rook"',
        senderRole: 'Field Tip',
        subject: 'Tip: Normalize Offsets with datetime(swiped_at)',
        timestamp: '06:22 UTC',
        priority: 'standard',
        excerpt:
          'SQLite datetime("2026-11-07T20:12:00-05:00") converts automatically to UTC ("2026-11-08 01:12:00").',
        body: `Never trust raw alphabetical sorting on ISO timestamps with mixed offsets! Call datetime(swiped_at) to convert every -05:00 entry into UTC before ordering or filtering.`,
      },
    ],
    sql: `PRAGMA foreign_keys = ON;
CREATE TABLE technicians (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  specialty TEXT NOT NULL
);
CREATE TABLE substation_swipes (
  id INTEGER PRIMARY KEY,
  tech_id INTEGER NOT NULL REFERENCES technicians(id),
  panel_code TEXT NOT NULL,
  swiped_at TEXT NOT NULL,
  action_note TEXT NOT NULL
);
INSERT INTO technicians (id, full_name, specialty) VALUES
  (41, 'Caleb Foster', 'Grid Telemetry'),
  (42, 'Ananya Rao', 'Relay Diagnostics'),
  (43, 'Jonas Lindholm', 'Power Systems'),
  (44, 'Tessa Brennan', 'Fiber Uplink'),
  (45, 'Rafael Costa', 'Substation HVAC'),
  (46, 'Mina Park', 'Grid Telemetry'),
  (47, 'Gideon Shaw', 'Security Patrol'),
  (48, 'Beatrice Rossi', 'Relay Diagnostics'),
  (49, 'Oskar Novak', 'Backup Generators'),
  (50, 'Yuki Tanaka', 'Power Systems');
INSERT INTO substation_swipes (id, tech_id, panel_code, swiped_at, action_note) VALUES
  (601, 41, 'MAIN-GATE', '2026-11-07T22:10:00Z', 'Shift start'),
  (602, 42, 'RELAY-N1', '2026-11-07T22:45:00Z', 'Voltage check'),
  (603, 43, 'GEN-BAY', '2026-11-07T23:05:00Z', 'Coolant pressure log'),
  (604, 45, 'HVAC-02', '2026-11-07T23:30:00Z', 'Filter swap'),
  (605, 46, 'RELAY-N2', '2026-11-07T23:55:00Z', 'Packet latency check'),
  (606, 47, 'PERIMETER', '2026-11-08T00:15:00Z', 'Routine round'),
  (607, 48, 'RELAY-N1', '2026-11-08T00:35:00Z', 'Firmware audit'),
  (608, 49, 'GEN-BAY', '2026-11-08T00:50:00Z', 'Battery float test'),
  (609, 50, 'MAIN-GATE', '2026-11-08T01:02:00Z', 'Shift exit'),
  (610, 41, 'PERIMETER', '2026-11-08T01:14:00Z', 'Exterior gate badge - nowhere near relay bay'),
  (611, 42, 'MAIN-GATE', '2026-11-08T01:30:00Z', 'Post-outage response arrival'),
  (612, 43, 'RELAY-N4', '2026-11-07T16:40:00-05:00', 'Afternoon inspection'),
  (613, 46, 'RELAY-N4', '2026-11-07T17:15:00-05:00', 'Routine calibration'),
  (614, 48, 'RELAY-N4', '2026-11-07T18:05:00-05:00', 'Signal baseline'),
  (615, 44, 'RELAY-N4', '2026-11-07T20:12:00-05:00', 'Fiber splice cabinet opened - telemetry loop dropped'),
  (616, 45, 'HVAC-02', '2026-11-08T01:45:00Z', 'Emergency fan reset'),
  (617, 47, 'MAIN-GATE', '2026-11-08T01:55:00Z', 'Escorted response team'),
  (618, 49, 'GEN-BAY', '2026-11-08T02:10:00Z', 'Power bus stable'),
  (619, 50, 'RELAY-N2', '2026-11-08T02:25:00Z', 'Uplink check'),
  (620, 41, 'RELAY-N4', '2026-11-08T02:40:00Z', 'Forensic imaging'),
  (621, 42, 'RELAY-N4', '2026-11-08T02:55:00Z', 'Relay restored'),
  (622, 44, 'MAIN-GATE', '2026-11-08T01:21:00Z', 'Rapid exit to service van');`,
    hints: [
      {
        id: 'd04-h1',
        title: 'Convert mixed timestamps to UTC',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Look for entries on RELAY-N4 whose local -05:00 offset lands right before 01:15 UTC.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Compute datetime(substation_swipes.swiped_at) AS utc_time and filter between 2026-11-08 01:05:00 and 01:20:00.',
            highlightTables: ['substation_swipes'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Normalize every swipe to UTC and sort chronologically:',
            sqlExample: `SELECT id, tech_id, panel_code, swiped_at, datetime(swiped_at) AS utc_time, action_note
FROM substation_swipes
WHERE datetime(swiped_at) BETWEEN '2026-11-08 01:05:00' AND '2026-11-08 01:20:00'
ORDER BY utc_time ASC;`,
          },
        ],
      },
      {
        id: 'd04-h2',
        title: 'Identify the technician at RELAY-N4',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Match the relay entries to technician records to distinguish the exterior perimeter patrol from the person inside RELAY-N4.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Join substation_swipes.tech_id to technicians.id and filter panel_code = "RELAY-N4".',
            highlightTables: ['technicians', 'substation_swipes'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Join technicians with UTC-normalized RELAY-N4 swipes:',
            sqlExample: `SELECT s.id, t.full_name, t.specialty, s.panel_code, s.swiped_at, datetime(s.swiped_at) AS utc_time, s.action_note
FROM substation_swipes s
JOIN technicians t ON t.id = s.tech_id
WHERE s.panel_code = 'RELAY-N4'
ORDER BY utc_time DESC;`,
          },
        ],
      },
    ],
    accusation: {
      salt: 'going-dark::daily-04-clock-drift::v1',
      suspects: [
        { id: 'suspect-c-foster', label: 'Caleb Foster', subtitle: 'Grid Telemetry' },
        { id: 'suspect-t-brennan', label: 'Tessa Brennan', subtitle: 'Fiber Uplink' },
        { id: 'suspect-a-rao', label: 'Ananya Rao', subtitle: 'Relay Diagnostics' },
        { id: 'suspect-b-rossi', label: 'Beatrice Rossi', subtitle: 'Relay Diagnostics' },
      ],
      motives: [
        { id: 'motive-data-tap', label: 'Install Covert Fiber Telemetry Tap', subtitle: 'Interrupted relay telemetry to splice an inline monitoring tap into the uplink' },
        { id: 'motive-grid-extortion', label: 'Ransomware Substation Shutdown', subtitle: 'Tripped main generators to force an extortion payout' },
        { id: 'motive-maintenance-haste', label: 'Hide Botched Firmware Upgrade', subtitle: 'Disabled logging after bricking a relay controller' },
      ],
      methods: [
        { id: 'method-local-clock-mask', label: 'Exploited Unsynced -05:00 Keypad Clock', subtitle: 'Opened RELAY-N4 at 20:12 local (01:12 UTC) knowing naive timestamp sorts hide the entry' },
        { id: 'method-remote-reboot', label: 'Remote SCADA Reboot Script', subtitle: 'Triggered a remote relay drop from outside the perimeter gate' },
        { id: 'method-hvac-trip', label: 'Induced Thermal Shutdown via HVAC', subtitle: 'Cut cooling fans in HVAC-02 to overheat the telemetry rack' },
      ],
      minEvidenceCards: 1,
      solutionHash: '01bab54300f8184e2fe10ec689415ab75cf9f59c19c1f9af4fa3e8ab9c5e4de3',
      requiredEvidenceHashes: [
        'b91a3e9edc2b9478cff0a751f0b76c800def3d5fcf3f3c0d03c934f4dce34530',
        '3cc0148cd9419daaa31d1f6a7a32a9c661d326e63a8e9edc98ca2fb8f5d86365',
        '8454dcda40431ff21e454dd2cfc716471bfa172296007c0cce4446506d40c307',
        'a43b849534837b2fb0058e75bb0ec3aebfa53f3eb02150ef91a6842c769abc40',
      ],
      requiredEvidenceMatches: 1,
      debrief: {
        headline: 'UTC Normalization Unmasks RELAY-N4 Fiber Splice Sabotage',
        summary:
          'Converting every substation swipe with datetime() moved Fiber Uplink technician Tessa Brennan’s local -05:00 swipe (#615 at 2026-11-07T20:12:00-05:00) to 01:12:00 UTC—three minutes before the telemetry blackout—followed by her rapid exit at 01:21 UTC.',
        keyFindings: [
          'Caleb Foster’s 01:14 UTC swipe was at the exterior PERIMETER gate, not RELAY-N4.',
          'Swipe #615 (2026-11-07T20:12:00-05:00) normalized to 2026-11-08 01:12:00 UTC inside RELAY-N4.',
          'Tessa Brennan exited MAIN-GATE nine minutes later at 01:21 UTC.',
        ],
      },
    },
  },

  // 5. DOUBLE ALIAS — JOIN + LOWER alias lookup
  {
    templateId: 'double-alias',
    title: 'DOUBLE ALIAS',
    tier: 'rookie',
    summary:
      'Sterling Rail’s sealed bid deck (BID-2026-WEST.pdf) leaked via external handle "iron_sparrow"—match case-varied aliases to the export log.',
    estimatedMinutes: 5,
    parQueries: 5,
    defaultQuery: `SELECT id, staff_id, file_name, downloaded_at, export_hash
FROM doc_downloads
ORDER BY downloaded_at DESC
LIMIT 12;`,
    initialDispatches: [
      {
        id: 'd05-brief',
        sender: 'Det. Priya Nair',
        senderRole: 'Corporate Espionage Desk',
        subject: 'Daily Flash: Sealed Rail Bid Leaked via "iron_sparrow"',
        timestamp: '06:25 UTC',
        priority: 'urgent',
        excerpt:
          'A rival broker received BID-2026-WEST.pdf from encrypted handle "iron_sparrow".',
        body: `Ten minutes before auction lock, Sterling Rail Corp's confidential pricing deck (BID-2026-WEST.pdf) surfaced at a rival brokerage transmitted from external CipherWire handle "iron_sparrow". Internal audit confirmed several analysts viewed the deck, but only one exported an external copy.\n\nJoin staff_directory, chat_handles, and doc_downloads—remembering that handle casing varies—to unmask the insider behind "iron_sparrow" and pin their external export record.`,
        attachmentLabel: 'sterling_rail_leak.sqlite',
      },
      {
        id: 'd05-tip',
        sender: 'Informant // "Rook"',
        senderRole: 'Field Tip',
        subject: 'Tip: Case-Sensitive String Matching in SQLite',
        timestamp: '06:28 UTC',
        priority: 'standard',
        excerpt:
          'SQLite = comparisons are case-sensitive! Wrap chat_handles.handle in LOWER().',
        body: `If WHERE handle = 'iron_sparrow' returns zero rows, normalize casing with LOWER(handle) = 'iron_sparrow', then join to doc_downloads for BID-2026-WEST.pdf.`,
      },
    ],
    sql: `PRAGMA foreign_keys = ON;
CREATE TABLE staff_directory (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL
);
CREATE TABLE chat_handles (
  id INTEGER PRIMARY KEY,
  staff_id INTEGER NOT NULL REFERENCES staff_directory(id),
  handle TEXT NOT NULL,
  client_app TEXT NOT NULL
);
CREATE TABLE doc_downloads (
  id INTEGER PRIMARY KEY,
  staff_id INTEGER NOT NULL REFERENCES staff_directory(id),
  file_name TEXT NOT NULL,
  downloaded_at TEXT NOT NULL,
  export_hash TEXT NOT NULL
);
INSERT INTO staff_directory (id, full_name, role) VALUES
  (51, 'Grant Holloway', 'Bid Director'),
  (52, 'Naomi Cho', 'Senior Pricing Analyst'),
  (53, 'Peter Lind', 'Freight Operations'),
  (54, 'Farah Al-Mansoor', 'Legal Counsel'),
  (55, 'Lucas Meyer', 'Track Engineering'),
  (56, 'Sienna Brooks', 'Financial Modeling'),
  (57, 'Andre Silva', 'Procurement Lead'),
  (58, 'Hana Sato', 'Compliance Officer'),
  (59, 'David Kalu', 'Systems Admin'),
  (60, 'Claire Bennett', 'Executive Assistant');
INSERT INTO chat_handles (id, staff_id, handle, client_app) VALUES
  (1, 51, 'rail_hawk', 'CipherWire'),
  (2, 52, 'IRON_SPARROW', 'CipherWire'),
  (3, 53, 'boxcar_77', 'CipherWire'),
  (4, 54, 'lex_north', 'CipherWire'),
  (5, 55, 'steel_gauge', 'CipherWire'),
  (6, 56, 'delta_grid', 'CipherWire'),
  (7, 57, 'yard_master', 'CipherWire'),
  (8, 58, 'audit_owl', 'CipherWire'),
  (9, 59, 'root_switch', 'CipherWire'),
  (10, 60, 'desk_zero', 'CipherWire');
INSERT INTO doc_downloads (id, staff_id, file_name, downloaded_at, export_hash) VALUES
  (701, 51, 'BID-2026-WEST.pdf', '2026-11-12T15:10:00Z', 'VIEW-101-INT'),
  (702, 54, 'BID-2026-WEST.pdf', '2026-11-12T15:40:00Z', 'VIEW-102-INT'),
  (703, 56, 'Q4-TARIFFS.xlsx', '2026-11-12T16:05:00Z', 'VIEW-103-INT'),
  (704, 53, 'ROUTE-MAP-WEST.pdf', '2026-11-12T16:30:00Z', 'VIEW-104-INT'),
  (705, 57, 'VENDOR-RATES.csv', '2026-11-12T17:00:00Z', 'VIEW-105-INT'),
  (706, 55, 'TRACK-SPECS.pdf', '2026-11-12T17:25:00Z', 'VIEW-106-INT'),
  (707, 58, 'AUDIT-CHECKLIST.pdf', '2026-11-12T18:00:00Z', 'VIEW-107-INT'),
  (708, 59, 'SERVER-INV.csv', '2026-11-12T18:30:00Z', 'VIEW-108-INT'),
  (709, 60, 'BOARD-AGENDA.pdf', '2026-11-12T19:00:00Z', 'VIEW-109-INT'),
  (710, 51, 'Q4-TARIFFS.xlsx', '2026-11-12T19:20:00Z', 'VIEW-110-INT'),
  (711, 56, 'BID-2026-WEST.pdf', '2026-11-12T19:45:00Z', 'VIEW-111-INT'),
  (712, 54, 'LEGAL-RIDER.pdf', '2026-11-12T20:10:00Z', 'VIEW-112-INT'),
  (713, 57, 'BID-2026-EAST.pdf', '2026-11-12T21:05:00Z', 'VIEW-113-INT'),
  (714, 52, 'BID-2026-WEST.pdf', '2026-11-12T22:48:00Z', 'EXF-992-SRC'),
  (715, 59, 'BACKUP-LOG.txt', '2026-11-12T23:05:00Z', 'VIEW-115-INT'),
  (716, 53, 'LOCOMOTIVE-SCHED.csv', '2026-11-12T23:20:00Z', 'VIEW-116-INT'),
  (717, 58, 'COMPLIANCE-NOTE.pdf', '2026-11-12T23:40:00Z', 'VIEW-117-INT'),
  (718, 52, 'Q4-TARIFFS.xlsx', '2026-11-12T14:15:00Z', 'VIEW-118-INT');`,
    hints: [
      {
        id: 'd05-h1',
        title: 'Match the case-varied chat handle',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Look up the employee linked to the external chat alias while ignoring uppercase/lowercase differences.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Join chat_handles.staff_id to staff_directory.id and filter LOWER(chat_handles.handle) = "iron_sparrow".',
            highlightTables: ['chat_handles', 'staff_directory'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Resolve the alias cleanly:',
            sqlExample: `SELECT s.id, s.full_name, s.role, h.handle
FROM chat_handles h
JOIN staff_directory s ON s.id = h.staff_id
WHERE LOWER(h.handle) = 'iron_sparrow';`,
          },
        ],
      },
      {
        id: 'd05-h2',
        title: 'Correlate with BID-2026-WEST.pdf exports',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Verify which BID-2026-WEST.pdf download matches the alias holder and carries an external export hash.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Join doc_downloads on doc_downloads.staff_id = staff_directory.id and filter file_name = "BID-2026-WEST.pdf".',
            highlightTables: ['doc_downloads', 'chat_handles', 'staff_directory'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Join all three tables to pull the smoking-gun export:',
            sqlExample: `SELECT d.id, s.full_name, h.handle, d.file_name, d.downloaded_at, d.export_hash
FROM doc_downloads d
JOIN staff_directory s ON s.id = d.staff_id
JOIN chat_handles h ON h.staff_id = s.id
WHERE LOWER(h.handle) = 'iron_sparrow'
  AND d.file_name = 'BID-2026-WEST.pdf';`,
          },
        ],
      },
    ],
    accusation: {
      salt: 'going-dark::daily-05-double-alias::v1',
      suspects: [
        { id: 'suspect-g-holloway', label: 'Grant Holloway', subtitle: 'Bid Director' },
        { id: 'suspect-n-cho', label: 'Naomi Cho', subtitle: 'Senior Pricing Analyst' },
        { id: 'suspect-s-brooks', label: 'Sienna Brooks', subtitle: 'Financial Modeling' },
        { id: 'suspect-f-almansoor', label: 'Farah Al-Mansoor', subtitle: 'Legal Counsel' },
      ],
      motives: [
        { id: 'motive-competitor-bribe', label: 'Paid Leak to Rival Brokerage', subtitle: 'Sold sealed auction pricing numbers ahead of bid lock' },
        { id: 'motive-whistleblower', label: 'Regulatory Safety Disclosure', subtitle: 'Shared track engineering safety defects with external press' },
        { id: 'motive-insider-short', label: 'Short-Selling Parent Equity', subtitle: 'Leaked quarterly tariff losses to move stock options' },
      ],
      methods: [
        { id: 'method-alias-exfil', label: 'After-Hours Export & CipherWire Alias', subtitle: 'Exported BID-2026-WEST.pdf (EXF-992-SRC) at 22:48 UTC and transmitted it via IRON_SPARROW' },
        { id: 'method-admin-mirror', label: 'Systems Admin Backup Clone', subtitle: 'Copied the nightly archive snapshot from root_switch' },
        { id: 'method-email-bcc', label: 'Silent Legal Rider Attachment', subtitle: 'Embedded pricing tables inside a routine legal rider email' },
      ],
      minEvidenceCards: 1,
      solutionHash: 'e65aa9f91c1cb2956a6d8dad24fccb0cfde41ba310635d3c80a973ecd58c5596',
      requiredEvidenceHashes: [
        '0b5fb9c06fe652523a857c0b73af6536386a9b24ba9b1bc2269f915dfe9952b3',
        '2de7413de089c5a4e0e50d61ea532350315d34466790350213b3378ae2231a6a',
        '21490b6ebbaf06ba8b7ca7d1b1e4e6f1431fd92c1220b73975905ba006a644d2',
        '824098ad88802a150e81c36f2f990cf1cacb7f76101d99c5fa9f9122f157ed3e',
      ],
      requiredEvidenceMatches: 1,
      debrief: {
        headline: 'Sealed Rail Bid Leak Traced to IRON_SPARROW Alias',
        summary:
          'Normalizing handle casing with LOWER() linked CipherWire handle IRON_SPARROW directly to Senior Pricing Analyst Naomi Cho. Download record #714 confirmed she exported BID-2026-WEST.pdf at 22:48 UTC under external export hash EXF-992-SRC.',
        keyFindings: [
          'LOWER(handle) resolved IRON_SPARROW to Naomi Cho (staff_id 52).',
          'Download #714 was the sole external export (EXF-992-SRC) of BID-2026-WEST.pdf.',
          'Grant Holloway, Farah Al-Mansoor, and Sienna Brooks only opened internal VIEW- copies.',
        ],
      },
    },
  },

  // 6. PHANTOM BADGE — JOIN + Flight Manifest Impossible Presence
  {
    templateId: 'phantom-badge',
    title: 'PHANTOM BADGE',
    tier: 'detective',
    summary:
      'Cold storage sensors in Bay 3 were shut off at 03:20 UTC using a badge whose owner was airborne on an overseas flight.',
    estimatedMinutes: 5,
    parQueries: 5,
    defaultQuery: `SELECT id, contractor_id, badge_code, issued_by, zone, swiped_at
FROM cold_vault_swipes
ORDER BY swiped_at DESC
LIMIT 12;`,
    initialDispatches: [
      {
        id: 'd06-brief',
        sender: 'Inspector Mara Chen',
        senderRole: 'Port Logistics Crime Unit',
        subject: 'Daily Flash: Cloned Badge Sabotage in Cold Bay 3',
        timestamp: '06:30 UTC',
        priority: 'urgent',
        excerpt:
          'A contractor badge swiped into Bay 3 while its real holder was flying abroad—find who issued the duplicate.',
        body: `Refrigeration telemetry in Dockside Cold Storage Bay 3 was cut at 03:20 UTC, spoiling a pharmaceutical shipment. Someone swiped a contractor's badge into Bay 3 while that contractor was mid-flight.\n\nJoin cold_vault_swipes against flight_manifests where swiped_at falls between departed_utc and arrived_utc to expose the cloned badge and the security officer who issued it.`,
        attachmentLabel: 'dockside_cold_storage.sqlite',
      },
      {
        id: 'd06-tip',
        sender: 'Informant // "Rook"',
        senderRole: 'Field Tip',
        subject: 'Tip: Use BETWEEN on Departure and Arrival Windows',
        timestamp: '06:32 UTC',
        priority: 'standard',
        excerpt:
          'Any swipe timestamp falling BETWEEN departed_utc AND arrived_utc proves a cloned badge.',
        body: `Remember: the badge holder on the flight manifest is the framed victim! Look at the issued_by column on the impossible swipe row to see who minted the duplicate badge.`,
      },
    ],
    sql: `PRAGMA foreign_keys = ON;
CREATE TABLE contractors (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  company TEXT NOT NULL
);
CREATE TABLE cold_vault_swipes (
  id INTEGER PRIMARY KEY,
  contractor_id INTEGER NOT NULL REFERENCES contractors(id),
  badge_code TEXT NOT NULL,
  issued_by TEXT NOT NULL,
  zone TEXT NOT NULL,
  swiped_at TEXT NOT NULL
);
CREATE TABLE flight_manifests (
  id INTEGER PRIMARY KEY,
  contractor_id INTEGER NOT NULL REFERENCES contractors(id),
  flight_no TEXT NOT NULL,
  destination TEXT NOT NULL,
  departed_utc TEXT NOT NULL,
  arrived_utc TEXT NOT NULL
);
INSERT INTO contractors (id, full_name, company) VALUES
  (61, 'Elena Ruiz', 'CryoMed Freight'),
  (62, 'Marcus Vance', 'NorthPort Temp'),
  (63, 'Katarina Novak', 'Alpine Pharma'),
  (64, 'Tariq Hassan', 'Dockline Logistics'),
  (65, 'Soren Lind', 'Nordic Cold Chain'),
  (66, 'Mei Chen', 'CryoMed Freight'),
  (67, 'Daniel Walsh', 'Beacon Refrigeration'),
  (68, 'Isabelle Moreau', 'Alpine Pharma');
INSERT INTO cold_vault_swipes (id, contractor_id, badge_code, issued_by, zone, swiped_at) VALUES
  (801, 61, 'BDG-409', 'A. Morales', 'Bay 1', '2026-11-12T16:10:00Z'),
  (802, 62, 'BDG-412', 'A. Morales', 'Bay 2', '2026-11-12T18:20:00Z'),
  (803, 63, 'BDG-415', 'R. Osei', 'Bay 3', '2026-11-12T19:05:00Z'),
  (804, 64, 'BDG-418', 'R. Osei', 'Loading Dock', '2026-11-12T20:15:00Z'),
  (805, 65, 'BDG-421', 'H. Weber', 'Bay 1', '2026-11-12T21:40:00Z'),
  (806, 66, 'BDG-424', 'A. Morales', 'Bay 2', '2026-11-12T22:10:00Z'),
  (807, 67, 'BDG-427', 'H. Weber', 'Compressor Room', '2026-11-12T23:00:00Z'),
  (808, 68, 'BDG-430', 'R. Osei', 'Bay 1', '2026-11-13T00:15:00Z'),
  (809, 62, 'BDG-412', 'A. Morales', 'Loading Dock', '2026-11-13T01:10:00Z'),
  (810, 64, 'BDG-418', 'R. Osei', 'Bay 2', '2026-11-13T02:05:00Z'),
  (811, 67, 'BDG-427', 'H. Weber', 'Bay 3', '2026-11-13T02:40:00Z'),
  (812, 61, 'BDG-409-DUP', 'Gabor Kovacs', 'Bay 3', '2026-11-13T03:18:00Z'),
  (813, 65, 'BDG-421', 'H. Weber', 'Loading Dock', '2026-11-13T04:05:00Z'),
  (814, 66, 'BDG-424', 'A. Morales', 'Bay 1', '2026-11-13T04:45:00Z'),
  (815, 63, 'BDG-415', 'R. Osei', 'Bay 2', '2026-11-13T05:10:00Z'),
  (816, 68, 'BDG-430', 'R. Osei', 'Bay 3', '2026-11-13T05:30:00Z');
INSERT INTO flight_manifests (id, contractor_id, flight_no, destination, departed_utc, arrived_utc) VALUES
  (901, 61, 'TP-204', 'Lisbon', '2026-11-12T23:50:00Z', '2026-11-13T07:10:00Z'),
  (902, 62, 'LH-418', 'Frankfurt', '2026-11-11T21:00:00Z', '2026-11-12T05:20:00Z'),
  (903, 63, 'LX-017', 'Zurich', '2026-11-13T09:15:00Z', '2026-11-13T17:00:00Z'),
  (904, 65, 'SK-904', 'Stockholm', '2026-11-11T19:30:00Z', '2026-11-12T03:10:00Z'),
  (905, 67, 'BA-178', 'London', '2026-11-13T11:00:00Z', '2026-11-13T18:15:00Z'),
  (906, 68, 'AF-023', 'Paris', '2026-11-11T18:00:00Z', '2026-11-12T01:40:00Z');`,
    hints: [
      {
        id: 'd06-h1',
        title: 'Find swipes occurring mid-flight',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Compare contractor vault swipes against their overseas flight windows to spot an impossible presence.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Join cold_vault_swipes to flight_manifests on contractor_id where swiped_at BETWEEN departed_utc AND arrived_utc.',
            highlightTables: ['cold_vault_swipes', 'flight_manifests'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Isolate the impossible badge swipe:',
            sqlExample: `SELECT s.id, c.full_name AS badge_holder, s.badge_code, s.issued_by, s.zone, s.swiped_at, f.flight_no
FROM cold_vault_swipes s
JOIN flight_manifests f ON f.contractor_id = s.contractor_id
JOIN contractors c ON c.id = s.contractor_id
WHERE s.swiped_at BETWEEN f.departed_utc AND f.arrived_utc;`,
          },
        ],
      },
      {
        id: 'd06-h2',
        title: 'Trace who issued the duplicate badge',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'The contractor on the flight was framed—check which security badge issuer minted the -DUP credential.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Inspect cold_vault_swipes.issued_by and cold_vault_swipes.badge_code on the Bay 3 swipe at 03:18 UTC.',
            highlightTables: ['cold_vault_swipes'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Check all duplicate badge codes directly:',
            sqlExample: `SELECT id, badge_code, issued_by, zone, swiped_at
FROM cold_vault_swipes
WHERE badge_code LIKE '%-DUP';`,
          },
        ],
      },
    ],
    accusation: {
      salt: 'going-dark::daily-06-phantom-badge::v1',
      suspects: [
        { id: 'suspect-e-ruiz', label: 'Elena Ruiz', subtitle: 'CryoMed Freight Contractor' },
        { id: 'suspect-g-kovacs', label: 'Gabor Kovacs', subtitle: 'Badge Issuance Operations' },
        { id: 'suspect-h-weber', label: 'H. Weber', subtitle: 'Badge Issuance Operations' },
        { id: 'suspect-d-walsh', label: 'Daniel Walsh', subtitle: 'Beacon Refrigeration' },
      ],
      motives: [
        { id: 'motive-cargo-spoilage', label: 'Insurance & Rival Pharma Spoilage Sabotage', subtitle: 'Spoiled CryoMed’s cold-chain shipment to trigger contract default' },
        { id: 'motive-copper-theft', label: 'Industrial Compressor Theft', subtitle: 'Stripped copper coils from Bay 3 overnight' },
        { id: 'motive-union-dispute', label: 'Port Shift Slowdown Protest', subtitle: 'Disrupted outbound loading schedules during labor negotiations' },
      ],
      methods: [
        { id: 'method-cloned-badge', label: 'Minted Duplicate Contractor Badge While Holder Flew Abroad', subtitle: 'Issued BDG-409-DUP under Elena Ruiz’s profile and entered Bay 3 at 03:18 UTC' },
        { id: 'method-remote-thermostat', label: 'Networked Thermostat Override', subtitle: 'Disabled Bay 3 chillers remotely from the Loading Dock' },
        { id: 'method-tailgate-entry', label: 'Tailgated Behind Maintenance Crew', subtitle: 'Slipped into Bay 3 behind Daniel Walsh without a badge swipe' },
      ],
      minEvidenceCards: 1,
      solutionHash: 'df279a78527efee7dec464814f4e17f039ce03dee6cc1b65f1ddbfef75bb7f6c',
      requiredEvidenceHashes: [
        '126506671ab019b21838d8691103f49db4b94d6d433d9a2a68a882f3506dfe5c',
        '6c521cf0317037ab0c48465123bb27d4c9aac1039f3e8aaeaf3b9e942d54cdc3',
        '8a149829d5fb3a901d3b848b6f712956724b3c43a3ebfd72bde062172e859da5',
        'c2c5abfccdaacb29924e13b2043d3870df7bf5d1f3f121b53961153601d65c1d',
      ],
      requiredEvidenceMatches: 1,
      debrief: {
        headline: 'Airborne Alibi Exposes Duplicate Badge Saboteur',
        summary:
          'Cross-checking cold_vault_swipes against flight_manifests proved Elena Ruiz was airborne on Flight TP-204 to Lisbon when swipe #812 entered Bay 3 at 03:18 UTC. The credential used—BDG-409-DUP—was minted exclusively by Badge Operations officer Gabor Kovacs.',
        keyFindings: [
          'Elena Ruiz departed on TP-204 at 23:50 UTC and landed at 07:10 UTC, clearing her completely.',
          'Swipe #812 used duplicate credential BDG-409-DUP inside Bay 3 two minutes before sensor loss.',
          'Gabor Kovacs was the sole issuer of BDG-409-DUP.',
        ],
      },
    },
  },

  // 7. BURNER ECHO — REPLACE phone normalization + JOIN
  {
    templateId: 'burner-echo',
    title: 'BURNER ECHO',
    tier: 'detective',
    summary:
      'A Pier 7 customs raid came up empty after a burner tip-off—normalize messy phone punctuation to catch the dock broker who placed the call.',
    estimatedMinutes: 5,
    parQueries: 5,
    defaultQuery: `SELECT id, broker_id, dialed_number, called_at, pier_note
FROM port_calls
ORDER BY called_at DESC
LIMIT 12;`,
    initialDispatches: [
      {
        id: 'd07-brief',
        sender: 'Det. Priya Nair',
        senderRole: 'Maritime Enforcement',
        subject: 'Daily Flash: Pier 7 Customs Sweep Burned 11 Minutes Early',
        timestamp: '06:35 UTC',
        priority: 'urgent',
        excerpt:
          'Wiretap intercepts flagged a pre-raid tip-off to burner 555.014.7732, formatted differently in dock phone logs.',
        body: `Customs officers raided Container Lot 7 at Port Beacon at 02:30 UTC only to find the target trailer freshly emptied. Wiretap intercepts in tip_intercepts caught a warning call to burner 555.014.7732 at 02:19 UTC.\n\nNormalize punctuation across tip_intercepts and port_calls using REPLACE() to unmask which dock broker tipped off the smuggling crew.`,
        attachmentLabel: 'port_beacon_wiretap.sqlite',
      },
      {
        id: 'd07-tip',
        sender: 'Informant // "Rook"',
        senderRole: 'Field Tip',
        subject: 'Tip: Strip Punctuation and Compare Last 10 Digits',
        timestamp: '06:38 UTC',
        priority: 'standard',
        excerpt:
          'port_calls uses +1-555-XXX-XXXX while tip_intercepts uses 555.XXX.XXXX.',
        body: `Nested REPLACE() calls strip "+", "-", and "." cleanly, and SUBSTR(..., -10) aligns 10-digit and +1-prefixed numbers in a single JOIN.`,
      },
    ],
    sql: `PRAGMA foreign_keys = ON;
CREATE TABLE dock_brokers (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  pier_assignment TEXT NOT NULL
);
CREATE TABLE port_calls (
  id INTEGER PRIMARY KEY,
  broker_id INTEGER NOT NULL REFERENCES dock_brokers(id),
  dialed_number TEXT NOT NULL,
  called_at TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  pier_note TEXT NOT NULL
);
CREATE TABLE tip_intercepts (
  id INTEGER PRIMARY KEY,
  burner_formatted TEXT NOT NULL,
  intercepted_at TEXT NOT NULL,
  flag_status TEXT NOT NULL
);
INSERT INTO dock_brokers (id, full_name, pier_assignment) VALUES
  (71, 'Arthur Bell', 'Pier 3'),
  (72, 'Nadia Karim', 'Pier 5'),
  (73, 'Mateo Cruz', 'Pier 7'),
  (74, 'Ingrid Solberg', 'Pier 4'),
  (75, 'Kenji Sato', 'Pier 6'),
  (76, 'Sofia Delgado', 'Pier 7'),
  (77, 'Callum Reid', 'Pier 2'),
  (78, 'Zara Mensah', 'Pier 8');
INSERT INTO port_calls (id, broker_id, dialed_number, called_at, duration_sec, pier_note) VALUES
  (901, 71, '+1-555-011-2201', '2026-11-14T00:15:00Z', 45, 'Tug dispatch'),
  (902, 72, '+1-555-011-3302', '2026-11-14T00:32:00Z', 62, 'Manifest update'),
  (903, 73, '+1-555-014-7799', '2026-11-14T00:48:00Z', 30, 'Crane delay'),
  (904, 74, '+1-555-012-4410', '2026-11-14T01:05:00Z', 88, 'Customs form'),
  (905, 75, '+1-555-012-5518', '2026-11-14T01:20:00Z', 24, 'Gate pass'),
  (906, 77, '+1-555-013-6620', '2026-11-14T01:35:00Z', 51, 'Berth assignment'),
  (907, 78, '+1-555-013-7740', '2026-11-14T01:44:00Z', 39, 'Night tally'),
  (908, 71, '+1-555-011-2201', '2026-11-14T01:55:00Z', 19, 'Tug confirmed'),
  (909, 73, '+1-555-014-7711', '2026-11-14T02:02:00Z', 42, 'Trailer seal check'),
  (910, 72, '+1-555-011-3302', '2026-11-14T02:08:00Z', 33, 'Customs queue'),
  (911, 74, '+1-555-012-4410', '2026-11-14T02:11:00Z', 27, 'Bill of lading'),
  (912, 75, '+1-555-012-5518', '2026-11-14T02:14:00Z', 44, 'Shift swap'),
  (913, 77, '+1-555-013-6620', '2026-11-14T02:16:00Z', 18, 'Berth clear'),
  (914, 78, '+1-555-013-7740', '2026-11-14T02:17:00Z', 29, 'Container count'),
  (915, 73, '+1-555-014-7700', '2026-11-14T02:18:00Z', 35, 'Dispatcher line'),
  (916, 76, '+1-555-014-7732', '2026-11-14T02:19:00Z', 22, 'Pier 7 sweep alert'),
  (917, 71, '+1-555-011-2201', '2026-11-14T02:25:00Z', 40, 'Pilot boat'),
  (918, 72, '+1-555-011-3302', '2026-11-14T02:29:00Z', 21, 'Sweep arrival'),
  (919, 76, '+1-555-014-8820', '2026-11-14T02:40:00Z', 15, 'Routine dock line'),
  (920, 75, '+1-555-012-5518', '2026-11-14T02:50:00Z', 31, 'Gate lock');
INSERT INTO tip_intercepts (id, burner_formatted, intercepted_at, flag_status) VALUES
  (1, '555.019.1104', '2026-11-13T19:10:00Z', 'CLEARED'),
  (2, '555.018.2209', '2026-11-13T20:25:00Z', 'CLEARED'),
  (3, '555.017.3315', '2026-11-13T21:40:00Z', 'CLEARED'),
  (4, '555.016.4428', '2026-11-13T23:05:00Z', 'CLEARED'),
  (5, '555.014.7732', '2026-11-14T02:19:00Z', 'RAID_TIPOFF'),
  (6, '555.015.5530', '2026-11-14T02:45:00Z', 'CLEARED');`,
    hints: [
      {
        id: 'd07-h1',
        title: 'Find the RAID_TIPOFF burner number',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Check the wiretap intercepts for the entry flagged as a raid tip-off, then strip its punctuation.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Filter tip_intercepts where flag_status = "RAID_TIPOFF" and normalize burner_formatted with REPLACE().',
            highlightTables: ['tip_intercepts'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Inspect the flagged burner digits:',
            sqlExample: `SELECT id, burner_formatted, REPLACE(burner_formatted, '.', '') AS digits10, intercepted_at
FROM tip_intercepts
WHERE flag_status = 'RAID_TIPOFF';`,
          },
        ],
      },
      {
        id: 'd07-h2',
        title: 'Join normalized numbers to port_calls',
        tiers: [
          {
            tier: 1,
            kind: 'nudge',
            text: 'Compare the last 10 digits of each dock call’s phone number (after stripping + and -) against the normalized burner.',
          },
          {
            tier: 2,
            kind: 'schema',
            text: 'Join port_calls, tip_intercepts, and dock_brokers using SUBSTR(REPLACE(REPLACE(dialed_number, "+", ""), "-", ""), -10).',
            highlightTables: ['port_calls', 'tip_intercepts', 'dock_brokers'],
          },
          {
            tier: 3,
            kind: 'syntax',
            text: 'Unmask the dock broker who placed the tip-off call:',
            sqlExample: `SELECT p.id, b.full_name, b.pier_assignment, p.dialed_number, p.called_at, p.pier_note
FROM port_calls p
JOIN dock_brokers b ON b.id = p.broker_id
JOIN tip_intercepts t
  ON SUBSTR(REPLACE(REPLACE(p.dialed_number, '+', ''), '-', ''), -10)
   = REPLACE(t.burner_formatted, '.', '')
WHERE t.flag_status = 'RAID_TIPOFF';`,
          },
        ],
      },
    ],
    accusation: {
      salt: 'going-dark::daily-07-burner-echo::v1',
      suspects: [
        { id: 'suspect-m-cruz', label: 'Mateo Cruz', subtitle: 'Pier 7 Dock Broker' },
        { id: 'suspect-s-delgado', label: 'Sofia Delgado', subtitle: 'Pier 7 Dock Broker' },
        { id: 'suspect-n-karim', label: 'Nadia Karim', subtitle: 'Pier 5 Dock Broker' },
        { id: 'suspect-k-sato', label: 'Kenji Sato', subtitle: 'Pier 6 Dock Broker' },
      ],
      motives: [
        { id: 'motive-contraband-protection', label: 'Protect Contraband Container Extraction', subtitle: 'Warned smugglers ahead of the Pier 7 customs sweep for a broker cut' },
        { id: 'motive-tariff-avoidance', label: 'Evade Late Demurrage Fees', subtitle: 'Rushed a legitimate client’s trailer off the lot before penalties hit' },
        { id: 'motive-rival-framing', label: 'Sabotage Competing Broker Inspection', subtitle: 'Delayed customs agents to stall a rival pier’s clearance' },
      ],
      methods: [
        { id: 'method-burner-tipoff', label: 'Pre-Raid Burner Call Eleven Minutes Prior', subtitle: 'Dialed +1-555-014-7732 at 02:19 UTC with a Pier 7 sweep alert' },
        { id: 'method-manifest-swap', label: 'Swapped Container Bill of Lading', subtitle: 'Relabeled the target container onto Pier 4’s cleared manifest' },
        { id: 'method-gate-override', label: 'Disabled Gate 6 RFID Scanner', subtitle: 'Let the smuggling truck exit without triggering a port gate log' },
      ],
      minEvidenceCards: 1,
      solutionHash: '639bf25059459572c3e42d37fe495868d346e0e4cf9ccd9cb447348f782e0740',
      requiredEvidenceHashes: [
        'a94ff21719894295c74b2d7f9d8593bc9a0afbcacce2ce17fea3dc287d697ede',
        'e0ce991cfc348acdf7322c62578df4c969bae5b9899d68dc4c97211b984160b1',
        '2f65c513923580edf1636ae65592257e1477cdb7c2533977f5849630ddd14cc2',
        'a90f0a762861fe1c1ac1588cf0902ff9ee2723405e1d5cb396bafa6f8a330415',
        'a1d00c42a28509b4ddbeeecaf76be4ad3e574bb4f328c8183b92ec3eb19d1a09',
      ],
      requiredEvidenceMatches: 1,
      debrief: {
        headline: 'Normalized Burner Line Exposes Pier 7 Sweep Tip-Off',
        summary:
          'Stripping phone punctuation unified wiretap intercept 555.014.7732 (RAID_TIPOFF) with port_calls record #916 (+1-555-014-7732), exposing Pier 7 dock broker Sofia Delgado warning the smuggling crew eleven minutes before customs arrived.',
        keyFindings: [
          'Normalized digits 5550147732 matched tip_intercepts #5 to port_calls #916.',
          'Sofia Delgado placed the 22-second "Pier 7 sweep alert" call at 02:19 UTC.',
          'Fellow Pier 7 broker Mateo Cruz only called internal crane and dispatcher lines.',
        ],
      },
    },
  },
];
