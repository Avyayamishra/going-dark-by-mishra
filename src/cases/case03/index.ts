import type { CaseDefinition } from '../../types/case';
import { CASE_03_ACCUSATION } from './accusation';
import { CASE_03_DISPATCHES } from './dispatches';
import { CASE_03_HINTS } from './hints';
import { CASE_03_STAGES } from './stages';

export const CASE_03_DEFAULT_QUERY = `SELECT
  tp.id,
  o.codename,
  tp.station_code,
  tp.city,
  tp.ping_time,
  datetime(tp.ping_time) AS utc_time,
  tp.device_serial
FROM transit_pings tp
JOIN operatives o ON o.id = tp.operative_id
ORDER BY utc_time DESC
LIMIT 20;`;

export const CASE_03_GHOST_PROTOCOL: CaseDefinition = {
  id: 'case-03-ghost-protocol',
  code: 'CASE 03',
  title: 'GHOST PROTOCOL',
  tier: 'master',
  summary:
    'A covert courier network was compromised by a mole using a cloned transit token, leaving an impossible travel gap and a missing check-in.',
  estimatedMinutes: 35,
  requiresCaseId: 'case-02-dead-drop',
  defaultQuery: CASE_03_DEFAULT_QUERY,
  initialDispatches: CASE_03_DISPATCHES,
  loadBaseSql: async () => {
    const mod = await import('./seed');
    return mod.CASE_03_BASE_SQL;
  },
  stages: CASE_03_STAGES,
  hints: CASE_03_HINTS,
  accusation: CASE_03_ACCUSATION,
};
