import type { CaseAccusationConfig } from '../../types/accusation';

export const CASE_03_ACCUSATION: CaseAccusationConfig = {
  caseId: 'case-03-ghost-protocol',
  caseCode: 'CASE 03',
  caseTitle: 'GHOST PROTOCOL',
  salt: 'going-dark::case-03::ghost-protocol::v1',
  suspects: [
    {
      id: 'op-301',
      label: 'Irena Novak',
      subtitle: 'Codename: FALCON · Courier Ops',
    },
    {
      id: 'op-302',
      label: 'Mateo Silva',
      subtitle: 'Codename: SPECTER · Courier Ops',
    },
    {
      id: 'op-303',
      label: 'Hannah Kessler',
      subtitle: 'Codename: VULCAN · Alpine Logistics',
    },
    {
      id: 'op-304',
      label: 'Soren Halvorsen',
      subtitle: 'Codename: KESTREL · Courier Ops',
    },
    {
      id: 'op-306',
      label: 'Tariq Mansour',
      subtitle: 'Codename: ORION · Eastern Corridor',
    },
  ],
  motives: [
    {
      id: 'motive-prague-defection',
      label: 'Prague Dossier Defection',
      subtitle: 'Sold Prague safehouse rosters while exploiting unverified night check-in backlogs',
    },
    {
      id: 'motive-courier-ledger-sale',
      label: 'Paid Sale of Ghost Protocol Courier Ledger',
      subtitle: 'Exfiltrated the Central European courier ledger to EXT-HANDLER-07 for an offshore wire settlement',
    },
    {
      id: 'motive-alpine-sabotage',
      label: 'Alpine Relay Infrastructure Sabotage',
      subtitle: 'Compromised Zurich relay nodes to force operational control to western stations',
    },
    {
      id: 'motive-eastern-double-agent',
      label: 'Istanbul-Vienna Double-Agent Extraction',
      subtitle: 'Leaked Eastern Corridor transit schedules during cross-border rail transfers',
    },
  ],
  methods: [
    {
      id: 'method-unverified-checkin-drop',
      label: 'Unverified Check-In Dead Drop',
      subtitle: 'Used a NULL verified_by status in Prague to mask an unauthorized border crossing',
    },
    {
      id: 'method-cloned-token-relay',
      label: 'Cloned Zurich Transit Token & Alpine Relay Burst',
      subtitle: 'Skipped OP-NIGHTGLASS check-in, staged an impossible 12-minute Vienna-to-Zurich ping via cloned serial DEV-CLN-991, and pushed a 64 KB ledger burst over NODE-ALPINE-09',
    },
    {
      id: 'method-atlantic-couriering',
      label: 'Transatlantic Pouch Exfiltration',
      subtitle: 'Carried physical courier cipher sheets from Paris to New York outside relay coverage',
    },
    {
      id: 'method-timezone-spoof-istanbul',
      label: 'Eastern Corridor Clock Spoofing',
      subtitle: 'Manipulated +03:00 Istanbul transit logs to disguise a covert meeting in Vienna',
    },
  ],
  minEvidenceCards: 3,
  solutionHash:
    '9c5d28597a08097f4566b7d2aa07079975ce77d02be815454fadbabbc4e6faf2',
  requiredEvidenceHashes: [
    '3f3e4c7c363d615e2626b86f219d1cf601d81298470b5de0fa9710ef3f6e00cf',
    '8b4ea59a2c1131af9568bab17c1da36c01309ea0145f541251d547559d88f1f0',
    'c14aa473c5a8b2d600fc7851229c285a168796fa08b04ce827e87eb5978933bb',
    '81ee1986435ff0c5d76e1f58319e691dc3f85d6fd5a3e29c6be0eeb1a5e07063',
  ],
  requiredEvidenceMatches: 3,
  debrief: {
    headline: 'Ghost Protocol Mole Unmasked via Impossible Travel & Anti-Join',
    summary:
      'Combining an anti-join on mission assignments with UTC-normalized window analysis exposed Courier Ops veteran Soren Halvorsen (codename KESTREL) as the Ghost Protocol mole. While innocent couriers like FALCON had merely awaited night-desk sign-off (verified_by IS NULL), KESTREL was the sole operative who never submitted a check-in report for assignment #407 (OP-NIGHTGLASS).\n\nNormalizing mixed European timezone offsets with datetime() cleared ORION’s apparent Istanbul-to-Vienna jump (actually 3.5 hours apart) and isolated KESTREL’s impossible 12-minute gap: ping #1041 in Vienna at 22:14+01:00 (21:14 UTC) followed by ping #1042 in Zurich at 21:26 UTC on cloned token DEV-CLN-991. Three minutes later, DEV-CLN-991 transmitted 64,820 bytes to EXT-HANDLER-07 over NODE-ALPINE-09—corroborated by verified intercept #906 (checksum SHA-OK-991A), while the forged FALCON frame failed checksum validation.',
    keyFindings: [
      'Anti-join between mission_assignments and checkin_reports isolated assignment #407 (OP-NIGHTGLASS, KESTREL) as the single unfiled post-op check-in.',
      'LAG() over datetime(ping_time) exposed an impossible 12-minute Vienna-to-Zurich jump at ping #1042 (2026-11-22T21:26:00Z) using cloned serial DEV-CLN-991.',
      'Comms burst #711 linked DEV-CLN-991 to external recipient EXT-HANDLER-07 (64,820 bytes) over NODE-ALPINE-09 at 21:29:18Z.',
      'Authentic intercept #906 (SHA-OK-991A) confirmed the courier ledger sale, exposing the CHK-INVALID-DECOY frame against FALCON as a planted diversion.',
    ],
  },
};
