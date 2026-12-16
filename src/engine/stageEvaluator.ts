import type { SqliteQueryResult } from './types';
import type { EvidenceCard } from '../store/useEvidenceStore';
import type { CaseStageUnlock } from '../types/case';
import {
  extractCardFingerprints,
  hashString,
  normalizeToken,
} from '../utils/caseVerification';

/**
 * Produces a salted SHA-256 hash for query_fingerprint and evidence_pinned
 * stage checkpoints.
 */
export async function buildStageHash(
  salt: string,
  value: unknown
): Promise<string> {
  const normalized = normalizeToken(value);
  return hashString(`${salt}::stage::${normalized}`);
}

/**
 * Produces a salted SHA-256 hash for inline briefing passphrase unlocks.
 */
export async function buildPassphraseHash(
  salt: string,
  passphrase: string
): Promise<string> {
  const normalized = normalizeToken(passphrase);
  return hashString(`${salt}::passphrase::${normalized}`);
}

/**
 * Extracts distinct normalized cell values (plus col=val pairs) from a
 * query result set for stage checkpoint matching.
 */
export function extractQueryResultFingerprints(
  result: Pick<SqliteQueryResult, 'columns' | 'rows'>
): string[] {
  const tokens = new Set<string>();

  for (const row of result.rows) {
    for (const [col, val] of Object.entries(row)) {
      if (val === null || val === undefined) continue;
      const normVal = normalizeToken(val);
      if (!normVal) continue;
      tokens.add(normVal);
      const normCol = normalizeToken(col);
      if (normCol) {
        tokens.add(`${normCol}=${normVal}`);
      }
    }
  }

  return Array.from(tokens);
}

/**
 * Evaluates all locked `query_fingerprint` stages against a newly returned
 * SQLite query result. A stage unlocks when ALL of its `requiredHashes`
 * appear among the hashed cell values of the result.
 */
export async function evaluateQueryStages(
  stages: readonly CaseStageUnlock[],
  unlockedStageIds: ReadonlySet<string>,
  salt: string,
  result: Pick<SqliteQueryResult, 'columns' | 'rows'>
): Promise<CaseStageUnlock[]> {
  const candidateStages = stages.filter(
    (stage) =>
      !unlockedStageIds.has(stage.id) &&
      stage.trigger.type === 'query_fingerprint' &&
      stage.trigger.requiredHashes.length > 0
  );

  if (candidateStages.length === 0 || result.rows.length === 0) {
    return [];
  }

  const rawTokens = extractQueryResultFingerprints(result);
  if (rawTokens.length === 0) return [];

  const hashedTokens = new Set<string>(
    await Promise.all(rawTokens.map((token) => buildStageHash(salt, token)))
  );

  return candidateStages.filter((stage) => {
    if (stage.trigger.type !== 'query_fingerprint') return false;
    return stage.trigger.requiredHashes.every((reqHash) =>
      hashedTokens.has(reqHash.toLowerCase())
    );
  });
}

/**
 * Evaluates all locked `evidence_pinned` stages against one or more pinned
 * EvidenceCards (note-only cards are ignored for forensic unlocks).
 * Unlocks if ANY requiredHash is matched by the pinned evidence set.
 */
export async function evaluatePinnedEvidenceStages(
  stages: readonly CaseStageUnlock[],
  unlockedStageIds: ReadonlySet<string>,
  salt: string,
  cards: readonly EvidenceCard[]
): Promise<CaseStageUnlock[]> {
  const candidateStages = stages.filter(
    (stage) =>
      !unlockedStageIds.has(stage.id) &&
      stage.trigger.type === 'evidence_pinned' &&
      stage.trigger.requiredHashes.length > 0
  );

  if (candidateStages.length === 0 || cards.length === 0) {
    return [];
  }

  const rawTokens = new Set<string>();
  for (const card of cards) {
    const fps = extractCardFingerprints(card);
    for (const fp of fps) {
      rawTokens.add(fp);
    }
  }

  if (rawTokens.size === 0) return [];

  const hashedTokens = new Set<string>(
    await Promise.all(
      Array.from(rawTokens).map((token) => buildStageHash(salt, token))
    )
  );

  return candidateStages.filter((stage) => {
    if (stage.trigger.type !== 'evidence_pinned') return false;
    return stage.trigger.requiredHashes.some((reqHash) =>
      hashedTokens.has(reqHash.toLowerCase())
    );
  });
}

/**
 * Evaluates a player-submitted passphrase against a specific locked
 * `passphrase` stage. Returns the matching CaseStageUnlock or null.
 */
export async function evaluatePassphraseStage(
  stages: readonly CaseStageUnlock[],
  unlockedStageIds: ReadonlySet<string>,
  salt: string,
  stageId: string,
  input: string
): Promise<CaseStageUnlock | null> {
  const normalized = normalizeToken(input);
  if (!normalized) return null;

  const target = stages.find(
    (stage) =>
      stage.id === stageId &&
      !unlockedStageIds.has(stage.id) &&
      stage.trigger.type === 'passphrase'
  );

  if (!target || target.trigger.type !== 'passphrase') {
    return null;
  }

  const candidateHash = await buildPassphraseHash(salt, normalized);
  return candidateHash === target.trigger.passphraseHash.toLowerCase()
    ? target
    : null;
}
