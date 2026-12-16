import type { CaseHintTopic } from '../../types/hints';

export const CASE_02_HINTS: CaseHintTopic[] = [
  {
    id: 'c02-split-invoices',
    title: 'Detect Split Micro-Invoices',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Single invoices over $5,000 trigger auto-audit. Look for an employee-vendor pair that approved many sub-$5,000 invoices whose combined total is unusually high.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'JOIN invoices to vendors and employees, GROUP BY vendor and approver, and use HAVING MAX(amount_usd) < 5000 with COUNT(*) and SUM(amount_usd).',
        highlightTables: ['invoices', 'vendors', 'employees'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Aggregate invoices by vendor and approver using GROUP BY and HAVING:',
        sqlExample: `SELECT
  v.id AS vendor_id,
  v.vendor_name,
  v.tax_id,
  e.name AS approver,
  COUNT(*) AS inv_count,
  ROUND(SUM(i.amount_usd), 2) AS total,
  MAX(i.amount_usd) AS max_inv
FROM invoices i
JOIN vendors v
  ON v.id = i.vendor_id
JOIN employees e
  ON e.id = i.approved_by
GROUP BY v.id, e.id
HAVING MAX(i.amount_usd) < 5000
   AND COUNT(*) >= 4
ORDER BY total DESC;`,
      },
    ],
  },
  {
    id: 'c02-typo-vendors',
    title: 'Audit Unverified & Typo Vendors',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Compare vendor names lacking tax registrations against legitimate carriers. A single swapped letter can slip past manual AP review.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Inspect vendors where tax_id IS NULL or risk_flag IS NOT NULL, and use CASE WHEN to tag unverified payees.',
        highlightTables: ['vendors', 'invoices'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Use LEFT JOIN and CASE WHEN to compare flagged vendors against total spend:',
        sqlExample: `SELECT
  v.id,
  v.vendor_name,
  v.tax_id,
  v.registered_city,
  CASE
    WHEN v.tax_id IS NULL THEN 'NO_TAX_ID'
    ELSE COALESCE(v.risk_flag, 'OK')
  END AS audit_tier,
  COUNT(i.id) AS inv_count,
  SUM(i.amount_usd) AS total_usd
FROM vendors v
LEFT JOIN invoices i
  ON i.vendor_id = v.id
GROUP BY v.id
ORDER BY audit_tier DESC,
         total_usd DESC;`,
      },
    ],
  },
  {
    id: 'c02-bid-timezone',
    title: 'Normalize Auction Access Clocks',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'The rival undercut BID-2026-Q4-ALPHA at 18:47 UTC. Convert mixed -05:00 and Z timestamps to UTC to see who opened the bid packet right before that.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'JOIN bid_access_logs to employees on employee_id, filter bid_code = "BID-2026-Q4-ALPHA", and sort by datetime(accessed_at).',
        highlightTables: ['bid_access_logs', 'employees'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Normalize bid access timestamps with datetime() to expose pre-auction leaks:',
        sqlExample: `SELECT
  b.id,
  e.name,
  e.role,
  b.bid_code,
  b.accessed_at,
  datetime(b.accessed_at) AS utc_at,
  b.ip_region
FROM bid_access_logs b
JOIN employees e
  ON e.id = b.employee_id
WHERE b.bid_code = 'BID-2026-Q4-ALPHA'
ORDER BY utc_at ASC;`,
      },
    ],
  },
  {
    id: 'c02-wire-payout',
    title: 'Trace Subpoenaed Wire Payouts',
    requiresStageId: 'stage-02-wire-ledger',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Now that the subpoenaed wire ledger is live, link each outgoing wire back to its shell vendor and look for a settlement memo referencing the leaked Q4 auction.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'JOIN offshore_transfers to vendors on source_vendor_id and inspect beneficiary_alias, amount_usd, settled_at, and memo.',
        highlightTables: ['offshore_transfers', 'vendors'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Correlate offshore wires with shell vendor records ordered by transfer size:',
        sqlExample: `SELECT
  t.id,
  v.vendor_name,
  t.beneficiary_alias,
  t.amount_usd,
  t.settled_at,
  t.memo
FROM offshore_transfers t
JOIN vendors v
  ON v.id = t.source_vendor_id
WHERE v.tax_id IS NULL
   OR v.risk_flag IN ('UNVERIFIED', 'REVIEW')
ORDER BY t.amount_usd DESC;`,
      },
    ],
  },
];
