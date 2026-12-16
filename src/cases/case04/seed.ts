/**
 * Deterministic SQLite seed for Case 04 // GOING DARK (Finale Meta-Case).
 * 76 base rows in `main` across bureau_dossiers (24), syndicate_accounts (28),
 * and burner_registry (24), designed to be queried alongside attached prior-case
 * archives (`case01`, `case02`, `case03`).
 * Embeds messy phone-number formatting across databases, near-duplicate holding
 * company names, and Bureau-cleared oversight red herrings.
 */
export const CASE_04_BASE_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE bureau_dossiers (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  clearance_code TEXT NOT NULL UNIQUE,
  oversight_role TEXT NOT NULL,
  assigned_desk TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE syndicate_accounts (
  id INTEGER PRIMARY KEY,
  entity_name TEXT NOT NULL,
  account_code TEXT NOT NULL UNIQUE,
  jurisdiction TEXT NOT NULL,
  signatory_clearance TEXT,
  total_cleared_usd REAL NOT NULL,
  last_activity TEXT NOT NULL,
  FOREIGN KEY (signatory_clearance) REFERENCES bureau_dossiers(clearance_code)
);

CREATE TABLE burner_registry (
  id INTEGER PRIMARY KEY,
  line_number TEXT NOT NULL,
  carrier_region TEXT NOT NULL,
  billed_account_code TEXT NOT NULL,
  activated_at TEXT NOT NULL,
  deactivated_at TEXT,
  FOREIGN KEY (billed_account_code) REFERENCES syndicate_accounts(account_code)
);

INSERT INTO bureau_dossiers (id, full_name, clearance_code, oversight_role, assigned_desk, status) VALUES
  (501, 'Arthur Caldwell', 'OVR-AC-01', 'Executive Logistics Liaison', 'Chicago Commerce', 'CLEARED'),
  (502, 'Dr. Aris Thorne', 'OVR-AT-02', 'Archival Compliance Auditor', 'East Coast Vaults', 'CLEARED'),
  (503, 'Claire Dubois', 'OVR-CD-03', 'Senior Legal Counsel', 'Bureau Oversight', 'CLEARED'),
  (504, 'Gideon Park', 'OVR-GP-04', 'Procurement Integrity Lead', 'Midwest Audit', 'CLEARED'),
  (505, 'Hannah Kessler', 'OVR-HK-05', 'Alpine Logistics Coordinator', 'Zurich Station', 'CLEARED'),
  (506, 'Miriam Al-Mansoor', 'OVR-MA-06', 'Treasury Clearing Director', 'New York Finance', 'CLEARED'),
  (507, 'Henrik Solberg', 'OVR-HS-07', 'Maritime Broker Liaison', 'Rotterdam Desk', 'CLEARED'),
  (508, 'Irena Novak', 'OVR-IN-08', 'Senior Courier Specialist', 'Central Europe', 'CLEARED'),
  (509, 'Victor Halden', 'OVR-VH-09', 'External Compliance & Infrastructure Liaison', 'Cross-Division Audit', 'CLEARED'),
  (510, 'Sora Takahashi', 'OVR-ST-10', 'Infrastructure Telemetry Lead', 'Vault Systems', 'CLEARED'),
  (511, 'Keiko Watanabe', 'OVR-KW-11', 'Contract Review Counsel', 'New York Finance', 'CLEARED'),
  (512, 'Lukas Lindner', 'OVR-LL-12', 'Signals Relay Architect', 'Munich Station', 'CLEARED'),
  (513, 'Priya Menon', 'OVR-PM-13', 'Records Retention Auditor', 'East Coast Vaults', 'CLEARED'),
  (514, 'Tariq Mansour', 'OVR-TM-14', 'Eastern Corridor Liaison', 'Vienna Station', 'CLEARED'),
  (515, 'Elena Rostova', 'OVR-ER-15', 'Cold-Storage Deputy Archivist', 'East Coast Vaults', 'CLEARED'),
  (516, 'Tomas Lindqvist', 'OVR-TL-16', 'Supply Chain Oversight VP', 'Chicago Commerce', 'CLEARED'),
  (517, 'Niklas Weber', 'OVR-NW-17', 'Frankfurt Relay Controller', 'Central Europe', 'CLEARED'),
  (518, 'Rachel Morales', 'OVR-RM-18', 'Payables Audit Supervisor', 'New York Finance', 'CLEARED'),
  (519, 'Mateo Silva', 'OVR-MS-19', 'Western Corridor Courier', 'Paris Station', 'CLEARED'),
  (520, 'Julian Mercer', 'OVR-JM-20', 'Facility Access Inspector', 'East Coast Vaults', 'CLEARED'),
  (521, 'Beatriz Costa', 'OVR-BC-21', 'Atlantic Transit Liaison', 'Lisbon Station', 'CLEARED'),
  (522, 'Owen Becker', 'OVR-OB-22', 'Network Continuity Engineer', 'Vault Systems', 'CLEARED'),
  (523, 'Amira Haddad', 'OVR-AH-23', 'Mediterranean Signals Officer', 'Athens Station', 'CLEARED'),
  (524, 'Marek Horvat', 'OVR-MH-24', 'Border Logistics Reserve', 'Zagreb Station', 'STANDBY');

INSERT INTO syndicate_accounts (id, entity_name, account_code, jurisdiction, signatory_clearance, total_cleared_usd, last_activity) VALUES
  (601, 'Northstar Escrow LLC', 'NSE-CHI-101', 'Chicago', 'OVR-AC-01', 124000.00, '2026-11-18T15:10:00Z'),
  (602, 'Meridian Cold Chain Trust', 'MCC-NWK-102', 'Newark', 'OVR-MA-06', 89500.00, '2026-11-17T12:40:00Z'),
  (603, 'Boreal Maritime Clearing BV', 'BMC-RTM-103', 'Rotterdam', 'OVR-HS-07', 162400.00, '2026-11-19T09:15:00Z'),
  (604, 'Kestrel Air Charter Ltd', 'KAC-MEM-104', 'Memphis', 'OVR-TL-16', 78200.00, '2026-11-16T18:22:00Z'),
  (605, 'Helvetia Rail Holdings', 'HRH-BSL-105', 'Basel', 'OVR-HK-05', 94100.00, '2026-11-20T14:05:00Z'),
  (606, 'Apex Cargo Holdings KY', 'ACH-KY-106', 'George Town', NULL, 61800.00, '2026-11-16T03:45:00Z'),
  (607, 'Vanguard Tariff Escrow', 'VTE-NYC-107', 'New York', 'OVR-KW-11', 53900.00, '2026-11-15T16:30:00Z'),
  (608, 'Bohemia Courier Reserve', 'BCR-PRG-108', 'Prague', 'OVR-IN-08', 41200.00, '2026-11-21T11:10:00Z'),
  (609, 'Danube Transit Clearing', 'DTC-VIE-109', 'Vienna', 'OVR-TM-14', 67400.00, '2026-11-22T10:05:00Z'),
  (610, 'Redwood Intermodal Trust', 'RIT-OAK-110', 'Oakland', 'OVR-GP-04', 48700.00, '2026-11-14T19:40:00Z'),
  (611, 'Pacific Crest Clearing', 'PCC-SEA-111', 'Seattle', 'OVR-TL-16', 73100.00, '2026-11-18T17:15:00Z'),
  (612, 'Meridian Archival Custody', 'MAC-BOS-112', 'Boston', 'OVR-AT-02', 58900.00, '2026-11-15T01:55:00Z'),
  (613, 'Continental Rail Escrow', 'CRE-CHI-113', 'Chicago', 'OVR-AC-01', 112600.00, '2026-11-19T14:50:00Z'),
  (614, 'Rhine Signals Infrastructure', 'RSI-FRA-114', 'Frankfurt', 'OVR-NW-17', 64300.00, '2026-11-21T16:00:00Z'),
  (615, 'Bavaria Telecom Reserve', 'BTR-MUC-115', 'Munich', 'OVR-LL-12', 52800.00, '2026-11-20T18:30:00Z'),
  (616, 'Silverline Marine Escrow', 'SME-MIA-116', 'Miami', NULL, 29400.00, '2026-11-15T14:25:00Z'),
  (617, 'Harborline Drayage Fund', 'HDF-SAV-117', 'Savannah', 'OVR-RM-18', 46200.00, '2026-11-17T13:20:00Z'),
  (618, 'Seine Logistics Holdings', 'SLH-PAR-118', 'Paris', 'OVR-MS-19', 51700.00, '2026-11-22T12:15:00Z'),
  (619, 'Tagus Maritime Trust', 'TMT-LIS-119', 'Lisbon', 'OVR-BC-21', 39800.00, '2026-11-20T10:40:00Z'),
  (620, 'Aegean Relay Operations', 'ARO-ATH-120', 'Athens', 'OVR-AH-23', 44100.00, '2026-11-21T15:12:00Z'),
  (621, 'Ironbridge Fleet Reserve', 'IFR-DTW-121', 'Detroit', 'OVR-GP-04', 63500.00, '2026-11-18T11:30:00Z'),
  (622, 'Great Lakes Packaging Trust', 'GLP-CHI-122', 'Chicago', 'OVR-RM-18', 31900.00, '2026-11-19T15:00:00Z'),
  (623, 'Vault Systems Maintenance', 'VSM-BOS-123', 'Boston', 'OVR-ST-10', 47600.00, '2026-11-15T01:20:00Z'),
  (624, 'Bureau Legal Escrow Fund', 'BLE-NYC-124', 'New York', 'OVR-CD-03', 82400.00, '2026-11-16T09:00:00Z'),
  (625, 'Kestrel Meridian Holdings AG', 'KMH-ZRH-009', 'Zurich', 'OVR-VH-09', 418500.00, '2026-11-22T21:40:00Z'),
  (626, 'Delta Port Fuel Reserve', 'DPF-HOU-126', 'Houston', 'OVR-MA-06', 54300.00, '2026-11-18T16:45:00Z'),
  (627, 'Sava Border Logistics', 'SBL-ZAG-127', 'Zagreb', 'OVR-MH-24', 33200.00, '2026-11-22T19:10:00Z'),
  (628, 'Northstarr Clearing KY', 'NCK-KY-128', 'George Town', NULL, 41600.00, '2026-11-19T01:12:00Z');

INSERT INTO burner_registry (id, line_number, carrier_region, billed_account_code, activated_at, deactivated_at) VALUES
  (701, '+1-555-014-2011', 'US-East-Prepaid', 'NSE-CHI-101', '2026-10-02T09:00:00Z', '2026-11-10T18:00:00Z'),
  (702, '(555) 014-2290', 'US-Midwest-VoIP', 'MCC-NWK-102', '2026-10-05T11:30:00Z', '2026-11-12T17:00:00Z'),
  (703, '555.018.3310', 'EU-North-SIM', 'BMC-RTM-103', '2026-10-08T08:15:00Z', NULL),
  (704, '+1-555-011-7741', 'US-East-Prepaid', 'MAC-BOS-112', '2026-10-12T14:20:00Z', '2026-11-15T00:30:00Z'),
  (705, '1-555-016-4402', 'US-South-VoIP', 'KAC-MEM-104', '2026-10-14T10:05:00Z', '2026-11-17T12:00:00Z'),
  (706, '(555) 012-8819', 'Alpine-VoIP', 'HRH-BSL-105', '2026-10-18T07:45:00Z', NULL),
  (707, '555-017-9040', 'KY-Relay-SIM', 'ACH-KY-106', '2026-10-20T21:00:00Z', '2026-11-16T04:00:00Z'),
  (708, '+1-555-013-5520', 'US-East-VoIP', 'VTE-NYC-107', '2026-10-22T13:10:00Z', NULL),
  (709, '555.015.6104', 'EU-Central-SIM', 'BCR-PRG-108', '2026-10-24T09:40:00Z', NULL),
  (710, '(555) 018-7215', 'EU-Central-SIM', 'DTC-VIE-109', '2026-10-26T15:25:00Z', NULL),
  (711, '+1-555-012-3098', 'US-West-Prepaid', 'RIT-OAK-110', '2026-10-28T16:50:00Z', '2026-11-15T20:00:00Z'),
  (712, '1-555-014-8872', 'US-West-VoIP', 'PCC-SEA-111', '2026-10-30T11:15:00Z', NULL),
  (713, '555-016-1190', 'US-Midwest-SIM', 'CRE-CHI-113', '2026-11-01T08:00:00Z', NULL),
  (714, '(555) 015-4022', 'EU-Central-VoIP', 'RSI-FRA-114', '2026-11-02T12:30:00Z', NULL),
  (715, '+1-555-017-6631', 'EU-Central-SIM', 'BTR-MUC-115', '2026-11-03T10:15:00Z', NULL),
  (716, '555.013-9180', 'US-South-Prepaid', 'SME-MIA-116', '2026-11-04T14:40:00Z', '2026-11-16T09:00:00Z'),
  (717, '+1-555-011-5029', 'US-East-SIM', 'HDF-SAV-117', '2026-11-05T09:20:00Z', NULL),
  (718, '(555) 018-2944', 'EU-West-SIM', 'SLH-PAR-118', '2026-11-06T11:05:00Z', NULL),
  (719, '555-014-7388', 'EU-West-VoIP', 'TMT-LIS-119', '2026-11-07T16:10:00Z', NULL),
  (720, '1-555-019-3307', 'EU-East-SIM', 'ARO-ATH-120', '2026-11-08T13:55:00Z', NULL),
  (721, '+1-555-012-9914', 'US-Midwest-VoIP', 'BLE-NYC-124', '2026-11-09T10:30:00Z', NULL),
  (722, '(555) 019-4821', 'Zurich-VoIP', 'KMH-ZRH-009', '2026-11-10T08:00:00Z', NULL),
  (723, '555.016.8240', 'US-South-SIM', 'DPF-HOU-126', '2026-11-11T15:00:00Z', NULL),
  (724, '+1-555-017-4105', 'KY-Relay-SIM', 'NCK-KY-128', '2026-11-12T19:45:00Z', '2026-11-19T03:00:00Z');
`;
