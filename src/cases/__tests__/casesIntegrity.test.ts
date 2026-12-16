import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { mountCaseDatabases } from '../../engine/multiDbLoader';
import { evaluateQueryStages } from '../../engine/stageEvaluator';
import type { AttachedDatabaseSource, DatabaseSource } from '../../engine/types';
import type { EvidenceCard } from '../../store/useEvidenceStore';
import type { CaseDefinition } from '../../types/case';
import type { CellValue } from '../../types/workspace';
import { verifyAccusation } from '../../utils/caseVerification';
import { getVisibleHintTopics } from '../../utils/hintUtils';
import { CASE_01_VANISHING } from '../case01';
import { CASE_02_DEAD_DROP } from '../case02';
import { CASE_03_GHOST_PROTOCOL } from '../case03';
import { CASE_04_GOING_DARK } from '../case04';
import { CASE_REGISTRY, getCaseById } from '../registry';

let SQL: SqlJsStatic;

beforeAll(async () => {
  SQL = await initSqlJs();
});

function toDbSource(raw: string | Uint8Array): DatabaseSource {
  return typeof raw === 'string'
    ? { kind: 'sql', sql: raw }
    : { kind: 'binary', data: raw };
}

async function openCaseDb(
  caseDef: CaseDefinition,
  applyStages = false
): Promise<Database> {
  const baseRaw = await caseDef.loadBaseSql();
  const stageSqls = applyStages ? caseDef.stages.map((s) => s.unlockSql) : [];
  const attachedSources: AttachedDatabaseSource[] = [];

  if (caseDef.attachedCases && caseDef.attachedCases.length > 0) {
    for (const spec of caseDef.attachedCases) {
      const target = getCaseById(spec.caseId);
      if (!target) continue;
      const attachedBase = await target.loadBaseSql();
      const attachedStages = spec.includeAllStages
        ? target.stages.map((s) => s.unlockSql)
        : [];
      attachedSources.push({
        schemaName: spec.schemaName,
        baseSource: toDbSource(attachedBase),
        stageSqls: attachedStages,
      });
    }
  }

  const db = mountCaseDatabases(SQL, toDbSource(baseRaw), stageSqls, attachedSources);
  // Allow standalone tests that run db.exec(unlocked.unlockSql) mid-test
  db.run('PRAGMA query_only = OFF;');
  return db;
}

function queryObjects(
  db: Database,
  sql: string
): { columns: string[]; rows: Record<string, CellValue>[] } {
  const res = db.exec(sql);
  if (!res || res.length === 0) {
    return { columns: [], rows: [] };
  }
  const { columns, values } = res[0];
  const rows = values.map((vals) => {
    const obj: Record<string, CellValue> = {};
    columns.forEach((col, i) => {
      const raw = vals[i];
      obj[col] =
        raw === null || raw === undefined
          ? null
          : typeof raw === 'number' || typeof raw === 'string'
            ? raw
            : String(raw);
    });
    return obj;
  });
  return { columns, rows };
}

