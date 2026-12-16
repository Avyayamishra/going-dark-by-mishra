import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EvidenceCard } from '../../store/useEvidenceStore';
import {
  createInitialCampaignState,
  markCaseSolvedInCampaign,
} from '../../store/useCampaignStore';
import type { BuilderDraft } from '../../types/communityCase';
import type { CellValue } from '../../types/workspace';
import { createEmptyBuilderDraft } from '../../utils/builderDraft';
import {
  buildCommunityPayloadFromDraft,
  communityPayloadToCaseDefinition,
  decodeCaseFromUrlHash,
  encodeCaseToUrlHash,
} from '../../utils/caseShareCodec';
import { verifyAccusation } from '../../utils/caseVerification';
import { importCsvTable, importJsonTable } from '../../utils/tableImporter';

let SQL: SqlJsStatic;

beforeAll(async () => {
  SQL = await initSqlJs();
});

describe('Community Case Builder End-to-End Integration', () => {
  it('runs CSV + JSON -> SQL -> SHA-256 hash -> encode -> decode -> sql.js query -> verifyAccusation without touching campaign state', async () => {
    // 1. Import a CSV staff table and a JSON access log table
    const staffCsv = [
      'Badge ID,Full Name,Role',
      'EMP-01,Nadia Chen,Auditor',
      'EMP-02,"D\'Angelo, Victor",SysAdmin',
      'EMP-03,Samira Patel,Analyst',
    ].join('\r\n');

    const logsJson = JSON.stringify([
      { logId: 10, badge_id: 'EMP-01', terminal: 'Lobby-A', auth_code: 'OK-110' },
      { logId: 11, badge_id: 'EMP-02', terminal: 'ColdVault-9', auth_code: 'OVR-7741' },
      { logId: 12, badge_id: 'EMP-03', terminal: 'Finance-B', auth_code: null },
    ]);

    const staffImport = importCsvTable(staffCsv, 'employees.csv');
    const logsImport = importJsonTable(logsJson, 'terminal_logs.json');
    expect(staffImport.ok && logsImport.ok).toBe(true);
    if (!staffImport.ok || !logsImport.ok) return;

    // Define FK: terminal_logs.badge_id -> employees.badge_id
    const badgeCol = logsImport.table.columns.find((c) => c.name === 'badge_id');
    expect(badgeCol).toBeDefined();
    if (badgeCol) {
      badgeCol.foreignKey = {
        targetTable: 'employees',
        targetColumn: 'badge_id',
      };
    }

    // 2. Assemble builder draft with briefing, options, and smoking-gun anchor
    const draft: BuilderDraft = {
      ...createEmptyBuilderDraft(),
      salt: 'gd-comm-e2e-salt',
      title: 'ColdVault-9 Extraction',
      author: '@test_architect',
      tier: 'detective',
      summary: 'Trace who issued an emergency override code on ColdVault-9.',
      estimatedMinutes: 7,
      openingDispatch: {
        sender: 'Chief Reyes',
        senderRole: 'Cyber Crimes',
        subject: 'Unauthorized ColdVault-9 Override',
        timestamp: 'Day 1 · 06:15',
        body: 'Someone triggered an override on ColdVault-9 overnight. Join employees with terminal_logs to identify the operator and pin the smoking-gun override log.',
      },
      tables: [logsImport.table, staffImport.table],
      suspects: [
        { id: 's-nadia', label: 'Nadia Chen' },
        { id: 's-victor', label: "D'Angelo, Victor" },
        { id: 's-samira', label: 'Samira Patel' },
      ],
      motives: [
        { id: 'm-exfil', label: 'Exfiltrate backup keys' },
        { id: 'm-audit', label: 'Hide expense error' },
      ],
      methods: [
        { id: 'meth-ovr', label: 'Admin override code OVR-7741' },
        { id: 'meth-phish', label: 'Phished lobby credentials' },
      ],
      correctSuspectId: 's-victor',
      correctMotiveId: 'm-exfil',
      correctMethodId: 'meth-ovr',
      evidenceAnchors: ['OVR-7741'],
      minEvidenceCards: 1,
      requiredEvidenceMatches: 1,
      debriefHeadline: "Victor D'Angelo Triggered Override OVR-7741",
      debriefSummary:
        'Joining terminal_logs to employees confirmed EMP-02 used OVR-7741 on ColdVault-9.',
      debriefKeyFindings: ['Log #11 recorded auth_code OVR-7741 for EMP-02.'],
    };

    // 3. Compile to zero-spoiler SHA-256 payload, encode to URL hash, and decode
    const payload = await buildCommunityPayloadFromDraft(draft);
    const rawPayloadJson = JSON.stringify(payload);
    expect(rawPayloadJson).not.toContain('correctSuspectId');
    expect(rawPayloadJson).not.toContain('evidenceAnchors');

    const encoded = await encodeCaseToUrlHash(payload, 'https://goingdark.local/');
    expect(encoded.isUrlSafe).toBe(true);

    const decoded = await decodeCaseFromUrlHash(encoded.hash);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    // 4. Convert to CaseDefinition and mount SQL in real sql.js
    const caseDef = communityPayloadToCaseDefinition(decoded.payload);
    const sql = (await caseDef.loadBaseSql()) as string;

    const db = new SQL.Database();
    try {
      db.exec(sql);

      // PRAGMA foreign_key_check must return zero violations
      const fkCheck = db.exec('PRAGMA foreign_key_check;');
      expect(fkCheck.length).toBe(0);

      // Run investigative JOIN query
      const query = `
        SELECT l.log_id, l.badge_id, e.full_name, l.terminal, l.auth_code
        FROM terminal_logs l
        JOIN employees e ON e.badge_id = l.badge_id
        WHERE l.terminal = 'ColdVault-9';
      `;
      const res = db.exec(query);
      expect(res.length).toBe(1);
      expect(res[0].values.length).toBe(1);

      const { columns, values } = res[0];
      const rowObj: Record<string, CellValue> = {};
      columns.forEach((col, i) => {
        rowObj[col] = values[0][i] as CellValue;
      });
      expect(rowObj.full_name).toBe("D'Angelo, Victor");
      expect(rowObj.auth_code).toBe('OVR-7741');

      // 5. Pin returned row as an EvidenceCard and run SHA-256 verifyAccusation
      const card: EvidenceCard = {
        id: 'card-smoking-gun',
        caseId: caseDef.id,
        type: 'row',
        title: 'terminal_logs #11',
        sourceQuery: query,
        row: rowObj,
        note: '',
        position: { x: 40, y: 40 },
        pinnedAt: Date.now(),
      };

      const solved = await verifyAccusation(
        caseDef.accusation,
        {
          suspectId: 's-victor',
          motiveId: 'm-exfil',
          methodId: 'meth-ovr',
          evidenceCardIds: [card.id],
        },
        [card]
      );
      expect(solved.isSolved).toBe(true);
      expect(solved.triadMatched).toBe(true);
      expect(solved.evidenceMatched).toBe(true);

      // Wrong suspect fails verification
      const wrong = await verifyAccusation(
        caseDef.accusation,
        {
          suspectId: 's-nadia',
          motiveId: 'm-exfil',
          methodId: 'meth-ovr',
          evidenceCardIds: [card.id],
        },
        [card]
      );
      expect(wrong.isSolved).toBe(false);
      expect(wrong.triadMatched).toBe(false);

      // 6. Verify Campaign progression ignores community case IDs
      const initialCampaign = createInitialCampaignState();
      const afterCampaignSolve = markCaseSolvedInCampaign(
        initialCampaign,
        caseDef.id
      );
      expect(afterCampaignSolve.state.solvedCaseIds).toEqual([]);
      expect(afterCampaignSolve.newlyUnlockedCaseIds).toEqual([]);
    } finally {
      db.close();
    }
  });
});
