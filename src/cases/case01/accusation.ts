import type { CaseAccusationConfig } from '../../types/accusation';

export const CASE_01_ACCUSATION: CaseAccusationConfig = {
  caseId: 'case-01-vanishing',
  caseCode: 'CASE 01',
  caseTitle: 'THE VANISHING',
  salt: 'going-dark::case-01::meridian-vaults::v2',
  suspects: [
    {
      id: 'pers-101',
      label: 'Elena Rostova',
      subtitle: 'Archives · Alias: Vesper',
    },
    {
      id: 'pers-102',
      label: 'Marcus Vance',
      subtitle: 'Security · Alias: Nighthawk',
    },
    {
      id: 'pers-103',
      label: 'Dr. Aris Thorne',
      subtitle: 'Compliance · Alias: Ledger',
    },
    {
      id: 'pers-104',
      label: 'Julian Mercer',
      subtitle: 'Facilities · Alias: Dockside',
    },
    {
      id: 'pers-107',
      label: 'Devon Brooks',
      subtitle: 'HVAC Contractor · Alias: Coil',
    },
  ],
  motives: [
    {
      id: 'motive-audit-coverup',
      label: 'Compliance Tape Tampering',
      subtitle: 'Destroying backup media in Server Room B ahead of an audit review',
    },
    {
      id: 'motive-vault-exfil',
      label: 'Paid Vault Sector 4 Data Exfiltration',
      subtitle: 'Stealing a restricted archive drive for an external broker and silencing a witness',
    },
    {
      id: 'motive-hvac-theft',
      label: 'After-Hours Hardware Theft',
      subtitle: 'Opportunistic equipment theft during scheduled HVAC maintenance',
    },
    {
      id: 'motive-archive-rivalry',
      label: 'Internal Archive Ledger Sabotage',
      subtitle: 'Concealing catalog discrepancies between cold-storage shifts',
    },
  ],
  methods: [
    {
      id: 'method-server-wipe',
      label: 'Server Room B Backup Purge',
      subtitle: 'Used a scheduled tape rotation to erase badge and DVR records',
    },
    {
      id: 'method-override-burner',
      label: 'Manual Vault Override & Burner Relay Extraction',
      subtitle: 'Looped Floor 4 cameras, overrode Vault Sector 4 on a -05:00 keypad, and exited via East Loading Bay using burner BRN-7741',
    },
    {
      id: 'method-cloned-badge',
      label: 'Cloned Archivist Badge Swipe',
      subtitle: 'Reused Clara Lin’s credentials to stage an early exit from Corridor A',
    },
    {
      id: 'method-compactor-drop',
      label: 'Loading Bay Compactor Concealment',
      subtitle: 'Used midnight compactor lockup to smuggle drives past perimeter guards',
    },
  ],
  minEvidenceCards: 2,
  solutionHash:
    '55d276327c65fad8fe5d116dbc0c6cbf26c10e121c00cfb32f69e23a865fdb20',
  requiredEvidenceHashes: [
    'c0f095ba9d3af3507cc48bc1c977f034a41c832898e414e6bf77c917e903d234',
    '667e9665a8c11b08c5e4fc07232e0f1dc0c54aaae55795d318d2991f4fa2f3b5',
    'ffed2623942ebbac9f138b27b3bc74e8fc0e71ccc7fc595a7f1e30ed6b1c4d36',
  ],
  requiredEvidenceMatches: 2,
  debrief: {
    headline: 'Inside Exfiltration at Vault Sector 4',
    summary:
      'Normalizing Meridian Vaults’ mixed timezone timestamps exposed how Security officer Marcus Vance concealed his entry into Vault Sector 4. While the rest of the annex logged UTC, the Vault Sector 4 keypad recorded his manual override as 18:38:47-05:00—precisely 23:38:47 UTC, fifty-five seconds after he dialed burner handle BRN-7741 from Sector 4E.\n\nMatching whitespace-padded personnel aliases against the decrypted handset relay sealed the motive: under the handle "nighthawk", Vance confirmed the drive swap to external buyer "broker_zero", locked down the chamber after Clara Lin witnessed the breach, and slipped out through the East Loading Bay service door on a second manual override at 00:16:09 UTC.',
    keyFindings: [
      'Event #402 logged badge MRD-4409 (Marcus Vance) manually overriding Vault Sector 4 at 18:38:47-05:00 (23:38:47 UTC) with a NULL exit_time and embedded relay token BRN-7741.',
      'Call #901 tied Vance directly to burner handle BRN-7741 for 31 seconds at 23:37:52 UTC—immediately preceding the vault breach.',
      'Decrypted relay message #704 from "nighthawk" (normalized alias for Marcus Vance) confirmed the drive extraction and lockdown to "broker_zero".',
      'Red herrings Elena Rostova, Dr. Aris Thorne, Julian Mercer, and Devon Brooks all held verified exit timestamps and innocent operational explanations.',
    ],
  },
};
