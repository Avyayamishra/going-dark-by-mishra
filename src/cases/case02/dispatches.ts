import type { CaseDispatch } from '../../types/case';

export const CASE_02_DISPATCHES: CaseDispatch[] = [
  {
    id: 'disp-201',
    sender: 'Elena Vance',
    senderRole: 'Vesper Internal Audit',
    subject: 'Intake Brief: Closed-Auction Leaks & Split-Invoice Kickbacks',
    timestamp: '08:15 UTC',
    priority: 'urgent',
    excerpt:
      'A rival broker undercut BID-2026-Q4-ALPHA at 18:47 UTC, thirteen minutes before auction close.',
    body: [
      'Vesper Logistics lost three closed freight auctions in a row by less than 0.4%. On BID-2026-Q4-ALPHA (closing 2026-11-18 at 19:00 UTC), a rival broker filed an amended winning bid at 18:47 UTC—suggesting someone inside Vesper leaked the sealed floor price.',
      'Finance suspects kickbacks are disguised as split micro-invoices kept strictly under the $5,000 automatic audit threshold. Cross-reference employees, vendors, invoices, and bid_access_logs to expose the look-alike shell vendor, identify the insider who accessed the bid packet, and pin the corroborating evidence.',
    ].join('\n\n'),
    attachmentLabel: 'vesper_procurement_q4.sqlite',
  },
  {
    id: 'disp-202',
    sender: 'Tip Line // Encrypted',
    senderRole: 'Anonymous Accounts Payable Contact',
    subject: 'Informant Tip: Look-Alike Vendor Names & Chicago VPN Clock Skew',
    timestamp: '08:42 UTC',
    priority: 'standard',
    excerpt:
      'Someone slipped a misspelled shell vendor with a NULL tax_id past AP, and Chicago VPN logs stamp -05:00 local time.',
    body: [
      'Don’t trust vendor names at a glance—one shell entity mimics a top legitimate carrier with a double letter and swapped vowels, and carries a NULL tax_id. Watch NULL risk_flag values too so WHERE clauses don’t drop rows.',
      'Also check timezone offsets in bid_access_logs: Chicago VPN sessions log -05:00 local time while New York and Rotterdam gateways log UTC (Z). Normalize with datetime() before checking who opened BID-2026-Q4-ALPHA right before 18:47 UTC.',
    ].join('\n\n'),
    attachmentLabel: 'ap_tip_02.txt',
  },
];
