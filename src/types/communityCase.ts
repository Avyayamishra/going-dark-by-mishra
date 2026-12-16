import type { CaseAccusationConfig, AccusationOption } from './accusation';
import type { CaseDispatch } from './case';
import type { CaseHintTopic } from './hints';

export type CommunityCaseTier = 'rookie' | 'detective' | 'master';

export type SqlColumnType = 'INTEGER' | 'REAL' | 'TEXT';

export interface BuilderForeignKey {
  targetTable: string;
  targetColumn: string;
}

export interface BuilderColumn {
  /** Original header name from CSV/JSON */
  sourceName: string;
  /** Sanitized snake_case SQLite column identifier */
  name: string;
  type: SqlColumnType;
  isPrimaryKey: boolean;
  foreignKey?: BuilderForeignKey;
}

export interface BuilderTable {
  id: string;
  /** Original filename or label */
  sourceFileName: string;
  /** Sanitized snake_case SQLite table identifier */
  name: string;
  columns: BuilderColumn[];
  /** Raw parsed rows keyed by column `sourceName` (or `name`) */
  rows: Record<string, string | number | null>[];
}

export interface CommunityCasePayload {
  v: 1;
  id: string;
  title: string;
  author: string;
  tier: CommunityCaseTier;
  summary: string;
  estimatedMinutes: number;
  dispatches: CaseDispatch[];
  sql: string;
  hints?: CaseHintTopic[];
  accusation: CaseAccusationConfig;
}

export interface BuilderDraftDispatch {
  sender: string;
  senderRole: string;
  subject: string;
  timestamp: string;
  body: string;
}

export interface BuilderDraft {
  id: string;
  salt: string;
  title: string;
  author: string;
  tier: CommunityCaseTier;
  summary: string;
  estimatedMinutes: number;
  openingDispatch: BuilderDraftDispatch;
  includeInformantTip: boolean;
  informantDispatch: BuilderDraftDispatch;
  tables: BuilderTable[];
  suspects: AccusationOption[];
  motives: AccusationOption[];
  methods: AccusationOption[];
  correctSuspectId: string;
  correctMotiveId: string;
  correctMethodId: string;
  evidenceAnchors: string[];
  minEvidenceCards: number;
  requiredEvidenceMatches: number;
  debriefHeadline: string;
  debriefSummary: string;
  debriefKeyFindings: string[];
}

export interface SqlPreflightResult {
  valid: boolean;
  tableCount: number;
  totalRows: number;
  fkViolations: string[];
  error?: string;
}
