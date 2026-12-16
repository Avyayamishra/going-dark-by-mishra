/**
 * Deterministic SQLite seed for Case 01 // THE VANISHING (Rookie Tier).
 * 109 rows across personnel (25), access_events (49), and call_logs (35).
 * Includes intentional messy-data quirks: trailing whitespace & casing drift
 * in department/alias, NULL exit_time and NULL caller_id rows, mixed UTC ('Z')
 * and local ('-05:00') terminal timestamps, and plausible red herrings.
 */
export const CASE_01_BASE_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE personnel (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  alias TEXT,
  department TEXT NOT NULL,
  clearance_level INTEGER NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE access_events (
  id INTEGER PRIMARY KEY,
  badge_id TEXT NOT NULL,
  person_id INTEGER,
  zone TEXT NOT NULL,
  entry_time TEXT NOT NULL,
  exit_time TEXT,
  terminal_note TEXT,
  FOREIGN KEY (person_id) REFERENCES personnel(id)
);

CREATE TABLE call_logs (
  id INTEGER PRIMARY KEY,
  caller_id INTEGER,
  receiver_handle TEXT NOT NULL,
  started_at TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  tower_sector TEXT NOT NULL,
  FOREIGN KEY (caller_id) REFERENCES personnel(id)
);

INSERT INTO personnel (id, full_name, alias, department, clearance_level, status) VALUES
  (100, 'Clara Lin', 'Archivist-01', 'Archives', 5, 'MISSING'),
  (101, 'Elena Rostova', 'Vesper', 'archives ', 4, 'ACTIVE'),
  (102, 'Marcus Vance', '  Nighthawk ', 'security ', 4, 'ACTIVE'),
  (103, 'Dr. Aris Thorne', 'Ledger', 'Compliance', 4, 'ACTIVE'),
  (104, 'Julian Mercer', 'Dockside', 'Facilities', 3, 'ACTIVE'),
  (105, 'Sora Takahashi', 'Pulse', 'IT Ops', 4, 'ACTIVE'),
  (106, 'Hector Alvarez', 'Gatekeeper', 'Security', 3, 'ACTIVE'),
  (107, 'Devon Brooks', 'Coil', 'facilities ', 2, 'CONTRACTOR'),
  (108, 'Mina Park', 'Quill', 'Archives', 3, 'ACTIVE'),
  (109, 'Nolan Pierce', 'Switch', 'it ops ', 3, 'ACTIVE'),
  (110, 'Priya Menon', NULL, 'Compliance', 3, 'ACTIVE'),
  (111, 'Gavin Cho', 'Anchor', 'Security  ', 3, 'ACTIVE'),
  (112, 'Tessa Gallagher', 'Folio', 'Archives', 2, 'ACTIVE'),
  (113, 'Rafael Ortiz', 'Spark', 'Facilities', 2, 'ACTIVE'),
  (114, 'Hannah Lind', NULL, 'Compliance', 2, 'ACTIVE'),
  (115, 'Owen Becker', 'Relay', 'IT Ops', 3, 'ACTIVE'),
  (116, 'Nadia Haddad', 'Cipher', 'archives', 3, 'ACTIVE'),
  (117, 'Kenji Sato', 'Beacon', 'Security', 3, 'ACTIVE'),
  (118, 'Claire Dubois', NULL, 'Legal', 4, 'ACTIVE'),
  (119, 'Samir Patel', 'Patch', 'IT Ops', 2, 'ACTIVE'),
  (120, 'Lydia Crane', 'Index', 'Archives', 3, 'ACTIVE'),
  (121, 'Victor Kowalski', 'Tarmac', 'Facilities', 2, 'ACTIVE'),
  (122, 'Maya Brooks', NULL, 'Compliance', 2, 'ACTIVE'),
  (123, 'Daniel Osei', 'Watchman', 'security', 2, 'ACTIVE'),
  (124, 'Victor Halden', 'halden_audit', 'Compliance', 3, 'CONSULTANT');

INSERT INTO access_events (id, badge_id, person_id, zone, entry_time, exit_time, terminal_note) VALUES
  (380, 'MRD-1011', 112, 'Archive Reading Rm', '2026-11-14T18:10:04Z', '2026-11-14T19:02:18Z', NULL),
  (381, 'MRD-1015', 115, 'Server Room B', '2026-11-14T18:22:19Z', '2026-11-14T18:54:40Z', 'Patch deployment'),
  (382, 'MRD-1006', 106, 'West Gatehouse', '2026-11-14T18:45:00Z', '2026-11-14T22:55:00Z', 'Evening shift'),
  (383, 'MRD-1013', 113, 'East Loading Bay', '2026-11-14T19:04:33Z', '2026-11-14T19:31:10Z', 'Parcel intake'),
  (384, 'MRD-1016', 116, 'Vault Corridor A', '2026-11-14T19:15:11Z', '2026-11-14T19:49:25Z', NULL),
  (385, 'MRD-1019', 119, 'Server Rm B', '2026-11-14T19:30:42Z', '2026-11-14T20:08:19Z', 'Rack check'),
  (386, 'MRD-1020', 120, 'Archive Reading Rm', '2026-11-14T19:44:05Z', '2026-11-14T20:41:12Z', NULL),
  (387, 'MRD-1014', 114, 'Compliance Annex', '2026-11-14T19:52:09Z', '2026-11-14T20:28:55Z', NULL),
  (388, 'MRD-1017', 117, 'Security Control', '2026-11-14T20:00:02Z', '2026-11-14T22:12:30Z', 'Desk patrol'),
  (389, 'MRD-1021', 121, 'East Loading Bay', '2026-11-14T20:14:27Z', '2026-11-14T20:39:01Z', 'Pallet transfer'),
  (390, 'MRD-1010', 110, 'Compliance Annex', '2026-11-14T20:26:50Z', '2026-11-14T21:14:09Z', NULL),
  (391, 'MRD-1008', 108, 'Vault Corridor A', '2026-11-14T20:33:14Z', '2026-11-14T21:05:44Z', 'Cold catalog pull'),
  (392, 'MRD-1022', 122, 'Compliance Annex', '2026-11-14T20:41:00Z', '2026-11-14T21:20:32Z', NULL),
  (393, 'MRD-1018', 118, 'Archive Reading Rm', '2026-11-14T20:55:19Z', '2026-11-14T21:33:48Z', 'Subpoena review'),
  (394, 'MRD-1011', 111, 'Security Control', '2026-11-14T21:01:08Z', '2026-11-14T22:58:15Z', 'Shift overlap'),
  (395, 'MRD-0001', 100, 'Vault Sector 4', '2026-11-14T21:08:12Z', NULL, 'Evening archive audit'),
  (396, 'CTR-3318', 107, 'Vault Sector 4 ', '2026-11-14T21:15:30Z', '2026-11-14T21:42:11Z', 'HVAC filter replacement - signed off'),
  (397, 'MRD-1009', 109, 'Server Rm B', '2026-11-14T21:28:44Z', '2026-11-14T22:19:03Z', 'Firmware sync'),
  (398, 'MRD-1023', 123, 'North Atrium', '2026-11-14T21:40:10Z', '2026-11-14T23:55:00Z', 'Lobby guard'),
  (399, 'MRD-8812', 101, 'Vault Sector 4', '2026-11-14T22:10:25Z', '2026-11-14T22:48:19Z', 'Ledger handoff to Clara Lin'),
  (400, 'MRD-4409', 102, 'Security Control', '2026-11-14T22:45:00Z', '2026-11-14T23:34:18Z', 'Night watch console'),
  (401, 'MRD-2174', 103, 'Server Room B', '2026-11-14T23:35:04Z', '2026-11-14T23:52:41Z', 'Scheduled compliance tape rotation'),
  (402, 'MRD-4409', 102, 'Vault Sector 4', '2026-11-14T18:38:47-05:00', NULL, 'MANUAL OVERRIDE // RELAY-TOKEN: BRN-7741'),
  (403, 'MRD-1005', 105, 'Server Rm B', '2026-11-14T23:42:16Z', '2026-11-14T23:58:02Z', 'UPS power drop triage'),
  (404, 'MRD-1017', 117, 'North Atrium', '2026-11-14T23:44:50Z', '2026-11-15T00:09:11Z', 'Breaker check'),
  (405, 'MRD-1006', 106, 'West Gatehouse', '2026-11-14T23:49:21Z', '2026-11-15T00:35:40Z', 'Perimeter patrol'),
  (406, 'MRD-1011', 111, 'Security Control', '2026-11-14T23:53:09Z', '2026-11-15T00:44:22Z', 'Camera feed reboot'),
  (407, 'MRD-1008', 108, 'Archive Reading Rm', '2026-11-14T23:56:44Z', '2026-11-15T00:12:30Z', 'Retrieved coat'),
  (408, 'MRD-9031', 104, 'East Loading Bay', '2026-11-15T00:05:19Z', '2026-11-15T00:19:45Z', 'Scheduled trash compactor lockup'),
  (409, 'MRD-1009', 109, 'Server Room B', '2026-11-15T00:08:11Z', '2026-11-15T00:31:52Z', 'UPS telemetry export'),
  (410, 'MRD-4409', 102, 'East Loading Bay', '2026-11-14T19:16:09-05:00', '2026-11-14T19:19:42-05:00', 'MANUAL OVERRIDE // service door'),
  (411, 'MRD-1015', 115, 'Server Rm B', '2026-11-15T00:22:30Z', '2026-11-15T00:47:18Z', 'Log verification'),
  (412, 'MRD-1013', 113, 'East Loading Bay', '2026-11-15T00:29:04Z', '2026-11-15T00:41:55Z', 'Loading shutter check'),
  (413, 'MRD-1023', 123, 'North Atrium', '2026-11-15T00:34:12Z', '2026-11-15T01:45:00Z', 'Night lobby desk'),
  (414, 'MRD-8812', 101, 'Archive Reading Rm', '2026-11-15T00:40:15Z', '2026-11-15T00:54:09Z', 'Badge desk inquiry'),
  (415, 'MAINT-000', NULL, 'East Loading Bay', '2026-11-15T00:46:33Z', NULL, 'Sensor fault - magnetic catch propped'),
  (416, 'MRD-1017', 117, 'Vault Corridor A', '2026-11-15T00:52:40Z', '2026-11-15T01:08:11Z', 'Floor 4 sweep'),
  (417, 'MRD-1005', 105, 'Security Control', '2026-11-15T01:01:28Z', '2026-11-15T01:24:19Z', 'Camera DVR image copy'),
  (418, 'MRD-1006', 106, 'West Gatehouse', '2026-11-15T01:12:04Z', '2026-11-15T02:05:18Z', 'Gate manifest'),
  (419, 'MRD-1021', 121, 'East Loading Bay', '2026-11-15T01:19:47Z', '2026-11-15T01:36:22Z', 'Early courier prep'),
  (420, 'MRD-1011', 111, 'Vault Corridor A', '2026-11-15T01:28:15Z', '2026-11-15T01:49:02Z', 'Door seal inspection'),
  (421, 'CTR-3318', 107, 'North Atrium', '2026-11-15T01:35:09Z', '2026-11-15T01:44:50Z', 'Returned contractor key'),
  (422, 'MRD-2174', 103, 'Compliance Annex', '2026-11-15T01:48:20Z', '2026-11-15T02:11:05Z', 'Incident log export'),
  (423, 'MRD-1016', 116, 'Archive Reading Rm', '2026-11-15T02:04:11Z', '2026-11-15T02:39:44Z', 'Inventory count'),
  (424, 'MRD-1019', 119, 'Server Room B', '2026-11-15T02:18:33Z', '2026-11-15T02:49:10Z', 'Backup integrity check'),
  (425, 'MRD-1012', 112, 'Archive Reading Rm', '2026-11-15T02:31:50Z', '2026-11-15T02:58:14Z', NULL),
  (426, 'MRD-1010', 110, 'Compliance Annex', '2026-11-15T02:42:08Z', '2026-11-15T03:15:30Z', 'Morning brief prep'),
  (427, 'MRD-1018', 118, 'Security Control', '2026-11-15T02:55:19Z', '2026-11-15T03:20:00Z', 'Legal hold notice'),
  (428, 'CTR-8890', 124, 'Archive Reading Rm', '2026-11-14T16:10:00Z', '2026-11-14T16:48:00Z', 'Kestrel Meridian Hldgs — archival audit sign-off');

INSERT INTO call_logs (id, caller_id, receiver_handle, started_at, duration_sec, tower_sector) VALUES
  (880, 112, 'desk-archives', '2026-11-14T18:34:12Z', 94, 'SECTOR-2N'),
  (881, 115, 'ops-noc', '2026-11-14T18:49:05Z', 142, 'SECTOR-2N'),
  (882, 106, 'gate-dispatch', '2026-11-14T19:11:28Z', 63, 'SECTOR-1W'),
  (883, 113, 'dock-line', '2026-11-14T19:22:40Z', 48, 'SECTOR-4E'),
  (884, 116, 'desk-archives', '2026-11-14T19:41:19Z', 115, 'SECTOR-2N'),
  (885, 119, 'ops-noc', '2026-11-14T19:58:03Z', 87, 'SECTOR-2N'),
  (886, 108, 'clara-ext', '2026-11-14T20:14:52Z', 132, 'SECTOR-4E'),
  (887, 110, 'audit-help', '2026-11-14T20:39:11Z', 74, 'SECTOR-3S'),
  (888, 121, 'dock-line', '2026-11-14T20:51:44Z', 52, 'SECTOR-4E'),
  (889, 101, 'clara-ext', '2026-11-14T21:04:19Z', 168, 'SECTOR-4E'),
  (890, 107, 'hvac-dispatch', '2026-11-14T21:18:30Z', 81, 'SECTOR-4E'),
  (891, 107, 'BRN-9002', '2026-11-14T21:44:08Z', 5, 'SECTOR-4E'),
  (892, 109, 'ops-noc', '2026-11-14T21:57:22Z', 119, 'SECTOR-2N'),
  (893, 111, 'sec-desk', '2026-11-14T22:12:41Z', 66, 'SECTOR-1W'),
  (894, 101, 'desk-archives', '2026-11-14T22:49:10Z', 92, 'SECTOR-4E'),
  (895, 117, 'sec-desk', '2026-11-14T23:02:14Z', 58, 'SECTOR-1W'),
  (896, 103, 'audit-help', '2026-11-14T23:19:44Z', 104, 'SECTOR-3S'),
  (897, 105, 'ops-noc', '2026-11-14T23:28:11Z', 73, 'SECTOR-2N'),
  (898, 123, 'gate-dispatch', '2026-11-14T23:31:50Z', 44, 'SECTOR-1W'),
  (899, NULL, 'misdial-004', '2026-11-14T23:34:19Z', 4, 'SECTOR-4E'),
  (900, 104, 'dock-line', '2026-11-14T23:36:12Z', 55, 'SECTOR-4E'),
  (901, 102, 'BRN-7741', '2026-11-14T23:37:52Z', 31, 'SECTOR-4E'),
  (902, NULL, 'BRN-7741', '2026-11-14T23:40:03Z', 19, 'SECTOR-4E'),
  (903, 105, 'ups-vendor', '2026-11-14T23:43:29Z', 128, 'SECTOR-2N'),
  (904, 111, 'sec-desk', '2026-11-14T23:47:15Z', 84, 'SECTOR-1W'),
  (905, NULL, 'BRN-7741', '2026-11-14T23:53:09Z', 26, 'SECTOR-4E'),
  (906, 103, 'tape-courier', '2026-11-14T23:55:41Z', 62, 'SECTOR-3S'),
  (907, 102, 'BRN-7741', '2026-11-15T00:14:18Z', 22, 'SECTOR-4E'),
  (908, 104, 'dock-line', '2026-11-15T00:18:40Z', 49, 'SECTOR-4E'),
  (909, NULL, 'BRN-7741', '2026-11-15T00:22:05Z', 14, 'SECTOR-4E'),
  (910, 106, 'gate-dispatch', '2026-11-15T00:31:50Z', 88, 'SECTOR-1W'),
  (911, 109, 'ops-noc', '2026-11-15T00:44:12Z', 97, 'SECTOR-2N'),
  (912, 118, 'legal-oncall', '2026-11-15T01:09:33Z', 210, 'SECTOR-3S'),
  (913, 101, 'sec-desk', '2026-11-15T01:25:19Z', 77, 'SECTOR-2N'),
  (914, 124, '+1-555-019-4821', '2026-11-14T22:55:12Z', 18, 'SECTOR-3S');
`;
