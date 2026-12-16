import type { CaseAccusationConfig } from '../../types/accusation';

export const CASE_04_ACCUSATION: CaseAccusationConfig = {
  caseId: 'case-04-going-dark',
  caseCode: 'CASE 04',
  caseTitle: 'GOING DARK',
  salt: 'going-dark::case-04::going-dark-finale::v1',
  suspects: [
    {
      id: 'suspect-caldwell',
      label: 'Arthur Caldwell',
      subtitle: 'Executive Logistics Liaison · Clearance OVR-AC-01',
    },
    {
      id: 'suspect-thorne',
      label: 'Dr. Aris Thorne',
      subtitle: 'Archival Compliance Auditor · Clearance OVR-AT-02',
    },
    {
      id: 'suspect-dubois',
      label: 'Claire Dubois',
      subtitle: 'Senior Legal Counsel · Clearance OVR-CD-03',
    },
    {
      id: 'suspect-kessler',
      label: 'Hannah Kessler',
      subtitle: 'Alpine Logistics Coordinator · Clearance OVR-HK-05',
    },
    {
      id: 'suspect-halden',
      label: 'Victor Halden',
      subtitle: 'External Compliance & Infrastructure Liaison · Clearance OVR-VH-09',
    },
  ],
  motives: [
    {
      id: 'motive-corporate-takeover',
      label: 'Hostile Acquisition of Meridian Freight Group',
      subtitle: 'Manipulated Chicago auction pricing to force a distressed logistics buyout',
    },
    {
      id: 'motive-archive-blackout',
      label: 'Orchestrate a Syndicate-Wide Evidence Blackout',
      subtitle: 'Erase Bureau archival, procurement, and courier records linking Kestrel Meridian Holdings AG before the 06:00 UTC oversight audit',
    },
    {
      id: 'motive-rival-intelligence',
      label: 'Foreign Counter-Intelligence Defection',
      subtitle: 'Traded European courier station rosters for diplomatic asylum in Vienna',
    },
    {
      id: 'motive-personal-debt',
      label: 'Conceal Personal Embezzlement Across Field Desks',
      subtitle: 'Diverted routine vault maintenance budgets to cover private trading losses',
    },
  ],
  methods: [
    {
      id: 'method-insider-wire-spoof',
      label: 'Direct Treasury Wire Forgery',
      subtitle: 'Forged executive clearing approvals in New York to siphon custodial freight reserves',
    },
    {
      id: 'method-physical-courier-ring',
      label: 'Unregistered Diplomatic Pouch Network',
      subtitle: 'Smuggled unencrypted backup drives out of East Coast vaults using fake courier pouches',
    },
    {
      id: 'method-cross-case-syndicate',
      label: 'Cross-Division Shell Clearing & Unified Burner Command',
      subtitle: 'Leveraged Bureau oversight clearance OVR-VH-09 across all three divisions, funded operations via Kestrel Meridian Holdings AG (KMH-ZRH-009), coordinated handlers on burner 555-019-4821, and issued directive BLK-GOING-DARK-01',
    },
    {
      id: 'method-server-firmware-backdoor',
      label: 'Automated Server Room B Firmware Implant',
      subtitle: 'Planted a timed UPS wipe script to destroy badge logs across all Bureau stations',
    },
  ],
  minEvidenceCards: 3,
  solutionHash:
    'ed1e92f6a0fd82af95802071829312ba4ce9ca777b9d6d7f49e0b8b0c1df1a7b',
  requiredEvidenceHashes: [
    '60fa70dc0934400f9ee055d84efc024b5e400f4a8234121a182aa989d8710a51',
    '39c0e1e285c60e75111fbc365e061e28fef03c1a7e3bce60c63c16533547bb2f',
    '166af8bb55016e56cd8c68446dc8ffae448d966a5a5103c6f1846923790874e7',
    '783227657f7901637af097ee24fa84e3b1ef2743d81e582b6bba7b9a219e7958',
    '53759a895db757481127712ca4fcb607af9be6809cc99f1b6ffecb117931570d',
  ],
  requiredEvidenceMatches: 3,
  debrief: {
    headline: 'Syndicate Mastermind Exposed — Bureau Archive Blackout Aborted',
    summary:
      'Correlating all four SQLite archives exposed External Compliance & Infrastructure Liaison Victor Halden (clearance OVR-VH-09) as the hidden architect behind Cases 01, 02, and 03. Positioned on the margins of every division as a cleared consultant—halden_audit in Vault Sector 4, External Audit Liaison in Chicago, and codename ARCHITECT in Zurich—Halden stayed completely clear of each standalone crime while directing the entire chain.\n\nNormalizing punctuation across four databases unified the recurring burner line 555-019-4821 (+1-555-019-4821 in Case 01, 555.019.4821 in Case 02, 15550194821 in Case 03, and (555) 019-4821 in main.burner_registry) directly to Zurich clearing shell Kestrel Meridian Holdings AG (KMH-ZRH-009), signed by OVR-VH-09. Unsealing main.blackbox_directives revealed authentic directive BLK-GOING-DARK-01 (SIG-VERIFIED-VH09) ordering the 06:00 UTC archive purge—exposing the revoked OVR-AC-01 decoy and dismantling the syndicate in time.',
    keyFindings: [
      'Cross-database UNION ALL across case01.personnel, case02.employees, and case03.operatives isolated Victor Halden as the sole cleared liaison present in all three operations.',
      'Normalizing phone punctuation unified burner 555-019-4821 across Case 01 call logs, Case 02 offshore transfer #811 (VH-09-ZURICH), Case 03 comms #729 / intercept #911 (DEV-ARC-009), and main.burner_registry #722.',
      'main.syndicate_accounts linked Kestrel Meridian Holdings AG (KMH-ZRH-009, $418,500 cleared) directly to Halden’s Bureau oversight clearance OVR-VH-09.',
      'Unsealing main.blackbox_directives exposed authentic kill-switch directive BLK-GOING-DARK-01 (SIG-VERIFIED-VH09) while ruling out forged decoy BLK-DECOY-04 (SIG-MISMATCH-REVOKED).',
    ],
  },
};
