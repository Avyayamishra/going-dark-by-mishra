import type { CaseHintTopic } from '../../types/hints';

export const CASE_01_HINTS: CaseHintTopic[] = [
  {
    id: 'c01-vault-overrides',
    title: 'Audit Manual Vault Overrides',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Check the vault entry logs for manual overrides or missing exit timestamps in Vault Sector 4. Remember not to assume every department or zone string is neatly trimmed.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Filter access_events where exit_time IS NULL or terminal_note LIKE "%OVERRIDE%", and inspect badge_id alongside personnel.',
        highlightTables: ['access_events', 'personnel'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Use IS NULL and LIKE together to isolate overrides and unclosed vault entries:',
        sqlExample: `SELECT
  a.id,
  a.badge_id,
  p.full_name,
  a.zone,
  a.entry_time,
  a.exit_time,
  a.terminal_note
FROM access_events a
LEFT JOIN personnel p
  ON p.id = a.person_id
WHERE a.exit_time IS NULL
   OR a.terminal_note LIKE '%OVERRIDE%'
ORDER BY datetime(a.entry_time) ASC;`,
      },
    ],
  },
  {
    id: 'c01-timezone-and-nulls',
    title: 'Normalize Local -05:00 Timestamps',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'A raw string comparison on entry timestamps hides a Vault Sector 4 entry because that keypad logs -05:00 local time instead of UTC.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Wrap access_events.entry_time in SQLite datetime(...) and clean personnel.department with LOWER(TRIM(...)) when filtering.',
        highlightTables: ['access_events', 'personnel'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Normalize ISO-8601 offsets into UTC with datetime() before applying a BETWEEN window:',
        sqlExample: `SELECT
  a.id,
  p.full_name,
  TRIM(p.department) AS dept,
  a.zone,
  a.entry_time,
  datetime(a.entry_time) AS utc_time
FROM access_events a
JOIN personnel p
  ON p.id = a.person_id
WHERE datetime(a.entry_time)
  BETWEEN '2026-11-14 23:30:00'
      AND '2026-11-15 00:30:00'
ORDER BY utc_time ASC;`,
      },
    ],
  },
  {
    id: 'c01-burner-calls',
    title: 'Trace Short Burner Calls',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Filter out tiny misdials (< 10 sec) and look for a burner contact dialed repeatedly in SECTOR-4E around 23:37 UTC.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Query call_logs with receiver_handle LIKE "BRN-%" and LEFT JOIN personnel on caller_id so NULL callers stay visible.',
        highlightTables: ['call_logs', 'personnel'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Combine LIKE, duration filtering, and LEFT JOIN to surface burner coordination:',
        sqlExample: `SELECT
  c.id,
  p.full_name,
  c.receiver_handle,
  c.started_at,
  c.duration_sec,
  c.tower_sector
FROM call_logs c
LEFT JOIN personnel p
  ON p.id = c.caller_id
WHERE c.receiver_handle LIKE 'BRN-%'
  AND c.duration_sec >= 10
ORDER BY c.started_at ASC;`,
      },
    ],
  },
  {
    id: 'c01-decrypted-handles',
    title: 'Match Chat Handles to Aliases',
    requiresStageId: 'stage-01-comms',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Now that the decrypted chat dump is mounted, match each chat sender back to a staff alias—accounting for mixed casing and stray spaces.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'LEFT JOIN encrypted_chat_logs to personnel using LOWER(TRIM(p.alias)) = LOWER(TRIM(m.sender_handle)).',
        highlightTables: ['encrypted_chat_logs', 'personnel'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Normalize both handle and alias columns inside the join predicate:',
        sqlExample: `SELECT
  m.id,
  m.sender_handle,
  p.full_name,
  m.sent_at,
  m.message_text
FROM encrypted_chat_logs m
LEFT JOIN personnel p
  ON LOWER(TRIM(p.alias))
   = LOWER(TRIM(m.sender_handle))
ORDER BY m.sent_at ASC;`,
      },
    ],
  },
];
