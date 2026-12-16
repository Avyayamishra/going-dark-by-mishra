import { formatElapsedDuration } from '../store/useCaseProgressStore';
import type { CaseScoreBreakdown, ScoreGrade } from '../types/scoring';

export interface ShareCardParams {
  caseCode: string;
  isDaily?: boolean;
  dateKey?: string;
  rankTitle: string;
  scoreBreakdown: CaseScoreBreakdown;
  elapsedMs: number;
  queriesRun: number;
  hintsUsed: number;
  streakDays?: number;
}

const GRADE_BLOCKS: Record<ScoreGrade, number> = {
  S: 5,
  A: 4,
  B: 3,
  C: 2,
  D: 1,
};

const BONUS_SHORT_LABELS: Record<string, string> = {
  'zero-hints': 'Clean Solve',
  'first-try': 'First Try',
  'explicit-columns': 'Explicit Columns',
  'surgical-sql': 'Surgical SQL',
};

function formatPoints(points: number): string {
  return Math.max(0, Math.round(points)).toLocaleString('en-US');
}

function buildGradeMeter(grade: ScoreGrade): string {
  const filled = GRADE_BLOCKS[grade] ?? 1;
  const blocks: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    blocks.push(i < filled ? '■' : '□');
  }
  return `[${blocks.join(' ')}]`;
}

/**
 * Formats a crisp, noir monospace shareable result card with zero spoilers
 * (never includes suspect names, motives, methods, table names, or SQL).
 */
export function buildShareableResultCard(params: ShareCardParams): string {
  const headerCode = params.caseCode.trim().toUpperCase();
  const headerLine =
    params.isDaily && params.dateKey
      ? `GOING DARK // ${headerCode} (${params.dateKey})`
      : `GOING DARK // ${headerCode}`;

  const rankLine = `Rank: ${params.rankTitle} · Grade: ${params.scoreBreakdown.grade} (${formatPoints(params.scoreBreakdown.totalScore)} pts)`;

  const statsParts = [
    `Time: ${formatElapsedDuration(params.elapsedMs)}`,
    `Queries: ${Math.max(0, Math.floor(params.queriesRun))}`,
    `Hints: ${Math.max(0, Math.floor(params.hintsUsed))}`,
  ];
  if (params.isDaily && typeof params.streakDays === 'number' && params.streakDays > 0) {
    statsParts.push(`Streak: ${Math.floor(params.streakDays)}d`);
  }
  const statsLine = statsParts.join(' · ');

  const bonusTags = params.scoreBreakdown.bonuses.map(
    (b) => BONUS_SHORT_LABELS[b.id] ?? b.label
  );
  const meter = buildGradeMeter(params.scoreBreakdown.grade);
  const bottomLine =
    bonusTags.length > 0 ? `${meter} ${bonusTags.join(' · ')}` : `${meter} Case Closed`;

  return [headerLine, rankLine, statsLine, bottomLine].join('\n');
}
