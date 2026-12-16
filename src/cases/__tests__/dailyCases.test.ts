import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { DAILY_MICRO_CASE_POOL } from '../daily/pool';
import type { EvidenceCard } from '../../store/useEvidenceStore';
import type { CellValue } from '../../types/workspace';
import { verifyAccusation } from '../../utils/caseVerification';
import {
  extractDateKeyFromDailyId,
  getDailyCaseForDate,
  getDailyNumberForDate,
  getDailyTemplateIndexForDate,
  isDailyCaseId,
  resolveDailyCaseById,
} from '../../utils/dailyCase';
import { dateKeyToDayNumber, dayNumberToDateKey } from '../../utils/streakUtils';

let SQL: SqlJsStatic;

beforeAll(async () => {
  SQL = await initSqlJs();
});

function queryRows(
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
      const val = vals[i];
      obj[col] = val instanceof Uint8Array ? '[BLOB]' : (val as CellValue);
    });
    return obj;
  });
  return { columns, rows };
}

function makeRowEvidenceCard(
  id: string,
  caseId: string,
  row: Record<string, CellValue>,
  sourceQuery: string
): EvidenceCard {
  return {
    id,
    caseId,
    type: 'row',
    title: id,
    sourceQuery,
    row,
    note: '',
    position: { x: 40, y: 40 },
    pinnedAt: Date.now(),
  };
}

interface DailySolutionSpec {
  templateId: string;
  suspectId: string;
  motiveId: string;
  methodId: string;
}

const DAILY_SOLUTIONS: readonly DailySolutionSpec[] = [
  {
    templateId: 'midnight-ledger',
    suspectId: 'suspect-r-kline',
    motiveId: 'motive-margin-call',
    methodId: 'method-manual-override',
  },
  {
    templateId: 'silent-handoff',
    suspectId: 'suspect-d-okafor',
    motiveId: 'motive-black-market',
    methodId: 'method-unlogged-exit',
  },
  {
    templateId: 'split-wire',
    suspectId: 'suspect-m-solis',
    motiveId: 'motive-kickback-split',
    methodId: 'method-threshold-smurfing',
  },
  {
    templateId: 'clock-drift',
    suspectId: 'suspect-t-brennan',
    motiveId: 'motive-data-tap',
    methodId: 'method-local-clock-mask',
  },
  {
    templateId: 'double-alias',
    suspectId: 'suspect-n-cho',
    motiveId: 'motive-competitor-bribe',
    methodId: 'method-alias-exfil',
  },
  {
    templateId: 'phantom-badge',
    suspectId: 'suspect-g-kovacs',
    motiveId: 'motive-cargo-spoilage',
    methodId: 'method-cloned-badge',
  },
  {
    templateId: 'burner-echo',
    suspectId: 'suspect-s-delgado',
    motiveId: 'motive-contraband-protection',
    methodId: 'method-burner-tipoff',
  },
];

