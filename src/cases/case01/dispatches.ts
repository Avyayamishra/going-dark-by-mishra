import type { CaseDispatch } from '../../types/case';

export const CASE_01_DISPATCHES: CaseDispatch[] = [
  {
    id: 'disp-101',
    sender: 'Det. Priya Nair',
    senderRole: 'Homicide & Missing Persons',
    subject: 'Intake Brief: Night-Shift Exfiltration at Meridian Vaults',
    timestamp: '02:14 UTC',
    priority: 'urgent',
    excerpt:
      'Senior archivist Clara Lin vanished from Vault Sector 4 after the 23:40 UTC camera blackout.',
    body: [
      'Senior archivist Clara Lin badged into Vault Sector 4 at 21:08 UTC and never exited. At 23:40 UTC, Floor 4 cameras looped static for eleven minutes while a restricted archive drive was pulled from Cold Storage.',
      'We mirrored the Meridian Vaults SQLite archive (personnel, access_events, call_logs). Inspect who entered Vault Sector 4 around 23:30–00:30 UTC, trace who triggered a manual keypad override without logging an exit, and identify which burner handset coordinated the extraction. Pin your corroborating evidence rows before filing an accusation.',
    ].join('\n\n'),
    attachmentLabel: 'meridian_vaults_mirror.sqlite',
  },
  {
    id: 'disp-102',
    sender: 'Informant // "Rook"',
    senderRole: 'Encrypted Tip Line',
    subject: 'Field Tip: Terminal Clock Skew & Sloppy HR Records',
    timestamp: '02:48 UTC',
    priority: 'standard',
    excerpt:
      'Watch out for local -05:00 timestamps on Vault Sector 4 keypads, NULL exits, and trailing spaces in HR.',
    body: [
      'Two quirks before you waste time chasing ghosts in Meridian’s database: the Vault Sector 4 and service-door override keypads log in local -05:00 time while the rest of the building logs UTC (Z).',
      'HR also imported personnel with sloppy casing and trailing spaces in department and alias fields, and missing badge exits show up as NULL. Filter with TRIM(), LOWER(), and IS NULL—and watch for unregistered SIM calls in call_logs.',
    ].join('\n\n'),
    attachmentLabel: 'rook_tip_01.txt',
  },
];
