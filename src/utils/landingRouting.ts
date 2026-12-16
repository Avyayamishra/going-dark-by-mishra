import { CASE_REGISTRY, getCaseById } from '../cases/registry';
import {
  campaignStorageKey,
  caseHistoryKey,
  caseProgressKey,
  readStorageRaw,
  type StorageBackend,
} from '../store/storage';
import { parsePersistedCampaignState } from '../store/useCampaignStore';
import { CASE_HASH_PREFIX, PLAY_HASH_PREFIX } from './caseShareCodec';
import { isDailyCaseId, resolveDailyCaseById } from './dailyCase';

export interface ReturningPlayerSummary {
  isReturning: boolean;
  activeCaseId: string;
  activeCaseCode: string;
  activeCaseTitle: string;
  ctaLabel: string;
  solvedCount: number;
  totalCampaignCases: number;
}

/**
 * Determines whether the initial visit should bypass the Landing Page and go
 * directly into the playable workstation:
 * - Shared community case links (`#case=<encoded>` or `#/play/<encoded>`)
 * - Explicit `?autostart=1` query parameter
 */
export function shouldBypassLanding(
  hash: string = '',
  search: string = ''
): boolean {
  const trimmedHash = hash.trim();
  if (
    trimmedHash.startsWith(CASE_HASH_PREFIX) ||
    trimmedHash.startsWith(PLAY_HASH_PREFIX)
  ) {
    return true;
  }

  if (search) {
    try {
      const params = new URLSearchParams(search);
      if (params.get('autostart') === '1') {
        return true;
      }
    } catch {
      // Ignore malformed query strings
    }
  }

  return false;
}

function formatContinueLabel(code: string, isDaily: boolean): string {
  if (isDaily) {
    return 'Continue Daily Case';
  }
  const match = code.match(/CASE\s*(\d+)/i);
  if (match) {
    return `Continue Case ${match[1]}`;
  }
  return `Continue ${code}`;
}

/**
 * Reads persisted campaign / per-case storage without spawning the SQLite worker
 * to decide whether a returning investigator should see "Continue Case 0X"
 * instead of "Start Investigation".
 */
export function getReturningPlayerSummary(
  backend?: StorageBackend
): ReturningPlayerSummary {
  const defaultCase = CASE_REGISTRY[0];
  const rawCampaign = readStorageRaw(campaignStorageKey(), backend);

  let hasAnyHistoryOrProgress = false;
  if (rawCampaign !== null) {
    hasAnyHistoryOrProgress = true;
  } else {
    for (const def of CASE_REGISTRY) {
      if (
        readStorageRaw(caseProgressKey(def.id), backend) !== null ||
        readStorageRaw(caseHistoryKey(def.id), backend) !== null
      ) {
        hasAnyHistoryOrProgress = true;
        break;
      }
    }
  }

  if (!hasAnyHistoryOrProgress) {
    return {
      isReturning: false,
      activeCaseId: defaultCase.id,
      activeCaseCode: defaultCase.code,
      activeCaseTitle: defaultCase.title,
      ctaLabel: 'Start Investigation',
      solvedCount: 0,
      totalCampaignCases: CASE_REGISTRY.length,
    };
  }

  const campaign = parsePersistedCampaignState(rawCampaign);
  const resolvedCase =
    getCaseById(campaign.activeCaseId) ??
    resolveDailyCaseById(campaign.activeCaseId) ??
    defaultCase;

  // Consider the player "returning" if they have solved any case, switched off
  // the default case, unlocked a stage, read a dispatch, or saved history/progress.
  const hasMeaningfulProgress =
    campaign.solvedCaseIds.length > 0 ||
    campaign.activeCaseId !== defaultCase.id ||
    Object.keys(campaign.unlockedStageIds).length > 0 ||
    Object.keys(campaign.readDispatchIds).length > 0 ||
    readStorageRaw(caseHistoryKey(resolvedCase.id), backend) !== null ||
    readStorageRaw(caseProgressKey(resolvedCase.id), backend) !== null;

  if (!hasMeaningfulProgress) {
    return {
      isReturning: false,
      activeCaseId: defaultCase.id,
      activeCaseCode: defaultCase.code,
      activeCaseTitle: defaultCase.title,
      ctaLabel: 'Start Investigation',
      solvedCount: 0,
      totalCampaignCases: CASE_REGISTRY.length,
    };
  }

  const isDaily = isDailyCaseId(resolvedCase.id);
  return {
    isReturning: true,
    activeCaseId: resolvedCase.id,
    activeCaseCode: resolvedCase.code,
    activeCaseTitle: resolvedCase.title,
    ctaLabel: formatContinueLabel(resolvedCase.code, isDaily),
    solvedCount: campaign.solvedCaseIds.length,
    totalCampaignCases: CASE_REGISTRY.length,
  };
}
