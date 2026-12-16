import type { CaseDefinition } from '../../types/case';
import { CASE_04_ACCUSATION } from './accusation';
import { CASE_04_DISPATCHES } from './dispatches';
import { CASE_04_HINTS } from './hints';
import { CASE_04_STAGES } from './stages';

export const CASE_04_DEFAULT_QUERY = `SELECT
  id,
  full_name,
  clearance_code,
  oversight_role,
  assigned_desk,
  status
FROM bureau_dossiers
ORDER BY id ASC
LIMIT 20;`;

export const CASE_04_GOING_DARK: CaseDefinition = {
  id: 'case-04-going-dark',
  code: 'CASE 04',
  title: 'GOING DARK',
  tier: 'finale',
  summary:
    'All three prior archives are attached alongside Bureau Oversight dossiers. Correlate shell companies, burner lines, and rosters across four databases to unmask the syndicate mastermind.',
  estimatedMinutes: 40,
  requiresCaseIds: [
    'case-01-vanishing',
    'case-02-dead-drop',
    'case-03-ghost-protocol',
  ],
  attachedCases: [
    { schemaName: 'case01', caseId: 'case-01-vanishing', includeAllStages: true },
    { schemaName: 'case02', caseId: 'case-02-dead-drop', includeAllStages: true },
    { schemaName: 'case03', caseId: 'case-03-ghost-protocol', includeAllStages: true },
  ],
  defaultQuery: CASE_04_DEFAULT_QUERY,
  initialDispatches: CASE_04_DISPATCHES,
  loadBaseSql: async () => {
    const mod = await import('./seed');
    return mod.CASE_04_BASE_SQL;
  },
  stages: CASE_04_STAGES,
  hints: CASE_04_HINTS,
  accusation: CASE_04_ACCUSATION,
};
