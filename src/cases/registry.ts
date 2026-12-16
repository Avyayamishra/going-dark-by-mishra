import type { CaseDefinition } from '../types/case';
import { CASE_01_VANISHING } from './case01';
import { CASE_02_DEAD_DROP } from './case02';
import { CASE_03_GHOST_PROTOCOL } from './case03';
import { CASE_04_GOING_DARK } from './case04';

export const CASE_REGISTRY: readonly CaseDefinition[] = [
  CASE_01_VANISHING,
  CASE_02_DEAD_DROP,
  CASE_03_GHOST_PROTOCOL,
  CASE_04_GOING_DARK,
];

export const DEFAULT_CASE_ID = CASE_01_VANISHING.id;

export function getCaseById(caseId: string): CaseDefinition | undefined {
  return CASE_REGISTRY.find((item) => item.id === caseId);
}

export function getCaseOrDefault(caseId: string): CaseDefinition {
  return getCaseById(caseId) ?? CASE_REGISTRY[0];
}

/**
 * Returns the deduplicated list of prerequisite case IDs required to unlock `caseDef`,
 * supporting both single `requiresCaseId` and multi-case `requiresCaseIds`.
 */
export function getCasePrerequisites(caseDef: CaseDefinition): string[] {
  const reqs: string[] = [];
  if (caseDef.requiresCaseId) {
    reqs.push(caseDef.requiresCaseId);
  }
  if (caseDef.requiresCaseIds && caseDef.requiresCaseIds.length > 0) {
    for (const id of caseDef.requiresCaseIds) {
      if (id && !reqs.includes(id)) {
        reqs.push(id);
      }
    }
  }
  return reqs;
}

/**
 * Returns true if all prerequisite cases for `caseDef` are included in `solvedIds`.
 */
export function areCasePrerequisitesMet(
  caseDef: CaseDefinition,
  solvedIds: ReadonlySet<string>
): boolean {
  const prereqs = getCasePrerequisites(caseDef);
  return prereqs.every((reqId) => solvedIds.has(reqId));
}

/**
 * Returns all cases whose prerequisites are fully satisfied by `solvedCaseIds`.
 */
export function getUnlockedCasesForSolvedSet(
  solvedCaseIds: readonly string[]
): CaseDefinition[] {
  const solvedSet = new Set(solvedCaseIds);
  return CASE_REGISTRY.filter((caseDef) =>
    areCasePrerequisitesMet(caseDef, solvedSet)
  );
}

export function getDependentCases(solvedCaseId: string): CaseDefinition[] {
  return CASE_REGISTRY.filter((item) =>
    getCasePrerequisites(item).includes(solvedCaseId)
  );
}

export function getNextCaseFor(caseId: string): CaseDefinition | undefined {
  const dependent = CASE_REGISTRY.find((item) => item.requiresCaseId === caseId);
  if (dependent) return dependent;

  const index = CASE_REGISTRY.findIndex((item) => item.id === caseId);
  if (index >= 0 && index + 1 < CASE_REGISTRY.length) {
    return CASE_REGISTRY[index + 1];
  }
  return undefined;
}
