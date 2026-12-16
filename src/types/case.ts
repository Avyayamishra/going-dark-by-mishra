import type { CaseAccusationConfig } from './accusation';
import type { CaseHintTopic } from './hints';

export type CaseTier = 'rookie' | 'detective' | 'master' | 'finale';

export interface AttachedCaseSpec {
  /** SQLite ATTACH namespace (e.g. "case01", "case02", "case03") */
  schemaName: string;
  /** Registry case ID whose SQLite archive will be attached */
  caseId: string;
  /** Include all mid-case stage tables when mounting this prior case archive */
  includeAllStages?: boolean;
}

export interface CaseDispatch {
  id: string;
  sender: string;
  senderRole?: string;
  subject: string;
  timestamp: string;
  priority?: 'urgent' | 'standard';
  excerpt?: string;
  body: string;
  attachmentLabel?: string;
  /** Present if this dispatch is pushed upon unlocking a mid-case stage */
  stageId?: string;
  /** Optional stage ID whose passphrase prompt should be rendered inline inside this dispatch */
  passphraseStageId?: string;
}

export type StageTrigger =
  | {
      type: 'query_fingerprint';
      /** Hashed normalized value(s) from a query result cell (SHA-256) */
      requiredHashes: string[];
    }
  | {
      type: 'evidence_pinned';
      /** Triggered when the player pins a row/cell matching any required hash */
      requiredHashes: string[];
    }
  | {
      type: 'passphrase';
      /** Player discovers a token/code in the DB and submits it in a Briefing prompt */
      promptLabel: string;
      placeholder: string;
      passphraseHash: string;
    };

export interface CaseStageUnlock {
  id: string;
  title: string;
  trigger: StageTrigger;
  unlockSql: string;
  newTables: string[];
  unlockDispatch: CaseDispatch;
}

export interface CaseDefinition {
  id: string;
  code: string;
  title: string;
  tier: CaseTier;
  summary: string;
  estimatedMinutes: number;
  parQueries?: number;
  isDaily?: boolean;
  dailyDateKey?: string;
  dailyNumber?: number;
  isCommunity?: boolean;
  author?: string;
  requiresCaseId?: string;
  requiresCaseIds?: string[];
  attachedCases?: AttachedCaseSpec[];
  defaultQuery: string;
  initialDispatches: CaseDispatch[];
  loadBaseSql: () => Promise<string | Uint8Array>;
  stages: CaseStageUnlock[];
  hints: CaseHintTopic[];
  accusation: CaseAccusationConfig;
}