function rowToEvidenceCard(
  caseId: string,
  id: string,
  row: Record<string, CellValue>
): EvidenceCard {
  return {
    id,
    caseId,
    type: 'row',
    title: `Evidence ${id}`,
    columns: Object.keys(row),
    row,
    position: { x: 0, y: 0 },
    pinnedAt: 1700000000000,
  };
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

describe('Campaign Cases Integrity & End-to-End Solvability (Rookie, Detective, Master, Finale)', () => {
  it('registers all four cases in strict tier progression order', () => {
    expect(CASE_REGISTRY.map((c) => c.id)).toEqual([
      'case-01-vanishing',
      'case-02-dead-drop',
      'case-03-ghost-protocol',
      'case-04-going-dark',
    ]);
    expect(CASE_REGISTRY.map((c) => c.tier)).toEqual([
      'rookie',
      'detective',
      'master',
      'finale',
    ]);
    expect(CASE_01_VANISHING.requiresCaseId).toBeUndefined();
    expect(CASE_02_DEAD_DROP.requiresCaseId).toBe('case-01-vanishing');
    expect(CASE_03_GHOST_PROTOCOL.requiresCaseId).toBe('case-02-dead-drop');
    expect(CASE_04_GOING_DARK.requiresCaseIds).toEqual([
      'case-01-vanishing',
      'case-02-dead-drop',
      'case-03-ghost-protocol',
    ]);
  });

  describe.each(CASE_REGISTRY)('$code // $title ($tier)', (caseDef) => {
    it('loads base and stage SQL cleanly with zero foreign_key_check violations and valid defaultQuery', async () => {
      const db = await openCaseDb(caseDef, true);
      try {
        const fkViolations = queryObjects(db, 'PRAGMA foreign_key_check;');
        expect(fkViolations.rows).toEqual([]);

        // All declared stage tables must exist after unlock
        const tables = queryObjects(
          db,
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';"
        ).rows.map((r) => String(r.name));

        for (const stage of caseDef.stages) {
          for (const tbl of stage.newTables) {
            expect(tables).toContain(tbl);
          }
        }

        // Default starter query must execute cleanly and return rows
        const defaultRes = queryObjects(db, caseDef.defaultQuery);
        expect(defaultRes.rows.length).toBeGreaterThan(0);
      } finally {
        db.close();
      }
    });

    it('contains substantial row volume (60+ rows) and zero plaintext answer fields', async () => {
      const db = await openCaseDb(caseDef, false);
      try {
        const tableNames = queryObjects(
          db,
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';"
        ).rows.map((r) => String(r.name));

        let totalRows = 0;
        for (const tbl of tableNames) {
          const countRes = queryObjects(db, `SELECT COUNT(*) AS cnt FROM "${tbl}";`);
          totalRows += Number(countRes.rows[0]?.cnt ?? 0);
        }
        expect(totalRows).toBeGreaterThanOrEqual(60);
      } finally {
        db.close();
      }

      const accKeys = Object.keys(caseDef.accusation);
      expect(accKeys).not.toContain('correctSuspectId');
      expect(accKeys).not.toContain('correctMotiveId');
      expect(accKeys).not.toContain('correctMethodId');
      expect(caseDef.accusation.suspects).toHaveLength(5);
      expect(caseDef.accusation.motives).toHaveLength(4);
      expect(caseDef.accusation.methods).toHaveLength(4);
    });

    it('has concise briefings, an informant tip, and valid 3-tier stage-gated hints', async () => {
      expect(caseDef.initialDispatches.length).toBeGreaterThanOrEqual(2);
      for (const dispatch of [
        ...caseDef.initialDispatches,
        ...caseDef.stages.map((s) => s.unlockDispatch),
      ]) {
        const words = countWords(dispatch.body);
        expect(words).toBeGreaterThanOrEqual(25);
        expect(words).toBeLessThanOrEqual(150);
      }

      const hasInformantTip = [
        ...caseDef.initialDispatches,
        ...caseDef.stages.map((s) => s.unlockDispatch),
      ].some(
        (d) =>
          /informant|tip line/i.test(d.sender) ||
          /informant|tip/i.test(d.subject)
      );
      expect(hasInformantTip).toBe(true);

      const validStageIds = new Set(caseDef.stages.map((s) => s.id));
      expect(caseDef.hints.length).toBeGreaterThanOrEqual(3);
      expect(caseDef.hints.some((h) => Boolean(h.requiresStageId))).toBe(true);

      // Verify every Tier 3 SQL example executes cleanly on the unlocked DB
      const db = await openCaseDb(caseDef, true);
      try {
        for (const topic of caseDef.hints) {
          if (topic.requiresStageId) {
            expect(validStageIds.has(topic.requiresStageId)).toBe(true);
            expect(
              getVisibleHintTopics([topic], []).length
            ).toBe(0);
            expect(
              getVisibleHintTopics([topic], [topic.requiresStageId]).length
            ).toBe(1);
          }

          expect(topic.tiers).toHaveLength(3);
          const tier3 = topic.tiers[2];
          expect(tier3.sqlExample?.trim()).toBeTruthy();
          const res = queryObjects(db, tier3.sqlExample!);
          expect(res.columns.length).toBeGreaterThan(0);
        }
      } finally {
        db.close();
      }
    });
  });

  it('Case 01 (Rookie): verifies messy traps, unlocks stage-01-comms, and solves end-to-end with Rookie SQL', async () => {
    const db = await openCaseDb(CASE_01_VANISHING, false);
    try {
      // Messiness assertions: NULL exits, trailing-space departments, mixed timezone offsets
      const nullExits = queryObjects(
        db,
        'SELECT COUNT(*) AS cnt FROM access_events WHERE exit_time IS NULL;'
      );
      expect(Number(nullExits.rows[0].cnt)).toBeGreaterThanOrEqual(2);

      const messyDepts = queryObjects(
        db,
        "SELECT COUNT(*) AS cnt FROM personnel WHERE department != TRIM(department) OR department != LOWER(department);"
      );
      expect(Number(messyDepts.rows[0].cnt)).toBeGreaterThanOrEqual(4);

      const localOffsets = queryObjects(
        db,
        "SELECT COUNT(*) AS cnt FROM access_events WHERE entry_time LIKE '%-05:00';"
      );
      expect(Number(localOffsets.rows[0].cnt)).toBeGreaterThanOrEqual(2);

      // Reference Rookie query #1: Find manual override / missing exit in Vault Sector 4
      const overrideRes = queryObjects(
        db,
        `SELECT a.id, a.badge_id, p.full_name, a.zone, a.entry_time, a.exit_time, a.terminal_note
         FROM access_events a
         LEFT JOIN personnel p ON p.id = a.person_id
         WHERE a.exit_time IS NULL
           AND a.terminal_note LIKE '%OVERRIDE%';`
      );
      expect(overrideRes.rows).toHaveLength(1);
      expect(overrideRes.rows[0].id).toBe(402);

      // Reference Rookie query #2: Trace burner handle BRN-7741 in call_logs
      const burnerRes = queryObjects(
        db,
        `SELECT c.id, p.full_name, c.receiver_handle, c.started_at, c.duration_sec
         FROM call_logs c
         LEFT JOIN personnel p ON p.id = c.caller_id
         WHERE c.receiver_handle = 'BRN-7741'
           AND c.caller_id IS NOT NULL
         ORDER BY c.started_at ASC;`
      );
      expect(burnerRes.rows.length).toBeGreaterThanOrEqual(2);
      expect(burnerRes.rows[0].id).toBe(901);

      // Mid-case stage unlock triggers cleanly on the burner query result
      const unlocked = await evaluateQueryStages(
        CASE_01_VANISHING.stages,
        new Set(),
        CASE_01_VANISHING.accusation.salt,
        burnerRes
      );
      expect(unlocked.map((s) => s.id)).toEqual(['stage-01-comms']);

      // Apply stage SQL and run alias-normalized query on encrypted_chat_logs
      db.exec(unlocked[0].unlockSql);
      const chatRes = queryObjects(
        db,
        `SELECT m.id, m.sender_handle, p.full_name, m.sent_at, m.message_text
         FROM encrypted_chat_logs m
         JOIN personnel p ON LOWER(TRIM(p.alias)) = LOWER(TRIM(m.sender_handle))
         WHERE m.recipient_handle = 'broker_zero'
         ORDER BY m.sent_at ASC;`
      );
      expect(chatRes.rows.length).toBeGreaterThanOrEqual(2);
      expect(chatRes.rows[0].id).toBe(704);

      // End-to-end hashed accusation verification
      const cards = [
        rowToEvidenceCard(CASE_01_VANISHING.id, 'ev-402', overrideRes.rows[0]),
        rowToEvidenceCard(CASE_01_VANISHING.id, 'ev-901', burnerRes.rows[0]),
        rowToEvidenceCard(CASE_01_VANISHING.id, 'ev-704', chatRes.rows[0]),
      ];

      const verified = await verifyAccusation(
        CASE_01_VANISHING.accusation,
        {
          suspectId: 'pers-102',
          motiveId: 'motive-vault-exfil',
          methodId: 'method-override-burner',
          evidenceCardIds: ['ev-402', 'ev-901'],
        },
        cards
      );
      expect(verified.isSolved).toBe(true);
      expect(verified.matchedAnchorCount).toBe(2);
    } finally {
      db.close();
    }
  });

  it('Case 02 (Detective): verifies split-invoice & typo traps, unlocks stage-02-wire-ledger, and solves with Detective SQL', async () => {
    const db = await openCaseDb(CASE_02_DEAD_DROP, false);
    try {
      // Messiness assertions: NULL tax_id vendors, mixed timezone bid logs, 80+ invoices
      const nullTaxVendors = queryObjects(
        db,
        'SELECT COUNT(*) AS cnt FROM vendors WHERE tax_id IS NULL;'
      );
      expect(Number(nullTaxVendors.rows[0].cnt)).toBeGreaterThanOrEqual(2);

      const invCount = queryObjects(db, 'SELECT COUNT(*) AS cnt FROM invoices;');
      expect(Number(invCount.rows[0].cnt)).toBeGreaterThanOrEqual(80);

      const tzBidLogs = queryObjects(
        db,
        "SELECT COUNT(*) AS cnt FROM bid_access_logs WHERE accessed_at LIKE '%-05:00';"
      );
      expect(Number(tzBidLogs.rows[0].cnt)).toBeGreaterThanOrEqual(4);

      // Reference Detective query #1: GROUP BY + HAVING for sub-$5k split invoices
      const splitRes = queryObjects(
        db,
        `SELECT v.id AS vendor_id, v.vendor_name, v.tax_id, e.name AS approver,
                COUNT(*) AS inv_count, SUM(i.amount_usd) AS total_usd, MAX(i.amount_usd) AS max_inv
         FROM invoices i
         JOIN vendors v ON v.id = i.vendor_id
         JOIN employees e ON e.id = i.approved_by
         GROUP BY v.id, e.id
         HAVING MAX(i.amount_usd) < 5000
            AND COUNT(*) >= 5
            AND SUM(i.amount_usd) > 25000
         ORDER BY total_usd DESC;`
      );
      expect(splitRes.rows).toHaveLength(1);
      expect(splitRes.rows[0].vendor_name).toBe('Northstarr Frieght');

      // Mid-case stage unlock triggers cleanly on isolating the typo shell vendor
      const unlocked = await evaluateQueryStages(
        CASE_02_DEAD_DROP.stages,
        new Set(),
        CASE_02_DEAD_DROP.accusation.salt,
        splitRes
      );
      expect(unlocked.map((s) => s.id)).toEqual(['stage-02-wire-ledger']);

      // Reference Detective query #2: Timezone-normalized pre-auction bid access (18:00–18:47 UTC)
      const bidRes = queryObjects(
        db,
        `SELECT b.id, e.name, b.bid_code, b.accessed_at, datetime(b.accessed_at) AS utc_at, b.ip_region
         FROM bid_access_logs b
         JOIN employees e ON e.id = b.employee_id
         WHERE b.bid_code = 'BID-2026-Q4-ALPHA'
           AND datetime(b.accessed_at) BETWEEN '2026-11-18 18:00:00' AND '2026-11-18 18:47:00'
         ORDER BY utc_at ASC;`
      );
      expect(bidRes.rows).toHaveLength(1);
      expect(bidRes.rows[0].id).toBe(614);

      // Apply stage SQL and verify subpoenaed offshore transfer
      db.exec(unlocked[0].unlockSql);
      const wireRes = queryObjects(
        db,
        `SELECT t.id, v.vendor_name, t.beneficiary_alias, t.amount_usd, t.memo
         FROM offshore_transfers t
         JOIN vendors v ON v.id = t.source_vendor_id
         WHERE v.tax_id IS NULL
         ORDER BY t.amount_usd DESC;`
      );
      expect(wireRes.rows[0].id).toBe(804);

      // End-to-end hashed accusation verification
      const cards = [
        rowToEvidenceCard(CASE_02_DEAD_DROP.id, 'ev-shell', splitRes.rows[0]),
        rowToEvidenceCard(CASE_02_DEAD_DROP.id, 'ev-bid', bidRes.rows[0]),
        rowToEvidenceCard(CASE_02_DEAD_DROP.id, 'ev-wire', wireRes.rows[0]),
      ];

      const verified = await verifyAccusation(
        CASE_02_DEAD_DROP.accusation,
        {
          suspectId: 'emp-205',
          motiveId: 'motive-bid-kickbacks',
          methodId: 'method-split-invoices-shell',
          evidenceCardIds: ['ev-shell', 'ev-bid'],
        },
        cards
      );
      expect(verified.isSolved).toBe(true);
      expect(verified.matchedAnchorCount).toBe(2);
    } finally {
      db.close();
    }
  });

  it('Case 03 (Master): verifies CTE + LAG() + anti-join traps, unlocks stage-03-relay-dump, and solves with Master SQL', async () => {
    const db = await openCaseDb(CASE_03_GHOST_PROTOCOL, false);
    try {
      // Messiness assertions: 100+ transit_pings, mixed timezones, NULL verified_by traps
      const pingCount = queryObjects(db, 'SELECT COUNT(*) AS cnt FROM transit_pings;');
      expect(Number(pingCount.rows[0].cnt)).toBeGreaterThanOrEqual(100);

      const nullVerifiers = queryObjects(
        db,
        'SELECT COUNT(*) AS cnt FROM checkin_reports WHERE verified_by IS NULL;'
      );
      expect(Number(nullVerifiers.rows[0].cnt)).toBeGreaterThanOrEqual(3);

      // Reference Master query #1: Anti-join (LEFT JOIN ... IS NULL) for missing post-op check-in
      const missingCheckinRes = queryObjects(
        db,
        `SELECT ma.id, o.codename, o.real_name, ma.operation_code, ma.assigned_city
         FROM mission_assignments ma
         JOIN operatives o ON o.id = ma.operative_id
         LEFT JOIN checkin_reports cr ON cr.assignment_id = ma.id
         WHERE cr.id IS NULL;`
      );
      expect(missingCheckinRes.rows).toHaveLength(1);
      expect(missingCheckinRes.rows[0].id).toBe(407);
      expect(missingCheckinRes.rows[0].operation_code).toBe('OP-NIGHTGLASS');

      // Reference Master query #2: CTE + LAG() + datetime() for impossible travel window
      const impossibleTravelRes = queryObjects(
        db,
        `WITH ordered AS (
           SELECT
             tp.id,
             tp.operative_id,
             tp.city,
             tp.ping_time,
             tp.device_serial,
             datetime(tp.ping_time) AS utc_t,
             LAG(tp.city) OVER (
               PARTITION BY tp.operative_id
               ORDER BY datetime(tp.ping_time)
             ) AS prev_city,
             LAG(datetime(tp.ping_time)) OVER (
               PARTITION BY tp.operative_id
               ORDER BY datetime(tp.ping_time)
             ) AS prev_utc
           FROM transit_pings tp
         )
         SELECT
           o.id,
           op.codename,
           o.prev_city,
           o.city,
           o.ping_time,
           o.device_serial,
           ROUND((julianday(o.utc_t) - julianday(o.prev_utc)) * 1440, 1) AS gap_min
         FROM ordered o
         JOIN operatives op ON op.id = o.operative_id
         WHERE o.prev_city IS NOT NULL
           AND o.city != o.prev_city
           AND (julianday(o.utc_t) - julianday(o.prev_utc)) * 1440 < 60;`
      );
      // Only the true impossible jump appears; ORION's +03:00/+01:00 decoy disappears under datetime()
      expect(impossibleTravelRes.rows).toHaveLength(1);
      expect(impossibleTravelRes.rows[0].id).toBe(1042);
      expect(impossibleTravelRes.rows[0].gap_min).toBe(12);
      expect(impossibleTravelRes.rows[0].device_serial).toBe('DEV-CLN-991');

      // Mid-case stage unlock triggers cleanly on exposing cloned serial DEV-CLN-991
      const unlocked = await evaluateQueryStages(
        CASE_03_GHOST_PROTOCOL.stages,
        new Set(),
        CASE_03_GHOST_PROTOCOL.accusation.salt,
        impossibleTravelRes
      );
      expect(unlocked.map((s) => s.id)).toEqual(['stage-03-relay-dump']);

      // Reference Master query #3: External relay burst in comms_metadata
      const commsRes = queryObjects(
        db,
        `SELECT id, sender_serial, receiver_serial, sent_at, packet_bytes, relay_node
         FROM comms_metadata
         WHERE sender_serial = 'DEV-CLN-991'
         ORDER BY packet_bytes DESC;`
      );
      expect(commsRes.rows[0].id).toBe(711);

      // Apply stage SQL and verify decoy checksum filtering in relay_intercepts
      db.exec(unlocked[0].unlockSql);
      const decoyCheck = queryObjects(
        db,
        "SELECT id, checksum FROM relay_intercepts WHERE checksum LIKE '%DECOY%';"
      );
      expect(decoyCheck.rows).toHaveLength(1);

      const verifiedInterceptRes = queryObjects(
        db,
        `SELECT id, relay_node, sender_serial, intercepted_at, decoded_snippet, checksum
         FROM relay_intercepts
         WHERE sender_serial = 'DEV-CLN-991'
           AND checksum LIKE 'SHA-OK-%'
         ORDER BY intercepted_at ASC;`
      );
      expect(verifiedInterceptRes.rows[0].id).toBe(906);

      // End-to-end hashed accusation verification (requires 3 corroborating cards)
      const cards = [
        rowToEvidenceCard(CASE_03_GHOST_PROTOCOL.id, 'ev-1042', impossibleTravelRes.rows[0]),
        rowToEvidenceCard(CASE_03_GHOST_PROTOCOL.id, 'ev-407', missingCheckinRes.rows[0]),
        rowToEvidenceCard(CASE_03_GHOST_PROTOCOL.id, 'ev-711', commsRes.rows[0]),
        rowToEvidenceCard(CASE_03_GHOST_PROTOCOL.id, 'ev-906', verifiedInterceptRes.rows[0]),
      ];

      // 2 cards must NOT satisfy Master minEvidenceCards: 3
      const tooFew = await verifyAccusation(
        CASE_03_GHOST_PROTOCOL.accusation,
        {
          suspectId: 'op-304',
          motiveId: 'motive-courier-ledger-sale',
          methodId: 'method-cloned-token-relay',
          evidenceCardIds: ['ev-1042', 'ev-407'],
        },
        cards
      );
      expect(tooFew.isSolved).toBe(false);

      // 3 distinct corroborating cards solve Case 03 cleanly
      const solved = await verifyAccusation(
        CASE_03_GHOST_PROTOCOL.accusation,
        {
          suspectId: 'op-304',
          motiveId: 'motive-courier-ledger-sale',
          methodId: 'method-cloned-token-relay',
          evidenceCardIds: ['ev-1042', 'ev-407', 'ev-906'],
        },
        cards
      );
      expect(solved.isSolved).toBe(true);
      expect(solved.matchedAnchorCount).toBe(3);
    } finally {
      db.close();
    }
  });
});
