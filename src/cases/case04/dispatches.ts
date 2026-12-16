import type { CaseDispatch } from '../../types/case';

export const CASE_04_DISPATCHES: CaseDispatch[] = [
  {
    id: 'disp-401',
    sender: 'Director Mishra',
    senderRole: 'Bureau Special Investigations',
    subject: 'URGENT // CASE 04: GOING DARK — Cross-Case Syndicate Convergence',
    timestamp: '04:50 UTC',
    priority: 'urgent',
    excerpt:
      'Cases 01, 02, and 03 were not isolated crimes. All three archives are now mounted alongside Bureau Oversight dossiers to expose the mastermind.',
    body: [
      'Your closures on Vault Sector 4, Meridian Freight, and Ghost Protocol exposed an uncomfortable pattern: all three operations share a common funding shell, a single recurring burner line, and one Bureau-cleared liaison who sat quietly on the margins of every file.',
      'We have mounted all three prior case databases (case01, case02, case03) into this terminal alongside Bureau Oversight records in main. Uncover the common handler, link the shell account and burner across all three archives, and stop the 06:00 UTC blackout.',
    ].join('\n\n'),
    attachmentLabel: 'meta_campaign_4db.sqlite',
  },
  {
    id: 'disp-402',
    sender: 'Informant // "Zero"',
    senderRole: 'Encrypted Tip Line',
    subject: 'Informant Tip: Cross-Database Syntax & Burner Formatting Drift',
    timestamp: '05:02 UTC',
    priority: 'standard',
    excerpt:
      'Query prior archives using case01.table_name, case02.table_name, and case03.table_name—and strip punctuation from burner numbers before joining.',
    body: [
      'Your terminal now has four live SQLite namespaces: main plus case01, case02, and case03. Prefix attached tables directly in FROM or JOIN clauses—for example, case01.call_logs or case02.offshore_transfers.',
      'Fair warning: the recurring burner line was logged in four different formats (+1-555-..., 555.019...., (555) ..., and raw digits). Strip hyphens, dots, parentheses, and spaces with nested REPLACE() calls, and scan for a peripheral figure appearing across all three rosters.',
    ].join('\n\n'),
  },
];
