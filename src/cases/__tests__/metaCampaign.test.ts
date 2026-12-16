import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  introspectAllSchemas,
  mountCaseDatabases,
  scopeSqlToSchema,
} from '../../engine/multiDbLoader';
import { validateReadOnlyQuery } from '../../engine/queryGuard';
import { evaluateQueryStages } from '../../engine/stageEvaluator';
import type { AttachedDatabaseSource, DatabaseSource } from '../../engine/types';
import {
  createInitialCampaignState,
  markCaseSolvedInCampaign,
  parsePersistedCampaignState,
} from '../../store/useCampaignStore';
import type { EvidenceCard } from '../../store/useEvidenceStore';
import type { CellValue } from '../../types/workspace';
import { verifyAccusation } from '../../utils/caseVerification';
import {
  buildTablePreviewSql,
  formatSchemaNamespaceLabel,
  getQualifiedTableName,
  hasAttachedSchemas,
} from '../../utils/schemaSearch';
import { CASE_01_VANISHING } from '../case01';
import { CASE_02_DEAD_DROP } from '../case02';
import { CASE_03_GHOST_PROTOCOL } from '../case03';
import { CASE_04_GOING_DARK } from '../case04';
import { getCaseById } from '../registry';

let SQL: SqlJsStatic;

beforeAll(async () => {
  SQL = await initSqlJs();
});

function toDbSource(raw: string | Uint8Array): DatabaseSource {
  return typeof raw === 'string'
    ? { kind: 'sql', sql: raw }
    : { kind: 'binary', data: raw };
}

