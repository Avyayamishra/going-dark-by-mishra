import type { HintUsageSummary } from './hints';
import type { CaseScoreBreakdown } from './scoring';

export interface AccusationOption {
  id: string;
  label: string;
  subtitle?: string;
}

export interface CaseDebriefContent {
  headline: string;
  summary: string;
  keyFindings: string[];
}

export interface CaseAccusationConfig {
  caseId: string;
  caseCode: string;
  caseTitle: string;
  salt: string;
  suspects: AccusationOption[];
  motives: AccusationOption[];
  methods: AccusationOption[];
  minEvidenceCards: number;
  /** SHA-256(`${salt}::triad::${normalizedSuspectId}|${normalizedMotiveId}|${normalizedMethodId}`) */
  solutionHash: string;
  /**
   * Hashed key-value / value fingerprints representing distinct smoking-gun database records.
   * Players must attach Evidence Cards whose row/cell data matches at least
   * `requiredEvidenceMatches` distinct anchor hashes.
   */
  requiredEvidenceHashes: string[];
  requiredEvidenceMatches: number;
  debrief: CaseDebriefContent;
}

export interface AccusationDraft {
  suspectId: string;
  motiveId: string;
  methodId: string;
  evidenceCardIds: string[];
}

export interface VerificationResult {
  isSolved: boolean;
  triadMatched: boolean;
  evidenceMatched: boolean;
  matchedAnchorCount: number;
  requiredAnchorCount: number;
  feedbackTitle: string;
  feedbackMessage: string;
}

export type CaseStatus = 'open' | 'solved';

export interface CaseSolvedSnapshot {
  draft: AccusationDraft;
  queriesRun: number;
  evidencePinned: number;
  attempts: number;
  elapsedMs: number;
  hintSummary?: HintUsageSummary;
  scoreBreakdown?: CaseScoreBreakdown;
  rankBefore?: string;
  rankAfter?: string;
  rankedUp?: boolean;
  attachedEvidence: Array<{
    id: string;
    title: string;
    type: 'row' | 'cell';
    preview: string;
  }>;
}

export interface CaseProgressState {
  caseId: string;
  status: CaseStatus;
  startedAt: number;
  solvedAt?: number;
  attempts: number;
  lastAttemptAt?: number;
  draft: AccusationDraft;
  solvedSnapshot?: CaseSolvedSnapshot;
}
