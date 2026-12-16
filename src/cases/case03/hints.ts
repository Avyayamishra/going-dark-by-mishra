import type { CaseHintTopic } from '../../types/hints';

export const CASE_03_HINTS: CaseHintTopic[] = [
  {
    id: 'c03-missing-checkin',
    title: 'Find Unfiled Post-Op Check-Ins',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Do not mistake an unverified check-in for a missing one. Find the mission assignment that has no check-in report filed at all.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Use an anti-join: LEFT JOIN mission_assignments to checkin_reports on assignment_id and filter WHERE checkin_reports.id IS NULL.',
        highlightTables: ['mission_assignments', 'checkin_reports', 'operatives'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Use LEFT JOIN ... IS NULL to surface assignments missing a check-in report:',
        sqlExample: `SELECT
  ma.id AS assignment_id,
  o.codename,
  o.real_name,
  ma.operation_code,
  ma.assigned_city,
  ma.end_date
FROM mission_assignments ma
JOIN operatives o
  ON o.id = ma.operative_id
LEFT JOIN checkin_reports cr
  ON cr.assignment_id = ma.id
WHERE cr.id IS NULL;`,
      },
    ],
  },
  {
    id: 'c03-impossible-travel',
    title: 'Detect Impossible Travel Gaps',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Normalize every transit timestamp to UTC before comparing consecutive stations for the same operative. One operative appears in two distant cities minutes apart.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Use a CTE with LAG() OVER (PARTITION BY operative_id ORDER BY datetime(ping_time)) and compute elapsed minutes with julianday().',
        highlightTables: ['transit_pings', 'operatives'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Compare consecutive UTC-normalized pings per operative using a CTE and LAG():',
        sqlExample: `WITH ordered AS (
  SELECT
    tp.id,
    tp.operative_id,
    tp.city,
    tp.ping_time,
    tp.device_serial,
    datetime(tp.ping_time) AS utc_t,
    LAG(tp.city) OVER (
      PARTITION BY tp.operative_id
      ORDER BY datetime(tp.ping_time)
    ) AS prev_city,
    LAG(datetime(tp.ping_time)) OVER (
      PARTITION BY tp.operative_id
      ORDER BY datetime(tp.ping_time)
    ) AS prev_utc
  FROM transit_pings tp
)
SELECT
  o.id,
  op.codename,
  o.prev_city,
  o.city,
  o.ping_time,
  o.device_serial,
  ROUND(
    (julianday(o.utc_t)
     - julianday(o.prev_utc)) * 1440,
    1
  ) AS gap_min
FROM ordered o
JOIN operatives op
  ON op.id = o.operative_id
WHERE o.prev_city IS NOT NULL
  AND o.city != o.prev_city
  AND (julianday(o.utc_t)
       - julianday(o.prev_utc)) * 1440 < 60
ORDER BY gap_min ASC;`,
      },
    ],
  },
  {
    id: 'c03-cloned-serial',
    title: 'Trace Cloned Serial Relay Bursts',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Check which operative appears with more than one hardware device across transit pings, then look for an unusually large outbound packet burst from that device.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Use a subquery on transit_pings or filter comms_metadata where receiver_serial LIKE "EXT-%" and order by packet_bytes DESC.',
        highlightTables: ['comms_metadata', 'transit_pings'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Link suspicious device serials to external relay bursts with a subquery:',
        sqlExample: `SELECT
  c.id,
  c.sender_serial,
  c.receiver_serial,
  c.sent_at,
  c.packet_bytes,
  c.relay_node
FROM comms_metadata c
WHERE c.sender_serial IN (
  SELECT device_serial
  FROM transit_pings
  GROUP BY device_serial
  HAVING COUNT(*) <= 2
)
ORDER BY c.packet_bytes DESC;`,
      },
    ],
  },
  {
    id: 'c03-verify-intercept',
    title: 'Filter Out Decoy Relay Intercepts',
    requiresStageId: 'stage-03-relay-dump',
    tiers: [
      {
        tier: 1,
        kind: 'nudge',
        text: 'Counter-intel warned that one snippet on NODE-ALPINE-09 is a planted forgery. Verify each message’s integrity signature before trusting any decoded intercept.',
      },
      {
        tier: 2,
        kind: 'schema',
        text: 'Query relay_intercepts filtering on relay_node and checksum LIKE "SHA-OK-%", and cross-check sender_serial against comms_metadata.',
        highlightTables: ['relay_intercepts', 'comms_metadata'],
      },
      {
        tier: 3,
        kind: 'syntax',
        text: 'Filter verified intercepts using EXISTS against external relay transmissions:',
        sqlExample: `SELECT
  r.id,
  r.relay_node,
  r.sender_serial,
  r.intercepted_at,
  r.decoded_snippet,
  r.checksum
FROM relay_intercepts r
WHERE r.checksum LIKE 'SHA-OK-%'
  AND EXISTS (
    SELECT 1
    FROM comms_metadata c
    WHERE c.sender_serial
        = r.sender_serial
      AND c.receiver_serial
        LIKE 'EXT-%'
  )
ORDER BY r.intercepted_at ASC;`,
      },
    ],
  },
];