describe('Daily Micro-Case Rotation & Solvability Suite', () => {
  it('deterministically maps dates to Daily Micro-Cases without consecutive repeats', () => {
    const a = getDailyCaseForDate('2026-12-14');
    const b = getDailyCaseForDate('2026-12-14');
    expect(a.id).toBe('daily-2026-12-14');
    expect(a.code).toBe(
      `DAILY #${String(getDailyNumberForDate('2026-12-14')).padStart(3, '0')}`
    );
    expect(a.title).toBe(b.title);
    expect(a.isDaily).toBe(true);
    expect(a.dailyDateKey).toBe('2026-12-14');

    expect(isDailyCaseId(a.id)).toBe(true);
    expect(extractDateKeyFromDailyId(a.id)).toBe('2026-12-14');
    expect(isDailyCaseId('case-01-vanishing')).toBe(false);

    const resolved = resolveDailyCaseById('daily-2026-12-14');
    expect(resolved?.title).toBe(a.title);
    expect(resolved?.accusation.caseId).toBe('daily-2026-12-14');

    // Verify 21 consecutive calendar days never repeat back-to-back and cover all 7 templates
    const startDay = dateKeyToDayNumber('2026-12-01')!;
    const seenTemplates = new Set<number>();
    let prevIndex = -1;
    for (let i = 0; i < 21; i += 1) {
      const dateKey = dayNumberToDateKey(startDay + i);
      const idx = getDailyTemplateIndexForDate(dateKey);
      expect(idx).not.toBe(prevIndex);
      seenTemplates.add(idx);
      prevIndex = idx;
    }
    expect(seenTemplates.size).toBe(DAILY_MICRO_CASE_POOL.length);
  });

  it('contains 7 unique micro-cases with valid schemas, hints, and hashed solutions', () => {
    expect(DAILY_MICRO_CASE_POOL.length).toBe(7);
    const ids = new Set(DAILY_MICRO_CASE_POOL.map((t) => t.templateId));
    expect(ids.size).toBe(7);
  });

  for (const spec of DAILY_SOLUTIONS) {
    it(`loads, queries, hints, and verifies Daily Micro-Case "${spec.templateId}" in sql.js`, async () => {
      const template = DAILY_MICRO_CASE_POOL.find(
        (t) => t.templateId === spec.templateId
      );
      expect(template).toBeDefined();
      if (!template) return;

      const db = new SQL.Database();
      try {
        db.run(template.sql);

        // 1. Default query executes cleanly and returns rows
        const defaultRes = queryRows(db, template.defaultQuery);
        expect(defaultRes.rows.length).toBeGreaterThan(0);

        // 2. Every Tier 3 SQL hint executes cleanly and returns >= 1 row
        expect(template.hints.length).toBeGreaterThanOrEqual(2);
        const hintCards: EvidenceCard[] = [];
        for (const topic of template.hints) {
          expect(topic.tiers.length).toBe(3);
          const tier3 = topic.tiers.find((t) => t.tier === 3);
          expect(tier3?.sqlExample).toBeTruthy();
          const hintRes = queryRows(db, tier3!.sqlExample!);
          expect(hintRes.rows.length).toBeGreaterThan(0);

          // Collect rows from the final investigative hint query as candidate evidence cards
          if (topic === template.hints[template.hints.length - 1]) {
            hintRes.rows.forEach((row, idx) => {
              hintCards.push(
                makeRowEvidenceCard(
                  `ev-${template.templateId}-${idx}`,
                  `daily-test-${template.templateId}`,
                  row,
                  tier3!.sqlExample!
                )
              );
            });
          }
        }

        expect(hintCards.length).toBeGreaterThanOrEqual(1);

        const caseConfig = {
          ...template.accusation,
          caseId: `daily-test-${template.templateId}`,
          caseCode: 'DAILY #TEST',
          caseTitle: template.title,
        };

        // 3. At least one row returned by the final SQL query passes full SHA-256 verification
        let verifiedCardId: string | null = null;
        for (const card of hintCards) {
          const check = await verifyAccusation(
            caseConfig,
            {
              suspectId: spec.suspectId,
              motiveId: spec.motiveId,
              methodId: spec.methodId,
              evidenceCardIds: [card.id],
            },
            hintCards
          );
          if (check.isSolved && check.triadMatched && check.evidenceMatched) {
            verifiedCardId = card.id;
            break;
          }
        }
        expect(verifiedCardId).not.toBeNull();

        // 4. Wrong suspect must fail verification even with valid smoking-gun evidence
        const wrongSuspect = template.accusation.suspects.find(
          (s) => s.id !== spec.suspectId
        )!;
        const failed = await verifyAccusation(
          caseConfig,
          {
            suspectId: wrongSuspect.id,
            motiveId: spec.motiveId,
            methodId: spec.methodId,
            evidenceCardIds: [verifiedCardId!],
          },
          hintCards
        );

        expect(failed.isSolved).toBe(false);
        expect(failed.triadMatched).toBe(false);
      } finally {
        db.close();
      }
    });
  }
});
