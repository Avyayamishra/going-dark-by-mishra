import type { CaseHintTopic } from '../../types/hints';

export const CASE_04_HINTS: CaseHintTopic[] = [
  {
    id: 'c04-recurring-roster',
    title: 'Find the Recurring Figure Across Cases 01–03',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'One Bureau-cleared consultant appears in the personnel, employee, and operative rosters of all three prior cases—innocent of each standalone crime, yet always in the room.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Combine names from case01.personnel (full_name), case02.employees (name), and case03.operatives (real_name) using UNION ALL, then GROUP BY name HAVING COUNT(DISTINCT source_case) = 3.',
        highlightTables: ['bureau_dossiers', 'case01.personnel', 'case02.employees', 'case03.operatives'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Use a CTE with UNION ALL across the three attached schemas to spot any person present in every archive:',
        sqlExample: `WITH all_rosters AS (
  SELECT full_name AS person_name, 'case01' AS src FROM case01.personnel
  UNION ALL
  SELECT name AS person_name, 'case02' AS src FROM case02.employees
  UNION ALL
  SELECT real_name AS person_name, 'case03' AS src FROM case03.operatives
)
SELECT person_name, COUNT(DISTINCT src) AS cases_seen
FROM all_rosters
GROUP BY person_name
HAVING COUNT(DISTINCT src) >= 2;`,
      },
    ],
  },
  {
    id: 'c04-burner-normalization',
    title: 'Normalize the Recurring Burner Across Four Databases',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'A single burner line surfaces across Case 01 call logs, Case 02 offshore memos, Case 03 comms metadata, and the main burner registry—disguised with dashes, dots, parentheses, and country prefixes.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Normalize main.burner_registry.line_number, case01.call_logs.receiver_handle, and case03.comms_metadata.receiver_serial by stripping +, -, ., (, ), spaces, and comparing the trailing 10 digits.',
        highlightTables: ['burner_registry', 'case01.call_logs', 'case03.comms_metadata', 'case02.offshore_transfers'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Nest REPLACE() calls (and SUBSTR(..., -10)) to match formatted phone strings across main and attached cases:',
        sqlExample: `WITH reg AS (
  SELECT
    line_number,
    billed_account_code,
    SUBSTR(
      REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(line_number, '+', ''), '-', ''), '.', ''), '(', ''), ')', ''), ' ', ''),
      -10
    ) AS norm10
  FROM burner_registry
)
SELECT r.line_number, r.billed_account_code, c1.receiver_handle AS c1_handle, c3.receiver_serial AS c3_handle
FROM reg r
JOIN case01.call_logs c1
  ON SUBSTR(REPLACE(REPLACE(c1.receiver_handle, '+', ''), '-', ''), -10) = r.norm10
JOIN case03.comms_metadata c3
  ON SUBSTR(c3.receiver_serial, -10) = r.norm10;`,
      },
    ],
  },
  {
    id: 'c04-shell-company-link',
    title: 'Follow the Recurring Shell Company to the Signatory',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Trace the Zurich holding company whose messy name variations appear across Cases 01–03 back to the Bureau’s syndicate accounts and executive dossiers.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Join main.syndicate_accounts to main.bureau_dossiers on signatory_clearance = clearance_code, and cross-check main.burner_registry on billed_account_code = account_code. Isolating the syndicate account unlocks the Blackbox vault.',
        highlightTables: ['syndicate_accounts', 'bureau_dossiers', 'burner_registry'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Cross-reference main.syndicate_accounts with main.bureau_dossiers and Case 02 offshore_transfers:',
        sqlExample: `SELECT
  sa.account_code,
  sa.entity_name,
  sa.signatory_clearance,
  bd.full_name,
  ot.beneficiary_alias,
  ot.memo
FROM syndicate_accounts sa
JOIN bureau_dossiers bd ON bd.clearance_code = sa.signatory_clearance
JOIN case02.offshore_transfers ot
  ON LOWER(ot.memo) LIKE '%' || LOWER(SUBSTR(sa.entity_name, 1, 15)) || '%';`,
      },
    ],
  },
  {
    id: 'c04-blackbox-directive',
    title: 'Verify the Authentic Blackbox Purge Directive',
    requiresStageId: 'stage-04-blackbox',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'One recovered directive is a forged decoy meant to blame an innocent executive. Validate cryptographic authorization before trusting any kill-switch order.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Filter blackbox_directives where auth_signature LIKE \'SIG-VERIFIED-%\' and join author_clearance to bureau_dossiers.clearance_code to confirm who authorized the archive blackout.',
        highlightTables: ['blackbox_directives', 'bureau_dossiers'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Join blackbox_directives to bureau_dossiers while filtering out revoked signatures:',
        sqlExample: `SELECT
  d.directive_code,
  d.author_clearance,
  b.full_name,
  d.target_operation,
  d.auth_signature,
  d.payload_summary
FROM blackbox_directives d
JOIN bureau_dossiers b ON b.clearance_code = d.author_clearance
WHERE d.auth_signature LIKE 'SIG-VERIFIED-%'
ORDER BY d.issued_at DESC;`,
      },
    ],
  },
];
