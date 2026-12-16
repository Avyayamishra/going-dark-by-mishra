import type { CaseDispatch } from '../../types/case';

export const CASE_03_DISPATCHES: CaseDispatch[] = [
  {
    id: 'disp-301',
    sender: 'Director M. Sterling',
    senderRole: 'Ghost Protocol Control',
    subject: 'Flash Priority: Courier Network Compromised (OP-NIGHTGLASS)',
    timestamp: '04:05 UTC',
    priority: 'urgent',
    excerpt:
      'An operative fabricated an alibi with a cloned transit token, skipped post-op check-in, and exfiltrated our courier ledger.',
    body: [
      'Ghost Protocol suffered a fatal breach last night across our Central European courier corridor. An insider cloned a transit token to stage a cover alibi, failed to file a mandatory post-op check-in, and pushed a 64 KB burst to an external handler.',
      'We mirrored five tables (operatives, transit_pings, mission_assignments, checkin_reports, comms_metadata). Identify the missing check-in, expose the impossible travel-time window, and isolate the cloned device_serial to trip our Alpine relay capture.',
    ].join('\n\n'),
    attachmentLabel: 'ghost_protocol_mirror.sqlite',
  },
  {
    id: 'disp-302',
    sender: 'Informant // "Rook"',
    senderRole: 'Encrypted Tip Line',
    subject: 'Field Tip: Timezone Traps & Unverified Check-Ins',
    timestamp: '04:31 UTC',
    priority: 'standard',
    excerpt:
      'Normalize mixed +01:00/+02:00/+03:00/Z station clocks with datetime(), and don’t confuse NULL verified_by with a missing check-in.',
    body: [
      'Watch out for two traps in the courier logs: station relays stamp local offsets (+01:00, +02:00, +03:00, -05:00, and Z). One Eastern Corridor courier looks like an impossible jump until you normalize ping_time with SQLite datetime().',
      'Also note that several completely innocent operatives have NULL in checkin_reports.verified_by because night control was backlogged—use an anti-join against mission_assignments to find who truly skipped filing a report.',
    ].join('\n\n'),
    attachmentLabel: 'rook_tip_03.txt',
  },
];
