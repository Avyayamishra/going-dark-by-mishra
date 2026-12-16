import { DAILY_MICRO_CASE_POOL } from '../cases/daily/pool';
import type { CaseDefinition } from '../types/case';
import { dateKeyToDayNumber, getLocalDateKey } from './streakUtils';

const DAILY_CASE_ID_PREFIX = 'daily-';
const DAILY_EPOCH_DATE_KEY = '2026-01-01';
const DAILY_EPOCH_DAY_NUMBER = dateKeyToDayNumber(DAILY_EPOCH_DATE_KEY) ?? 20454;

/**
 * Returns true if the given caseId represents a Daily Micro-Case (`daily-YYYY-MM-DD`).
 */
export function isDailyCaseId(caseId: string): boolean {
  if (!caseId.startsWith(DAILY_CASE_ID_PREFIX)) return false;
  const datePart = caseId.slice(DAILY_CASE_ID_PREFIX.length);
  return dateKeyToDayNumber(datePart) !== null;
}

/**
 * Extracts the YYYY-MM-DD date key from a daily case ID, or returns null.
 */
export function extractDateKeyFromDailyId(caseId: string): string | null {
  if (!isDailyCaseId(caseId)) return null;
  return caseId.slice(DAILY_CASE_ID_PREFIX.length);
}

/**
 * Computes the deterministic 1-indexed Daily Case number (#001, #002, ...)
 * anchored on 2026-01-01.
 */
export function getDailyNumberForDate(dateKey: string): number {
  const dayNum = dateKeyToDayNumber(dateKey);
  if (dayNum === null) return 1;
  const offset = dayNum - DAILY_EPOCH_DAY_NUMBER + 1;
  return offset >= 1 ? offset : Math.abs(offset) + 1;
}

/**
 * Deterministically maps a calendar YYYY-MM-DD key to a curated Daily Micro-Case
 * so every player receives the exact same case on any given calendar day,
 * with a coprime stride so consecutive days never repeat back-to-back.
 */
export function getDailyTemplateIndexForDate(dateKey: string): number {
  const poolSize = DAILY_MICRO_CASE_POOL.length;
  const dayNum = dateKeyToDayNumber(dateKey) ?? DAILY_EPOCH_DAY_NUMBER;
  const stride = poolSize > 3 ? 3 : 1; // gcd(3, 7) === 1 guarantees full rotation
  const rawIndex = (dayNum * stride + 2) % poolSize;
  return ((rawIndex % poolSize) + poolSize) % poolSize;
}

/**
 * Builds the deterministic CaseDefinition for a specific local YYYY-MM-DD date.
 */
export function getDailyCaseForDate(dateKey: string): CaseDefinition {
  const safeDateKey =
    dateKeyToDayNumber(dateKey) !== null ? dateKey : getLocalDateKey();
  const dailyNumber = getDailyNumberForDate(safeDateKey);
  const templateIndex = getDailyTemplateIndexForDate(safeDateKey);
  const template = DAILY_MICRO_CASE_POOL[templateIndex];

  const caseId = `${DAILY_CASE_ID_PREFIX}${safeDateKey}`;
  const caseCode = `DAILY #${String(dailyNumber).padStart(3, '0')}`;

  return {
    id: caseId,
    code: caseCode,
    title: template.title,
    tier: template.tier,
    summary: template.summary,
    estimatedMinutes: template.estimatedMinutes,
    parQueries: template.parQueries,
    isDaily: true,
    dailyDateKey: safeDateKey,
    dailyNumber,
    defaultQuery: template.defaultQuery,
    initialDispatches: template.initialDispatches.map((d) => ({ ...d })),
    loadBaseSql: async () => template.sql,
    stages: [],
    hints: template.hints,
    accusation: {
      ...template.accusation,
      caseId,
      caseCode,
      caseTitle: template.title,
    },
  };
}

/**
 * Resolves a daily case ID (`daily-YYYY-MM-DD`) into its deterministic CaseDefinition.
 */
export function resolveDailyCaseById(caseId: string): CaseDefinition | undefined {
  const dateKey = extractDateKeyFromDailyId(caseId);
  if (!dateKey) return undefined;
  return getDailyCaseForDate(dateKey);
}
