import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { introspectAllSchemas, mountCaseDatabases } from '../../engine/multiDbLoader';
import { evaluateQueryStages } from '../../engine/stageEvaluator';
import type { AttachedDatabaseSource, DatabaseSource } from '../../engine/types';
import {
  createInitialCampaignState,
  markCaseSolvedInCampaign,
} from '../../store/useCampaignStore';
import type { EvidenceCard } from '../../store/useEvidenceStore';
import type { CaseDefinition } from '../../types/case';
import type { CellValue } from '../../types/workspace';
import { createEmptyBuilderDraft } from '../../utils/builderDraft';
import {
  buildCommunityPayloadFromDraft,
  communityPayloadToCaseDefinition,
  decodeCaseFromUrlHash,
  encodeCaseToUrlHash,
  parseCommunityCaseJsonFile,
} from '../../utils/caseShareCodec';
import { verifyAccusation } from '../../utils/caseVerification';
import { getDailyCaseForDate } from '../../utils/dailyCase';
import { getQualifiedTableName } from '../../utils/schemaSearch';
import { computeCaseScore } from '../../utils/scoring';
import { buildShareableResultCard } from '../../utils/shareCard';
import { importCsvTable, importJsonTable } from '../../utils/tableImporter';
import { CASE_01_VANISHING } from '../case01';
import { CASE_02_DEAD_DROP } from '../case02';
import { CASE_03_GHOST_PROTOCOL } from '../case03';
import { CASE_04_GOING_DARK } from '../case04';
import { DAILY_MICRO_CASE_POOL } from '../daily/pool';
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

