import type { CaseAccusationConfig } from '../../types/accusation';

export const CASE_02_ACCUSATION: CaseAccusationConfig = {
  caseId: 'case-02-dead-drop',
  caseCode: 'CASE 02',
  caseTitle: 'DEAD DROP',
  salt: 'going-dark::case-02::vesper-logistics::v2',
  suspects: [
    {
      id: 'emp-202',
      label: 'Tomas Lindqvist',
      subtitle: 'VP Supply Chain · Chicago',
    },
    {
      id: 'emp-204',
      label: 'Gideon Park',
      subtitle: 'Auction Compliance Lead · Chicago',
    },
    {
      id: 'emp-205',
      label: 'Nadia Okafor',
      subtitle: 'Senior Procurement Analyst · Chicago',
    },
    {
      id: 'emp-206',
      label: 'Maya Chen',
      subtitle: 'Fleet Operations Manager · Seattle',
    },
    {
      id: 'emp-209',
      label: 'Henrik Solberg',
      subtitle: 'Regional Broker Liaison · Rotterdam',
    },
  ],
  motives: [
    {
      id: 'motive-bid-kickbacks',
      label: 'Auction Bid Leaks for Shell-Vendor Kickbacks',
      subtitle: 'Selling confidential Q4 bid floors to a rival broker in exchange for laundered vendor payouts',
    },
    {
      id: 'motive-fleet-overbilling',
      label: 'Seattle Fleet Maintenance Overbilling',
      subtitle: 'Padding regional repair invoices to cover unauthorized depot expenses',
    },
    {
      id: 'motive-rotterdam-tariff',
      label: 'Port Customs Tariff Evasion',
      subtitle: 'Skimming bonded maritime fees across Rotterdam broker accounts',
    },
    {
      id: 'motive-executive-sabotage',
      label: 'Executive Bonus Manipulation',
      subtitle: 'Inflating Q4 logistics costs to force a supply-chain restructuring',
    },
  ],
  methods: [
    {
      id: 'method-split-invoices-shell',
      label: 'Sub-$5k Split Invoices to Typo Shell Vendor & Proxy Bid Leak',
      subtitle: 'Approved 9 micro-invoices under $5,000 to look-alike shell "Northstarr Frieght" and accessed BID-2026-Q4-ALPHA via US-IL-PROXY 9 minutes before the rival undercut',
    },
    {
      id: 'method-bulk-carrier-rebate',
      label: 'Bulk Carrier Over-Invoicing',
      subtitle: 'Approved oversized >$20,000 invoices to Continental Rail Group for off-book rebates',
    },
    {
      id: 'method-compliance-override',
      label: 'Compliance Audit Credential Sharing',
      subtitle: 'Exported sealed bid sheets during routine morning compliance reviews',
    },
    {
      id: 'method-rotterdam-gateway',
      label: 'Post-Close Rotterdam Gateway Replay',
      subtitle: 'Altered auction timestamps through the Rotterdam corporate VPN after 19:00 UTC',
    },
  ],
  minEvidenceCards: 2,
  solutionHash:
    'c0225782b08533a3dce36c6a11794e19f749d5201a2741a55ac0b5376086ee63',
  requiredEvidenceHashes: [
    '2de03984c4eca186f754f8f19c05dd05a3cacc8704c65ea72b27d2472d5e6975',
    '5141d7492f55d8beebeb7fe32fa63758d27fdc77e86165a036dded756b30c710',
    '56d4efebaa5bb642c21daec347aa612b254c258e420a90af01da8d9e64453f1c',
  ],
  requiredEvidenceMatches: 2,
  debrief: {
    headline: 'Shell-Vendor Kickbacks & Pre-Auction Bid Leak',
    summary:
      'Grouping Vesper Logistics’ invoices by vendor and approver uncovered a textbook structuring scheme run by Senior Procurement Analyst Nadia Okafor. Every single payment she approved to look-alike shell vendor "Northstarr Frieght" (NULL tax_id, registered in Wilmington) stayed carefully below the $5,000 audit ceiling—nine split micro-invoices totaling $41,850, backed by four additional sub-$5,000 approvals to "Apex Cargo  LLC".\n\nNormalizing bid_access_logs into UTC broke the timeline wide open: while VP Tomas Lindqvist only opened BID-2026-Q4-ALPHA after the 19:00 UTC close (14:20-05:00 = 19:20 UTC), Okafor pulled the bid packet at 13:38:15-05:00 (18:38:15 UTC) over US-IL-PROXY—just nine minutes before the rival broker’s winning undercut. Subpoenaed wire #804 confirmed $38,500 routed from Northstarr Frieght to alias "NO-CHI-05" under memo "Q4-ALPHA-REBATE".',
    keyFindings: [
      'Vendor #308 ("Northstarr Frieght") mimicked legitimate carrier "Northstar Freight" with a NULL tax_id and received 9 split invoices under $5,000 totaling $41,850—all approved by Nadia Okafor.',
      'Bid log #614 recorded Okafor accessing BID-2026-Q4-ALPHA at 13:38:15-05:00 (18:38:15 UTC) from US-IL-PROXY, 9 minutes before the 18:47 UTC rival undercut.',
      'Subpoenaed transfer #804 wired $38,500 from Northstarr Frieght to beneficiary alias NO-CHI-05 with memo Q4-ALPHA-REBATE two hours after auction close.',
      'Red herrings Tomas Lindqvist (post-close access) and Maya Chen (legitimate Northstar Freight invoices) cleared completely under timezone and vendor-ID verification.',
    ],
  },
};
