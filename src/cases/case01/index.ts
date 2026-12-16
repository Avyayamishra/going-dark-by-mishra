import type { CaseDefinition } from '../../types/case';
import { CASE_01_ACCUSATION } from './accusation';
import { CASE_01_DISPATCHES } from './dispatches';
import { CASE_01_HINTS } from './hints';
import { CASE_01_STAGES } from './stages';

export const CASE_01_DEFAULT_QUERY = `SELECT
  a.id,
  p.full_name,
  TRIM(p.department) AS department,
  a.zone,
  a.entry_time,
  a.exit_time,
  a.terminal_note
FROM access_events a
LEFT JOIN personnel p ON p.id = a.person_id
ORDER BY datetime(a.entry_time) ASC
LIMIT 20;`;

export const CASE_01_VANISHING: CaseDefinition = {
  id: 'case-01-vanishing',
  code: 'CASE 01',
  title: 'THE VANISHING',
  tier: 'rookie',
  summary:
    'Senior archivist Clara Lin vanished after a late-night data exfiltration from Meridian Vault Sector 4.',
  estimatedMinutes: 15,
  defaultQuery: CASE_01_DEFAULT_QUERY,
  initialDispatches: CASE_01_DISPATCHES,
  loadBaseSql: async () => {
    const mod = await import('./seed');
    return mod.CASE_01_BASE_SQL;
  },
  stages: CASE_01_STAGES,
  hints: CASE_01_HINTS,
  accusation: CASE_01_ACCUSATION,
};