async function mountFullCase(
  caseDef: CaseDefinition,
  includeStages = true
): Promise<{ db: Database; loadMs: number }> {
  const baseRaw = await caseDef.loadBaseSql();
  const stageSqls = includeStages ? caseDef.stages.map((s) => s.unlockSql) : [];
  const attachedSources: AttachedDatabaseSource[] = [];

  for (const spec of caseDef.attachedCases ?? []) {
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

  const start = performance.now();
  const db = mountCaseDatabases(SQL, toDbSource(baseRaw), stageSqls, attachedSources);
  const loadMs = performance.now() - start;
  return { db, loadMs };
}

function stepQueryWithCap(
  db: Database,
  sql: string,
  maxRows = 500
): {
  columns: string[];
  rows: Record<string, CellValue>[];
  truncated: boolean;
  elapsedMs: number;
} {
  const start = performance.now();
  const stmt = db.prepare(sql);
  try {
    const columns = stmt.getColumnNames();
    const rows: Record<string, CellValue>[] = [];
    let truncated = false;
    while (stmt.step()) {
      if (rows.length >= maxRows) {
        truncated = true;
        break;
      }
      const values = stmt.get();
      const rowObj: Record<string, CellValue> = {};
      for (let i = 0; i < columns.length; i += 1) {
        const raw = values[i];
        rowObj[columns[i]] =
          raw === null || raw === undefined
            ? null
            : typeof raw === 'number' || typeof raw === 'string'
              ? raw
              : String(raw);
      }
      rows.push(rowObj);
    }
    return {
      columns,
      rows,
      truncated,
      elapsedMs: performance.now() - start,
    };
  } finally {
    stmt.free();
  }
}

function makeCard(
  caseId: string,
  id: string,
  row: Record<string, CellValue>,
  sourceQuery = 'SELECT 1;'
): EvidenceCard {
  return {
    id,
    caseId,
    type: 'row',
    title: id,
    sourceQuery,
    columns: Object.keys(row),
    row,
    position: { x: 0, y: 0 },
    pinnedAt: 1700000000000,
  };
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

const CAMPAIGN_SOLUTIONS: Record<
  string,
  {
    suspectId: string;
    motiveId: string;
    methodId: string;
    stageTriggerSql: string;
    expectedStageId: string;
    evidenceQueries: string[];
  }
> = {
  [CASE_01_VANISHING.id]: {
    suspectId: 'pers-102',
    motiveId: 'motive-vault-exfil',
    methodId: 'method-override-burner',
    stageTriggerSql:
      "SELECT id, caller_id, receiver_handle, started_at FROM call_logs WHERE receiver_handle = 'BRN-7741' AND caller_id IS NOT NULL ORDER BY started_at ASC;",
    expectedStageId: 'stage-01-comms',
    evidenceQueries: [
      "SELECT id, badge_id, zone, entry_time, exit_time, terminal_note FROM access_events WHERE id = 402;",
      "SELECT id, caller_id, receiver_handle, started_at FROM call_logs WHERE id = 901;",
    ],
  },
  [CASE_02_DEAD_DROP.id]: {
    suspectId: 'emp-205',
    motiveId: 'motive-bid-kickbacks',
    methodId: 'method-split-invoices-shell',
    stageTriggerSql:
      "SELECT v.id, v.vendor_name, COUNT(*) AS cnt, SUM(i.amount_usd) AS total FROM invoices i JOIN vendors v ON v.id = i.vendor_id GROUP BY v.id HAVING MAX(i.amount_usd) < 5000 AND COUNT(*) >= 5;",
    expectedStageId: 'stage-02-wire-ledger',
    evidenceQueries: [
      "SELECT id, vendor_name, tax_id FROM vendors WHERE vendor_name = 'Northstarr Frieght';",
      "SELECT id, employee_id, bid_code, accessed_at FROM bid_access_logs WHERE id = 614;",
    ],
  },
  [CASE_03_GHOST_PROTOCOL.id]: {
    suspectId: 'op-304',
    motiveId: 'motive-courier-ledger-sale',
    methodId: 'method-cloned-token-relay',
    stageTriggerSql:
      "SELECT id, operative_id, city, ping_time, device_serial FROM transit_pings WHERE id = 1042;",
    expectedStageId: 'stage-03-relay-dump',
    evidenceQueries: [
      "SELECT id, operative_id, city, ping_time, device_serial FROM transit_pings WHERE id = 1042;",
      "SELECT id, operative_id, operation_code, assigned_city FROM mission_assignments WHERE id = 407;",
      "SELECT id, relay_node, sender_serial, decoded_snippet, checksum FROM relay_intercepts WHERE id = 906;",
    ],
  },
  [CASE_04_GOING_DARK.id]: {
    suspectId: 'suspect-halden',
    motiveId: 'motive-archive-blackout',
    methodId: 'method-cross-case-syndicate',
    stageTriggerSql:
      "SELECT id, line_number, billed_account_code FROM burner_registry WHERE billed_account_code = 'KMH-ZRH-009';",
    expectedStageId: 'stage-04-blackbox',
    evidenceQueries: [
      'SELECT id, caller_id, receiver_handle, started_at FROM case01.call_logs WHERE id = 914;',
      'SELECT id, beneficiary_alias, amount_usd, memo FROM case02.offshore_transfers WHERE id = 811;',
      "SELECT id, directive_code, author_clearance, target_operation, auth_signature FROM blackbox_directives WHERE directive_code = 'BLK-GOING-DARK-01';",
    ],
  },
};

const DAILY_SOLUTIONS_BY_TEMPLATE: Record<
  string,
  { suspectId: string; motiveId: string; methodId: string }
> = {
  'midnight-ledger': {
    suspectId: 'suspect-r-kline',
    motiveId: 'motive-margin-call',
    methodId: 'method-manual-override',
  },
  'silent-handoff': {
    suspectId: 'suspect-d-okafor',
    motiveId: 'motive-black-market',
    methodId: 'method-unlogged-exit',
  },
  'split-wire': {
    suspectId: 'suspect-m-solis',
    motiveId: 'motive-kickback-split',
    methodId: 'method-threshold-smurfing',
  },
  'clock-drift': {
    suspectId: 'suspect-t-brennan',
    motiveId: 'motive-data-tap',
    methodId: 'method-local-clock-mask',
  },
  'double-alias': {
    suspectId: 'suspect-n-cho',
    motiveId: 'motive-competitor-bribe',
    methodId: 'method-alias-exfil',
  },
  'phantom-badge': {
    suspectId: 'suspect-g-kovacs',
    motiveId: 'motive-cargo-spoilage',
    methodId: 'method-cloned-badge',
  },
  'burner-echo': {
    suspectId: 'suspect-s-delgado',
    motiveId: 'motive-contraband-protection',
    methodId: 'method-burner-tipoff',
  },
};

describe('Task 13 End-to-End Playtest, Hint, Spoiler & Worker Stress Audit', () => {
  describe('1. All-Cases Solvability, FK Integrity, Read-Only Enforcement & Stage Unlocks', () => {
    it.each(CASE_REGISTRY)(
      'verifies Campaign $code // $title end-to-end in sql.js',
      async (caseDef) => {
        const spec = CAMPAIGN_SOLUTIONS[caseDef.id];
        expect(spec).toBeDefined();

        // Mount base DB (without unlocked stage yet) with PRAGMA query_only = ON
        const { db, loadMs } = await mountFullCase(caseDef, false);
        try {
          expect(loadMs).toBeLessThan(1500);

          // Read-only enforcement blocks writes on main
          const mainTables = introspectAllSchemas(db).filter(
            (t) => t.schemaName === 'main'
          );
          expect(mainTables.length).toBeGreaterThan(0);
          expect(() =>
            db.run(`DELETE FROM "${mainTables[0].name}";`)
          ).toThrow();

          // Read-only enforcement also blocks writes on any attached schemas (Case 04)
          for (const attached of caseDef.attachedCases ?? []) {
            const attachedTable = introspectAllSchemas(db).find(
              (t) => t.schemaName === attached.schemaName
            );
            expect(attachedTable).toBeDefined();
            expect(() =>
              db.run(`DELETE FROM "${attached.schemaName}"."${attachedTable!.name}";`)
            ).toThrow();
          }

          // Trigger mid-case stage unlock via reference query
          const triggerRes = stepQueryWithCap(db, spec.stageTriggerSql);
          expect(triggerRes.rows.length).toBeGreaterThan(0);

          const unlockedStages = await evaluateQueryStages(
            caseDef.stages,
            new Set(),
            caseDef.accusation.salt,
            triggerRes
          );
          expect(unlockedStages.map((s) => s.id)).toContain(spec.expectedStageId);

          // Apply stage SQL inside temporary query_only=OFF transaction just like sqlite.worker.ts
          db.run('PRAGMA query_only = OFF;');
          try {
            for (const st of unlockedStages) {
              db.exec(st.unlockSql);
            }
          } finally {
            db.run('PRAGMA query_only = ON;');
          }

          // PRAGMA foreign_key_check must return 0 errors across main & attached schemas
          const fkMain = stepQueryWithCap(db, 'PRAGMA foreign_key_check;');
          expect(fkMain.rows).toEqual([]);
          for (const attached of caseDef.attachedCases ?? []) {
            const fkAttached = stepQueryWithCap(
              db,
              `PRAGMA "${attached.schemaName}".foreign_key_check;`
            );
            expect(fkAttached.rows).toEqual([]);
          }

          // Collect smoking-gun evidence cards & verify SHA-256 accusation
          const cards: EvidenceCard[] = [];
          spec.evidenceQueries.forEach((q, idx) => {
            const res = stepQueryWithCap(db, q);
            expect(res.rows.length).toBeGreaterThan(0);
            cards.push(makeCard(caseDef.id, `card-${idx}`, res.rows[0], q));
          });

          const verification = await verifyAccusation(
            caseDef.accusation,
            {
              suspectId: spec.suspectId,
              motiveId: spec.motiveId,
              methodId: spec.methodId,
              evidenceCardIds: cards.map((c) => c.id),
            },
            cards
          );
          expect(verification.isSolved).toBe(true);
          expect(verification.triadMatched).toBe(true);
          expect(verification.evidenceMatched).toBe(true);
        } finally {
          db.close();
        }
      }
    );

    it.each(DAILY_MICRO_CASE_POOL)(
      'verifies Daily Micro-Case "$templateId" FK integrity, read-only lock, and solvability',
      async (template) => {
        const spec = DAILY_SOLUTIONS_BY_TEMPLATE[template.templateId];
        expect(spec).toBeDefined();

        const db = mountCaseDatabases(SQL, { kind: 'sql', sql: template.sql });
        try {
          // Foreign keys clean
          const fkCheck = stepQueryWithCap(db, 'PRAGMA foreign_key_check;');
          expect(fkCheck.rows).toEqual([]);

          // Read-only enforced
          const schema = introspectAllSchemas(db);
          expect(schema.length).toBeGreaterThanOrEqual(2);
          expect(() => db.run(`DELETE FROM "${schema[0].name}";`)).toThrow();

          // Final Tier 3 hint query surfaces smoking-gun evidence row
          const finalHintSql = template.hints[template.hints.length - 1].tiers[2].sqlExample!;
          const res = stepQueryWithCap(db, finalHintSql);
          expect(res.rows.length).toBeGreaterThan(0);

          const cards = res.rows.map((r, i) =>
            makeCard(`daily-${template.templateId}`, `ev-${i}`, r, finalHintSql)
          );
          const cfg = {
            ...template.accusation,
            caseId: `daily-${template.templateId}`,
            caseCode: 'DAILY #AUDIT',
            caseTitle: template.title,
          };

          let solved = false;
          for (const card of cards) {
            const check = await verifyAccusation(
              cfg,
              {
                suspectId: spec.suspectId,
                motiveId: spec.motiveId,
                methodId: spec.methodId,
                evidenceCardIds: [card.id],
              },
              cards
            );
            if (check.isSolved) {
              solved = true;
              break;
            }
          }
          expect(solved).toBe(true);
        } finally {
          db.close();
        }
      }
    );

    it('verifies Community Case Builder CSV/JSON -> SHA-256 -> URL hash -> .goingdark.json round-trip', async () => {
      const csv = 'id,agent_name,unit\n1,Kira Sato,Desk\n2,Omar Lin,Field\n';
      const json = JSON.stringify([
        { id: 50, agent_id: 1, key_code: 'STD-01' },
        { id: 51, agent_id: 2, key_code: 'BLK-909' },
      ]);
      const t1 = importCsvTable(csv, 'agents.csv');
      const t2 = importJsonTable(json, 'key_logs.json');
      expect(t1.ok && t2.ok).toBe(true);
      if (!t1.ok || !t2.ok) return;

      const fkCol = t2.table.columns.find((c) => c.name === 'agent_id');
      if (fkCol) {
        fkCol.foreignKey = { targetTable: 'agents', targetColumn: 'id' };
      }

      const draft = {
        ...createEmptyBuilderDraft(),
        salt: 'gd-playtest-audit-salt',
        title: 'Audit Keyring Breach',
        author: '@qa_detective',
        tier: 'rookie' as const,
        summary: 'Find who pulled master key BLK-909.',
        openingDispatch: {
          sender: 'Desk',
          senderRole: 'Audit',
          subject: 'Master Key Pulled',
          timestamp: 'Day 1 · 09:00',
          body: 'Join agents with key_logs to see who checked out master key BLK-909 overnight.',
        },
        tables: [t1.table, t2.table],
        suspects: [
          { id: 's-1', label: 'Kira Sato' },
          { id: 's-2', label: 'Omar Lin' },
        ],
        motives: [
          { id: 'm-1', label: 'Data theft' },
          { id: 'm-2', label: 'Cover-up' },
        ],
        methods: [
          { id: 'meth-1', label: 'Master key BLK-909' },
          { id: 'meth-2', label: 'Tailgating' },
        ],
        correctSuspectId: 's-2',
        correctMotiveId: 'm-1',
        correctMethodId: 'meth-1',
        evidenceAnchors: ['BLK-909'],
        minEvidenceCards: 1,
        requiredEvidenceMatches: 1,
        debriefHeadline: 'Omar Lin Pulled BLK-909',
        debriefSummary: 'Key log #51 tied BLK-909 directly to Omar Lin.',
        debriefKeyFindings: ['BLK-909 recorded under agent_id 2.'],
      };

      const payload = await buildCommunityPayloadFromDraft(draft);
      const serialized = JSON.stringify(payload);
      expect(serialized).not.toContain('correctSuspectId');
      expect(serialized).not.toContain('evidenceAnchors');

      // URL hash round-trip
      const encoded = await encodeCaseToUrlHash(payload, 'https://goingdark.local/');
      expect(encoded.isUrlSafe).toBe(true);
      const decodedUrl = await decodeCaseFromUrlHash(encoded.hash);
      expect(decodedUrl.ok).toBe(true);
      if (!decodedUrl.ok) return;

      // .goingdark.json export/import round-trip
      const decodedFile = parseCommunityCaseJsonFile(JSON.stringify(decodedUrl.payload, null, 2));
      expect(decodedFile.ok).toBe(true);
      if (!decodedFile.ok) return;

      const caseDef = communityPayloadToCaseDefinition(decodedFile.payload);
      const { db } = await mountFullCase(caseDef, false);
      try {
        expect(stepQueryWithCap(db, 'PRAGMA foreign_key_check;').rows).toEqual([]);
        const res = stepQueryWithCap(
          db,
          "SELECT a.agent_name, k.key_code FROM key_logs k JOIN agents a ON a.id = k.agent_id WHERE k.key_code = 'BLK-909';"
        );
        expect(res.rows).toHaveLength(1);
        const card = makeCard(caseDef.id, 'comm-card', res.rows[0]);
        const check = await verifyAccusation(
          caseDef.accusation,
          {
            suspectId: 's-2',
            motiveId: 'm-1',
            methodId: 'meth-1',
            evidenceCardIds: [card.id],
          },
          [card]
        );
        expect(check.isSolved).toBe(true);

        // Campaign state unaffected
        const camp = markCaseSolvedInCampaign(createInitialCampaignState(), caseDef.id);
        expect(camp.state.solvedCaseIds).toEqual([]);
      } finally {
        db.close();
      }
    });
  });

  describe('2. Hint Accuracy, Dispatch Clarity & Zero-Spoiler Bundle Audit', () => {
    it.each(CASE_REGISTRY)(
      'audits dispatches, 3-tier hints, highlightTables, and zero-spoiler invariants for $code',
      async (caseDef) => {
        // Opening dispatch clarity window
        const openingWords = countWords(caseDef.initialDispatches[0].body);
        expect(openingWords).toBeGreaterThanOrEqual(65);
        expect(openingWords).toBeLessThanOrEqual(150);

        // Zero-spoiler check on serialized accusation & stage config
        const serializedAcc = JSON.stringify(caseDef.accusation);
        expect(serializedAcc).not.toContain('correctSuspectId');
        expect(serializedAcc).not.toContain('correctMotiveId');
        expect(serializedAcc).not.toContain('correctMethodId');
        expect(serializedAcc).not.toContain('evidenceAnchors');

        const { db } = await mountFullCase(caseDef, true);
        try {
          const allSchemas = introspectAllSchemas(db);
          const validQualifiedTables = new Set(
            allSchemas.map((t) => getQualifiedTableName(t))
          );
          // Collect all multi-word snake_case table & column identifiers to verify Tier 1 doesn't leak schema names
          const snakeIdentifiers = new Set<string>();
          for (const tbl of allSchemas) {
            if (tbl.name.includes('_')) snakeIdentifiers.add(tbl.name);
            for (const col of tbl.columns) {
              if (col.name.includes('_')) snakeIdentifiers.add(col.name);
            }
          }

          const validStageIds = new Set(caseDef.stages.map((s) => s.id));
          const solutionSpec = CAMPAIGN_SOLUTIONS[caseDef.id];
          const culpritLabel = caseDef.accusation.suspects.find(
            (s) => s.id === solutionSpec.suspectId
          )?.label;

          for (const topic of caseDef.hints) {
            expect(topic.tiers).toHaveLength(3);
            if (topic.requiresStageId) {
              expect(validStageIds.has(topic.requiresStageId)).toBe(true);
            }

            const [t1, t2, t3] = topic.tiers;
            expect(t1.tier).toBe(1);
            expect(t1.text.trim().length).toBeGreaterThan(15);
            // Tier 1 nudge must not leak exact snake_case table or column names
            for (const ident of snakeIdentifiers) {
              const regex = new RegExp(`\\b${ident}\\b`, 'i');
              expect(
                regex.test(t1.text),
                `${caseDef.code} hint "${topic.id}" Tier 1 leaked identifier "${ident}"`
              ).toBe(false);
            }

            // Tier 2 highlightTables must match real loaded tables (schema-qualified for attached DBs)
            expect(t2.tier).toBe(2);
            expect(t2.text.trim().length).toBeGreaterThan(15);
            expect(t2.highlightTables && t2.highlightTables.length).toBeGreaterThan(0);
            for (const hTbl of t2.highlightTables ?? []) {
              expect(
                validQualifiedTables.has(hTbl),
                `${caseDef.code} hint "${topic.id}" highlightTable "${hTbl}" not in schema`
              ).toBe(true);
            }

            // Tier 3 SQL must execute validly and never hardcode culprit name or solution ID
            expect(t3.tier).toBe(3);
            expect(t3.sqlExample?.trim()).toBeTruthy();
            if (culpritLabel) {
              expect(t3.sqlExample!.toLowerCase()).not.toContain(
                culpritLabel.toLowerCase()
              );
            }
            expect(t3.sqlExample!).not.toContain(solutionSpec.suspectId);

            const res = stepQueryWithCap(db, t3.sqlExample!);
            expect(res.columns.length).toBeGreaterThan(0);
          }
        } finally {
          db.close();
        }
      }
    );

    it.each(DAILY_MICRO_CASE_POOL)(
      'audits dispatches, 3-tier hints, highlightTables, and zero-spoiler invariants for Daily "$templateId"',
      (template) => {
        const openingWords = countWords(template.initialDispatches[0].body);
        expect(openingWords).toBeGreaterThanOrEqual(45);
        expect(openingWords).toBeLessThanOrEqual(105);

        const serialized = JSON.stringify(template.accusation);
        expect(serialized).not.toContain('correctSuspectId');
        expect(serialized).not.toContain('correctMotiveId');
        expect(serialized).not.toContain('correctMethodId');

        const db = mountCaseDatabases(SQL, { kind: 'sql', sql: template.sql });
        try {
          const allSchemas = introspectAllSchemas(db);
          const validTables = new Set(allSchemas.map((t) => t.name));
          const snakeIdentifiers = new Set<string>();
          for (const tbl of allSchemas) {
            if (tbl.name.includes('_')) snakeIdentifiers.add(tbl.name);
            for (const col of tbl.columns) {
              if (col.name.includes('_')) snakeIdentifiers.add(col.name);
            }
          }

          const spec = DAILY_SOLUTIONS_BY_TEMPLATE[template.templateId];
          const culpritLabel = template.accusation.suspects.find(
            (s) => s.id === spec.suspectId
          )?.label;

          for (const topic of template.hints) {
            expect(topic.tiers).toHaveLength(3);
            const [t1, t2, t3] = topic.tiers;

            for (const ident of snakeIdentifiers) {
              const regex = new RegExp(`\\b${ident}\\b`, 'i');
              expect(
                regex.test(t1.text),
                `Daily "${template.templateId}" hint "${topic.id}" Tier 1 leaked "${ident}"`
              ).toBe(false);
            }

            for (const hTbl of t2.highlightTables ?? []) {
              expect(validTables.has(hTbl)).toBe(true);
            }

            expect(t3.sqlExample?.trim()).toBeTruthy();
            if (culpritLabel) {
              expect(t3.sqlExample!.toLowerCase()).not.toContain(
                culpritLabel.toLowerCase()
              );
            }
            const res = stepQueryWithCap(db, t3.sqlExample!);
            expect(res.rows.length).toBeGreaterThan(0);
          }
        } finally {
          db.close();
        }
      }
    );
  });

  describe('3. Scoring & Spoiler-Free Share Card Audit', () => {
    it('generates valid scores and 100% spoiler-free share cards across all campaign and daily cases', () => {
      const sampleDaily = getDailyCaseForDate('2026-12-15');
      const allCases: CaseDefinition[] = [...CASE_REGISTRY, sampleDaily];

      for (const caseDef of allCases) {
        const breakdown = computeCaseScore({
          caseTier: caseDef.tier,
          isDaily: caseDef.isDaily,
          estimatedMinutes: caseDef.estimatedMinutes,
          parQueries: caseDef.parQueries,
          queriesRun: 6,
          elapsedMs: 185_000,
          attempts: 1,
          hintSummary: {
            totalRevealed: 0,
            tier1Count: 0,
            tier2Count: 0,
            tier3Count: 0,
            penaltyPoints: 0,
            cleanSolve: true,
          },
          executedQueries: ['SELECT id, full_name FROM personnel LIMIT 10;'],
          evidenceQueries: ['SELECT id, full_name FROM personnel WHERE id = 102;'],
        });

        expect(breakdown.totalScore).toBeGreaterThan(0);
        expect(['S', 'A', 'B', 'C', 'D']).toContain(breakdown.grade);

        const card = buildShareableResultCard({
          caseCode: caseDef.code,
          isDaily: caseDef.isDaily,
          dateKey: caseDef.dailyDateKey,
          rankTitle: 'Senior Detective',
          scoreBreakdown: breakdown,
          elapsedMs: 185_000,
          queriesRun: 6,
          hintsUsed: 0,
          streakDays: caseDef.isDaily ? 4 : undefined,
        });

        const lowerCard = card.toLowerCase();
        for (const suspect of caseDef.accusation.suspects) {
          expect(lowerCard).not.toContain(suspect.label.toLowerCase());
          expect(lowerCard).not.toContain(suspect.id.toLowerCase());
        }
        for (const motive of caseDef.accusation.motives) {
          expect(lowerCard).not.toContain(motive.label.toLowerCase());
        }
        for (const method of caseDef.accusation.methods) {
          expect(lowerCard).not.toContain(method.label.toLowerCase());
        }
      }
    });
  });

  describe('4. SQLite Stress, 500-Row Stepping Cap & Performance Benchmarks', () => {
    it('executes 60+ rapid queries, repeated case switches, and enforces the 500-row stepping cap within latency budgets', async () => {
      // Switch across all 4 campaign cases twice (8 full mounts including multi-DB Case 04)
      const loadTimesMs: Record<string, number> = {};
      for (let cycle = 0; cycle < 2; cycle += 1) {
        for (const caseDef of CASE_REGISTRY) {
          const { db, loadMs } = await mountFullCase(caseDef, true);
          try {
            loadTimesMs[caseDef.id] = loadMs;
            expect(loadMs).toBeLessThan(1000);
            const res = stepQueryWithCap(db, caseDef.defaultQuery, 500);
            expect(res.rows.length).toBeGreaterThan(0);
          } finally {
            db.close();
          }
        }
      }

      // Mount Case 04 (heaviest 4-DB archive) and run 60 sequential queries + 500-row cap test
      const { db } = await mountFullCase(CASE_04_GOING_DARK, true);
      try {
        const queries = [
          'SELECT id, full_name, clearance_code FROM bureau_dossiers ORDER BY id ASC;',
          'SELECT id, full_name FROM case01.personnel LIMIT 20;',
          'SELECT v.vendor_name, COUNT(*) AS cnt FROM case02.invoices i JOIN case02.vendors v ON v.id = i.vendor_id GROUP BY v.id;',
          'SELECT codename, real_name FROM case03.operatives ORDER BY id ASC;',
          'SELECT directive_code, auth_signature FROM blackbox_directives;',
          'SELECT account_code, entity_name FROM syndicate_accounts;',
        ];

        let totalQueryMs = 0;
        const totalRuns = 60;
        for (let i = 0; i < totalRuns; i += 1) {
          const sql = queries[i % queries.length];
          const res = stepQueryWithCap(db, sql, 500);
          expect(res.rows.length).toBeGreaterThan(0);
          totalQueryMs += res.elapsedMs;
        }
        const avgQueryMs = totalQueryMs / totalRuns;
        expect(avgQueryMs).toBeLessThan(50);

        // Verify 500-row stepping cap cleanly stops a 750-row recursive CTE without hanging
        const capRes = stepQueryWithCap(
          db,
          'WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 750) SELECT n FROM seq;',
          500
        );
        expect(capRes.rows).toHaveLength(500);
        expect(capRes.truncated).toBe(true);
        expect(capRes.rows[0].n).toBe(1);
        expect(capRes.rows[499].n).toBe(500);
      } finally {
        db.close();
      }
    });
  });
});
