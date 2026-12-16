import type { CaseDefinition } from '../../types/case';
import { CASE_02_ACCUSATION } from './accusation';
import { CASE_02_DISPATCHES } from './dispatches';
import { CASE_02_HINTS } from './hints';
import { CASE_02_STAGES } from './stages';

export const CASE_02_DEFAULT_QUERY = `SELECT
  i.id,
  v.vendor_name,
  v.tax_id,
  e.name AS approved_by,
  i.amount_usd,
  i.submitted_at,
  i.status
FROM invoices i
JOIN vendors v ON v.id = i.vendor_id
JOIN employees e ON e.id = i.approved_by
ORDER BY i.submitted_at DESC
LIMIT 20;`;

export const CASE_02_DEAD_DROP: CaseDefinition = {
  id: 'case-02-dead-drop',
  code: 'CASE 02',
  title: 'DEAD DROP',
  tier: 'detective',
  summary:
    'Confidential procurement bids at Vesper Logistics are leaking before auction close while kickbacks hide in split micro-invoices.',
  estimatedMinutes: 25,
  requiresCaseId: 'case-01-vanishing',
  defaultQuery: CASE_02_DEFAULT_QUERY,
  initialDispatches: CASE_02_DISPATCHES,
  loadBaseSql: async () => {
    const mod = await import('./seed');
    return mod.CASE_02_BASE_SQL;
  },
  stages: CASE_02_STAGES,
  hints: CASE_02_HINTS,
  accusation: CASE_02_ACCUSATION,
};