async function mountCase04Db(applyMainStages = false): Promise<Database> {
  const baseRaw = await CASE_04_GOING_DARK.loadBaseSql();
  const stageSqls = applyMainStages
    ? CASE_04_GOING_DARK.stages.map((s) => s.unlockSql)
    : [];

  const attachedSources: AttachedDatabaseSource[] = [];
  for (const spec of CASE_04_GOING_DARK.attachedCases ?? []) {
    const target = getCaseById(spec.caseId);
    if (!target) continue;
    const targetBase = await target.loadBaseSql();
    const targetStages = spec.includeAllStages
      ? target.stages.map((s) => s.unlockSql)
      : [];
    attachedSources.push({
      schemaName: spec.schemaName,
      baseSource: toDbSource(targetBase),
      stageSqls: targetStages,
    });
  }

  return mountCaseDatabases(SQL, toDbSource(baseRaw), stageSqls, attachedSources);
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

describe('Connected Meta-Campaign Finale (Case 04 // GOING DARK)', () => {
  describe('Multi-DB SQL scoping & Read-Only Query Guard', () => {
    it('scopes CREATE TABLE and INSERT INTO into attached namespaces without corrupting string literals', () => {
      const raw = `
        PRAGMA foreign_keys = ON;
        CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);
        INSERT INTO notes (id, body) VALUES (1, 'Do not touch CREATE TABLE or INSERT INTO inside text; ok');
      `;
      const scoped = scopeSqlToSchema(raw, 'case01');
      expect(scoped).not.toMatch(/PRAGMA/i);
      expect(scoped).toContain('CREATE TABLE "case01".notes');
      expect(scoped).toContain('INSERT INTO "case01".notes');
      expect(scoped).toContain(
        "'Do not touch CREATE TABLE or INSERT INTO inside text; ok'"
      );
    });

    it('rejects reserved or unsafe schema names', () => {
      expect(() => scopeSqlToSchema('CREATE TABLE t (id INT);', 'main')).toThrow();
      expect(() => scopeSqlToSchema('CREATE TABLE t (id INT);', 'temp')).toThrow();
      expect(() =>
        scopeSqlToSchema('CREATE TABLE t (id INT);', 'case01; DROP TABLE x')
      ).toThrow();
    });

    it('blocks user ATTACH/DETACH and REPLACE INTO while permitting cross-schema SELECT and REPLACE() string normalization', () => {
      expect(
        validateReadOnlyQuery("ATTACH DATABASE ':memory:' AS evil;").allowed
      ).toBe(false);
      expect(validateReadOnlyQuery('DETACH DATABASE case01;').allowed).toBe(false);
      expect(
        validateReadOnlyQuery("REPLACE INTO bureau_dossiers VALUES (999,'x','y','z','a','b');").allowed
      ).toBe(false);
      expect(
        validateReadOnlyQuery(
          "WITH x AS (SELECT 1) REPLACE INTO bureau_dossiers VALUES (999,'x','y','z','a','b');"
        ).allowed
      ).toBe(false);

      expect(
        validateReadOnlyQuery(
          "SELECT REPLACE(REPLACE(receiver_handle, '-', ''), '+', '') FROM case01.call_logs;"
        ).allowed
      ).toBe(true);
      expect(
        validateReadOnlyQuery(
          'SELECT p.full_name FROM case01.personnel p UNION ALL SELECT e.name FROM case02.employees e;'
        ).allowed
      ).toBe(true);
    });
  });

  describe('Multi-Database Mounting, Read-Only Enforcement & Schema Introspection', () => {
    it('mounts main + case01 + case02 + case03 with PRAGMA query_only = ON and grouped schema introspection', async () => {
      const db = await mountCase04Db(false);
      try {
        // All 4 databases must be attached
        const dbList = queryObjects(db, 'PRAGMA database_list;');
        const names = dbList.rows.map((r) => String(r.name));
        expect(names).toEqual(['main', 'case01', 'case02', 'case03']);

        // PRAGMA query_only = ON must block mutations in main AND attached schemas
        expect(() =>
          db.run("INSERT INTO bureau_dossiers VALUES (999,'x','OVR-X','r','d','s');")
        ).toThrow();
        expect(() =>
          db.run("DELETE FROM case01.personnel WHERE id = 124;")
        ).toThrow();
        expect(() =>
          db.run("UPDATE case02.vendors SET risk_flag = 'HACKED' WHERE id = 317;")
        ).toThrow();
        expect(() =>
          db.run("DELETE FROM case03.operatives WHERE id = 315;")
        ).toThrow();

        // Introspect all schemas
        const tables = introspectAllSchemas(db);
        expect(hasAttachedSchemas(tables)).toBe(true);

        const schemasFound = Array.from(new Set(tables.map((t) => t.schemaName)));
        expect(schemasFound).toEqual(['main', 'case01', 'case02', 'case03']);

        // Verify main base tables + attached stage tables are all present
        const qualifiedNames = tables.map((t) => getQualifiedTableName(t));
        expect(qualifiedNames).toContain('bureau_dossiers');
        expect(qualifiedNames).toContain('syndicate_accounts');
        expect(qualifiedNames).toContain('burner_registry');
        expect(qualifiedNames).not.toContain('blackbox_directives');

        expect(qualifiedNames).toContain('case01.personnel');
        expect(qualifiedNames).toContain('case01.encrypted_chat_logs');
        expect(qualifiedNames).toContain('case02.vendors');
        expect(qualifiedNames).toContain('case02.offshore_transfers');
        expect(qualifiedNames).toContain('case03.operatives');
        expect(qualifiedNames).toContain('case03.relay_intercepts');

        // Verify schema formatting and preview SQL helpers
        expect(formatSchemaNamespaceLabel('main')).toBe('MAIN ARCHIVE');
        expect(formatSchemaNamespaceLabel('case01')).toBe('CASE 01');
        expect(buildTablePreviewSql('call_logs', 20, 'case01')).toBe(
          'SELECT * FROM case01.call_logs LIMIT 20;'
        );
        expect(buildTablePreviewSql('bureau_dossiers', 20, 'main')).toBe(
          'SELECT * FROM bureau_dossiers LIMIT 20;'
        );
      } finally {
        db.close();
      }
    });
  });

  describe('Case 04 End-to-End Cross-Database Solvability', () => {
    it('correlates all 3 recurring threads across 4 DBs, unlocks stage-04-blackbox, and verifies the finale accusation', async () => {
      const db = await mountCase04Db(false);
      try {
        // 1. Recurring Shadow Character across Cases 01–03
        const rosterRes = queryObjects(
          db,
          `WITH rosters AS (
             SELECT full_name AS person_name, 'case01' AS src FROM case01.personnel
             UNION ALL
             SELECT name AS person_name, 'case02' AS src FROM case02.employees
             UNION ALL
             SELECT real_name AS person_name, 'case03' AS src FROM case03.operatives
           )
           SELECT person_name, COUNT(DISTINCT src) AS cases_seen
           FROM rosters
           GROUP BY person_name
           HAVING COUNT(DISTINCT src) = 3;`
        );
        expect(rosterRes.rows).toHaveLength(1);
        expect(rosterRes.rows[0].person_name).toBe('Victor Halden');

        // 2. Recurring Burner Line normalized across main + case01 + case02 + case03
        const burnerCrossRes = queryObjects(
          db,
          `WITH reg AS (
             SELECT
               id,
               line_number,
               billed_account_code,
               SUBSTR(
                 REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(line_number, '+', ''), '-', ''), '.', ''), '(', ''), ')', ''), ' ', ''),
                 -10
               ) AS digits10
             FROM burner_registry
           )
           SELECT
             r.id AS reg_id,
             r.line_number,
             r.billed_account_code,
             c1.id AS c1_call_id,
             c1.receiver_handle,
             ot.id AS c2_wire_id,
             ot.beneficiary_alias,
             c3.id AS c3_comm_id,
             c3.sender_serial,
             c3.receiver_serial
           FROM reg r
           JOIN case01.call_logs c1
             ON SUBSTR(REPLACE(REPLACE(c1.receiver_handle, '+', ''), '-', ''), -10) = r.digits10
           JOIN case02.offshore_transfers ot
             ON REPLACE(ot.memo, '.', '') LIKE '%' || r.digits10 || '%'
           JOIN case03.comms_metadata c3
             ON SUBSTR(c3.receiver_serial, -10) = r.digits10;`
        );
        expect(burnerCrossRes.rows).toHaveLength(1);
        expect(burnerCrossRes.rows[0].billed_account_code).toBe('KMH-ZRH-009');
        expect(burnerCrossRes.rows[0].receiver_handle).toBe('+1-555-019-4821');
        expect(burnerCrossRes.rows[0].beneficiary_alias).toBe('VH-09-ZURICH');
        expect(burnerCrossRes.rows[0].sender_serial).toBe('DEV-ARC-009');

        // 3. Default query must NOT prematurely trigger stage-04-blackbox
        const defaultRes = queryObjects(db, CASE_04_GOING_DARK.defaultQuery);
        const premature = await evaluateQueryStages(
          CASE_04_GOING_DARK.stages,
          new Set(),
          CASE_04_GOING_DARK.accusation.salt,
          defaultRes
        );
        expect(premature).toEqual([]);

        // 4. Cross-database query isolating KMH-ZRH-009 triggers stage-04-blackbox
        const unlocked = await evaluateQueryStages(
          CASE_04_GOING_DARK.stages,
          new Set(),
          CASE_04_GOING_DARK.accusation.salt,
          burnerCrossRes
        );
        expect(unlocked.map((s) => s.id)).toEqual(['stage-04-blackbox']);

        // 5. Apply stage-04-blackbox (temporarily lift query_only just like worker)
        db.run('PRAGMA query_only = OFF;');
        db.exec(unlocked[0].unlockSql);
        db.run('PRAGMA query_only = ON;');

        // Verify forged decoy directive exists and authentic directive exposes mastermind
        const decoyDirective = queryObjects(
          db,
          "SELECT directive_code, auth_signature FROM blackbox_directives WHERE auth_signature LIKE '%REVOKED%';"
        );
        expect(decoyDirective.rows).toHaveLength(1);
        expect(decoyDirective.rows[0].directive_code).toBe('BLK-DECOY-04');

        const authDirective = queryObjects(
          db,
          `SELECT d.id, d.directive_code, d.author_clearance, b.full_name, d.target_operation, d.auth_signature
           FROM blackbox_directives d
           JOIN bureau_dossiers b ON b.clearance_code = d.author_clearance
           WHERE d.target_operation = 'ALL-ARCHIVES-PURGE'
             AND d.auth_signature LIKE 'SIG-VERIFIED-%';`
        );
        expect(authDirective.rows).toHaveLength(1);
        expect(authDirective.rows[0].directive_code).toBe('BLK-GOING-DARK-01');
        expect(authDirective.rows[0].full_name).toBe('Victor Halden');

        // 6. Query individual evidence rows from case01, case02, case03, and main
        const c1Call = queryObjects(
          db,
          "SELECT id, caller_id, receiver_handle, started_at FROM case01.call_logs WHERE id = 914;"
        );
        const c2Wire = queryObjects(
          db,
          "SELECT id, beneficiary_alias, amount_usd, memo FROM case02.offshore_transfers WHERE id = 811;"
        );
        const c3Intercept = queryObjects(
          db,
          "SELECT id, sender_serial, decoded_snippet, checksum FROM case03.relay_intercepts WHERE id = 911;"
        );

        const cards = [
          rowToEvidenceCard(CASE_04_GOING_DARK.id, 'ev-c1', c1Call.rows[0]),
          rowToEvidenceCard(CASE_04_GOING_DARK.id, 'ev-c2', c2Wire.rows[0]),
          rowToEvidenceCard(CASE_04_GOING_DARK.id, 'ev-c3', c3Intercept.rows[0]),
          rowToEvidenceCard(CASE_04_GOING_DARK.id, 'ev-blk', authDirective.rows[0]),
        ];

        // Fewer than 3 evidence cards must fail
        const tooFew = await verifyAccusation(
          CASE_04_GOING_DARK.accusation,
          {
            suspectId: 'suspect-halden',
            motiveId: 'motive-archive-blackout',
            methodId: 'method-cross-case-syndicate',
            evidenceCardIds: ['ev-c1', 'ev-c2'],
          },
          cards
        );
        expect(tooFew.isSolved).toBe(false);

        // 3 cross-case evidence cards verify and solve Case 04 cleanly
        const solved = await verifyAccusation(
          CASE_04_GOING_DARK.accusation,
          {
            suspectId: 'suspect-halden',
            motiveId: 'motive-archive-blackout',
            methodId: 'method-cross-case-syndicate',
            evidenceCardIds: ['ev-c1', 'ev-c2', 'ev-blk'],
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

  describe('Campaign Multi-Prerequisite Unlock Logic (Cases 01–03 -> Case 04)', () => {
    it('keeps Case 04 locked until all three standalone cases are solved, then unlocks automatically', () => {
      const initial = createInitialCampaignState();
      expect(initial.unlockedCaseIds).toEqual([CASE_01_VANISHING.id]);
      expect(initial.unlockedCaseIds).not.toContain(CASE_04_GOING_DARK.id);

      // Solve Case 01 -> unlocks Case 02 only
      const after1 = markCaseSolvedInCampaign(initial, CASE_01_VANISHING.id);
      expect(after1.newlyUnlockedCaseIds).toEqual([CASE_02_DEAD_DROP.id]);
      expect(after1.state.unlockedCaseIds).not.toContain(CASE_04_GOING_DARK.id);

      // Solve Case 02 -> unlocks Case 03 only
      const after2 = markCaseSolvedInCampaign(after1.state, CASE_02_DEAD_DROP.id);
      expect(after2.newlyUnlockedCaseIds).toEqual([CASE_03_GHOST_PROTOCOL.id]);
      expect(after2.state.unlockedCaseIds).not.toContain(CASE_04_GOING_DARK.id);

      // Solve Case 03 -> automatically unlocks Case 04 // GOING DARK
      const after3 = markCaseSolvedInCampaign(
        after2.state,
        CASE_03_GHOST_PROTOCOL.id
      );
      expect(after3.newlyUnlockedCaseIds).toEqual([CASE_04_GOING_DARK.id]);
      expect(after3.state.unlockedCaseIds).toContain(CASE_04_GOING_DARK.id);

      // Persisting & reparsing preserves Case 04 unlocked state
      const reparsed = parsePersistedCampaignState(JSON.stringify(after3.state));
      expect(reparsed.unlockedCaseIds).toContain(CASE_04_GOING_DARK.id);
      expect(reparsed.solvedCaseIds).toEqual([
        CASE_01_VANISHING.id,
        CASE_02_DEAD_DROP.id,
        CASE_03_GHOST_PROTOCOL.id,
      ]);
    });

    it('does not unlock Case 04 if only Case 03 is marked solved without Cases 01 and 02', () => {
      const initial = createInitialCampaignState();
      const only3 = markCaseSolvedInCampaign(initial, CASE_03_GHOST_PROTOCOL.id);
      expect(only3.state.unlockedCaseIds).not.toContain(CASE_04_GOING_DARK.id);
    });
  });
});
