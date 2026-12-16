export type ManualTier = 'rookie' | 'detective' | 'master' | 'field-notes';
export type ManualTierFilter = 'all' | ManualTier;

export interface FieldManualEntry {
  id: string;
  title: string;
  tier: ManualTier;
  tierLabel: 'ROOKIE' | 'DETECTIVE' | 'MASTER' | 'FIELD NOTE';
  keywords: string[];
  summary: string;
  sql: string;
  watchOut?: string;
}

export const MANUAL_TIER_TABS: Array<{ id: ManualTierFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'rookie', label: 'Rookie' },
  { id: 'detective', label: 'Detective' },
  { id: 'master', label: 'Master' },
  { id: 'field-notes', label: 'Field Notes' },
];

export const SQL_FIELD_MANUAL_ENTRIES: FieldManualEntry[] = [
  // ── ROOKIE (Essentials) ──────────────────────────────────────────────
  {
    id: 'rookie-select-distinct',
    title: 'SELECT & DISTINCT',
    tier: 'rookie',
    tierLabel: 'ROOKIE',
    keywords: ['select', 'distinct', 'unique', 'columns', 'deduplicate', 'zones'],
    summary:
      'Pull only the columns you need from a table. Add DISTINCT to strip duplicate values when enumerating unique zones, cell towers, or departments.',
    sql: `SELECT DISTINCT zone_name
FROM access_events
ORDER BY zone_name ASC;`,
  },
  {
    id: 'rookie-where-logic',
    title: 'WHERE & Logical Operators',
    tier: 'rookie',
    tierLabel: 'ROOKIE',
    keywords: ['where', 'and', 'or', 'in', 'between', 'filter', 'time window'],
    summary:
      'Narrow records down to a specific timeframe, suspect list, or flag using AND, OR, IN, and BETWEEN. Group OR branches with parentheses so precedence stays explicit.',
    sql: `SELECT event_id, suspect_id, zone_name, swiped_at
FROM access_events
WHERE swiped_at BETWEEN '2026-11-14 23:30:00' AND '2026-11-15 00:15:00'
  AND (override_flag = 1 OR zone_name IN ('Meridian Vault C', 'East Loading Bay'));`,
    watchOut: 'AND binds tighter than OR—always wrap OR conditions in parentheses.',
  },
  {
    id: 'rookie-like-wildcards',
    title: 'LIKE Wildcards (%, _)',
    tier: 'rookie',
    tierLabel: 'ROOKIE',
    keywords: ['like', 'wildcard', 'pattern', 'prefix', 'contains', 'badge', 'phone'],
    summary:
      'Match partial strings such as contractor badge prefixes or phone number suffixes. Use % for zero or more characters and _ for a single character.',
    sql: `SELECT suspect_id, full_name, badge_code
FROM suspects
WHERE badge_code LIKE 'CTR-%'
   OR full_name LIKE '%Vance%';`,
    watchOut: 'SQLite LIKE is case-insensitive for ASCII letters, but not for accented Unicode.',
  },
  {
    id: 'rookie-order-limit',
    title: 'ORDER BY & LIMIT',
    tier: 'rookie',
    tierLabel: 'ROOKIE',
    keywords: ['order by', 'asc', 'desc', 'limit', 'sort', 'latest', 'top', 'chronological'],
    summary:
      'Sort events chronologically (ASC) or surface the longest/most recent records first (DESC), then cap output with LIMIT to inspect top anomalies fast.',
    sql: `SELECT call_id, caller_id, receiver_number, called_at, duration_sec
FROM call_logs
ORDER BY called_at DESC
LIMIT 10;`,
  },
  {
    id: 'rookie-is-null',
    title: 'IS NULL & IS NOT NULL',
    tier: 'rookie',
    tierLabel: 'ROOKIE',
    keywords: ['null', 'is null', 'is not null', 'missing', 'exit_at', 'unregistered', 'blank'],
    summary:
      'Detect missing badge exit swipes, unregistered burner callers, or unverified alibis where a database cell holds no value.',
    sql: `SELECT event_id, suspect_id, zone_name, swiped_at
FROM access_events
WHERE exit_at IS NULL;`,
    watchOut: '= NULL never matches in SQL—always write IS NULL or IS NOT NULL.',
  },

  // ── DETECTIVE (Connections & Patterns) ───────────────────────────────
  {
    id: 'detective-inner-join',
    title: 'INNER JOIN',
    tier: 'detective',
    tierLabel: 'DETECTIVE',
    keywords: ['inner join', 'join', 'on', 'foreign key', 'link', 'correlate', 'suspects'],
    summary:
      'Combine rows from two tables where a foreign key matches a primary key—such as attaching suspect names and departments to raw RFID badge swipes.',
    sql: `SELECT a.event_id, s.full_name, a.zone_name, a.swiped_at
FROM access_events a
INNER JOIN suspects s ON s.suspect_id = a.suspect_id
WHERE a.override_flag = 1;`,
    watchOut: 'INNER JOIN silently drops rows whose foreign key is NULL (like anonymous burner calls).',
  },
  {
    id: 'detective-left-join',
    title: 'LEFT JOIN',
    tier: 'detective',
    tierLabel: 'DETECTIVE',
    keywords: ['left join', 'outer join', 'preserve', 'unmatched', 'burner', 'null caller'],
    summary:
      'Keep every record from the left table even when no matching row exists on the right—essential for inspecting call_logs without losing NULL burner calls.',
    sql: `SELECT c.call_id, s.full_name, c.receiver_number, c.called_at, c.duration_sec
FROM call_logs c
LEFT JOIN suspects s ON s.suspect_id = c.caller_id
WHERE c.cell_tower = 'TOWER-14B';`,
    watchOut: 'Filtering on a right-table column in WHERE turns a LEFT JOIN into an INNER JOIN.',
  },
  {
    id: 'detective-group-by',
    title: 'GROUP BY & Aggregates',
    tier: 'detective',
    tierLabel: 'DETECTIVE',
    keywords: ['group by', 'count', 'sum', 'min', 'max', 'avg', 'aggregate', 'frequency'],
    summary:
      'Collapse raw event streams into per-suspect or per-number summaries using COUNT, SUM, MIN, and MAX to spot burst activity or repeated contacts.',
    sql: `SELECT receiver_number,
       COUNT(*) AS call_count,
       SUM(duration_sec) AS total_sec,
       MIN(called_at) AS first_call
FROM call_logs
GROUP BY receiver_number
ORDER BY call_count DESC;`,
    watchOut: 'COUNT(*) counts all rows; COUNT(column) skips rows where that column is NULL.',
  },
  {
    id: 'detective-having',
    title: 'HAVING',
    tier: 'detective',
    tierLabel: 'DETECTIVE',
    keywords: ['having', 'group by', 'aggregate filter', 'threshold', 'repeat'],
    summary:
      'Filter aggregated groups after GROUP BY has run—ideal for finding suspects with multiple overrides or burner numbers dialed more than once.',
    sql: `SELECT suspect_id, COUNT(*) AS override_count
FROM access_events
WHERE override_flag = 1
GROUP BY suspect_id
HAVING COUNT(*) >= 2;`,
    watchOut: 'WHERE filters individual rows before grouping; HAVING filters groups after aggregation.',
  },
  {
    id: 'detective-case-when',
    title: 'CASE WHEN',
    tier: 'detective',
    tierLabel: 'DETECTIVE',
    keywords: ['case', 'when', 'then', 'else', 'end', 'conditional', 'bucket', 'classify'],
    summary:
      'Classify rows inline into investigative categories (such as short burner calls vs. normal calls) or compute conditional counts inside SUM().',
    sql: `SELECT call_id, receiver_number, duration_sec,
       CASE
         WHEN caller_id IS NULL THEN 'Unregistered SIM'
         WHEN duration_sec < 45 THEN 'Brief Burst'
         ELSE 'Standard Call'
       END AS call_profile
FROM call_logs;`,
  },

  // ── MASTER (Deep Analysis) ───────────────────────────────────────────
  {
    id: 'master-cte',
    title: 'Common Table Expressions (WITH ... AS)',
    tier: 'master',
    tierLabel: 'MASTER',
    keywords: ['cte', 'with', 'as', 'named query', 'step', 'pipeline', 'readable'],
    summary:
      'Break a multi-step deduction into named, readable stages—isolate blackout-window swipes first, then cross-reference them with telecom bursts.',
    sql: `WITH blackout_swipes AS (
  SELECT suspect_id, zone_name, swiped_at
  FROM access_events
  WHERE swiped_at BETWEEN '2026-11-14 23:35:00' AND '2026-11-14 23:55:00'
)
SELECT s.full_name, b.zone_name, b.swiped_at
FROM blackout_swipes b
JOIN suspects s ON s.suspect_id = b.suspect_id;`,
  },
  {
    id: 'master-subqueries',
    title: 'Subqueries (IN & EXISTS)',
    tier: 'master',
    tierLabel: 'MASTER',
    keywords: ['subquery', 'in', 'exists', 'nested', 'correlate', 'filter'],
    summary:
      'Filter one table using results dynamically computed from another—such as listing suspects who placed at least one call routed through Tower 14B.',
    sql: `SELECT suspect_id, full_name, department
FROM suspects s
WHERE EXISTS (
  SELECT 1
  FROM call_logs c
  WHERE c.caller_id = s.suspect_id
    AND c.cell_tower = 'TOWER-14B'
);`,
    watchOut: 'Avoid NOT IN when the subquery can return NULL—use NOT EXISTS or an Anti-Join instead.',
  },
  {
    id: 'master-anti-join',
    title: 'Anti-Joins (LEFT JOIN ... IS NULL)',
    tier: 'master',
    tierLabel: 'MASTER',
    keywords: ['anti-join', 'anti join', 'missing', 'never', 'absent', 'left join', 'is null'],
    summary:
      'Find records that have no counterpart in another table—perfect for identifying cleared personnel who never logged a single call or badge swipe.',
    sql: `SELECT s.suspect_id, s.full_name, s.alibi_status
FROM suspects s
LEFT JOIN call_logs c ON c.caller_id = s.suspect_id
WHERE c.call_id IS NULL;`,
    watchOut: 'Check IS NULL on the right table primary key to guarantee genuine non-matches.',
  },
  {
    id: 'master-window-functions',
    title: 'Window Functions (ROW_NUMBER, LAG, LEAD)',
    tier: 'master',
    tierLabel: 'MASTER',
    keywords: ['window', 'over', 'partition by', 'row_number', 'lag', 'lead', 'sequence', 'timeline'],
    summary:
      'Compare a row against the previous or next event for the same suspect without collapsing rows—essential for reconstructing movement sequences.',
    sql: `SELECT suspect_id,
       zone_name,
       swiped_at,
       LAG(zone_name) OVER (PARTITION BY suspect_id ORDER BY swiped_at) AS prev_zone,
       ROW_NUMBER() OVER (PARTITION BY suspect_id ORDER BY swiped_at) AS swipe_seq
FROM access_events;`,
  },

  // ── FIELD NOTES (Messy Data Traps) ───────────────────────────────────
  {
    id: 'trap-lower-matching',
    title: 'Case-Insensitive Matching (LOWER)',
    tier: 'field-notes',
    tierLabel: 'FIELD NOTE',
    keywords: ['lower', 'upper', 'case insensitive', 'casing', 'dirty data', 'normalize'],
    summary:
      'Real archives mix casing across imports ("TOWER-14B" vs. "tower-14b"). Normalize both sides with LOWER() so exact equality checks never miss a lead.',
    sql: `SELECT suspect_id, full_name, alibi_status
FROM suspects
WHERE LOWER(alibi_status) = 'unverified';`,
  },
  {
    id: 'trap-coalesce-nulls',
    title: 'Handling NULLs (COALESCE)',
    tier: 'field-notes',
    tierLabel: 'FIELD NOTE',
    keywords: ['coalesce', 'null', 'fallback', 'default', 'unknown', 'alias'],
    summary:
      'Replace missing values with a readable fallback or secondary column—such as falling back to full_name when alias is NULL, or labeling NULL callers.',
    sql: `SELECT c.call_id,
       COALESCE(s.full_name, 'UNREGISTERED BURNER') AS caller_label,
       c.receiver_number,
       c.called_at
FROM call_logs c
LEFT JOIN suspects s ON s.suspect_id = c.caller_id;`,
  },
  {
    id: 'trap-trim-substr',
    title: 'String Trimming & Slicing (TRIM, SUBSTR)',
    tier: 'field-notes',
    tierLabel: 'FIELD NOTE',
    keywords: ['trim', 'substr', 'substring', 'whitespace', 'prefix', 'badge', 'clean'],
    summary:
      'Strip hidden leading/trailing spaces with TRIM() and extract structured badge prefixes or area codes with SUBSTR(text, start, length).',
    sql: `SELECT suspect_id,
       TRIM(full_name) AS clean_name,
       SUBSTR(badge_code, 1, 3) AS badge_prefix
FROM suspects;`,
    watchOut: 'SQLite SUBSTR() is 1-indexed—position 1 is the very first character.',
  },
  {
    id: 'trap-datetime-timezone',
    title: 'SQLite Datetime & Timezone Offsets',
    tier: 'field-notes',
    tierLabel: 'FIELD NOTE',
    keywords: ['datetime', 'strftime', 'timezone', 'utc', 'offset', 'timestamp', 'clock skew'],
    summary:
      'Mixed timezone offsets (like -05:00 alongside UTC) break naive string sorting. Normalize timestamps with datetime(col) or shift offsets before comparing.',
    sql: `SELECT event_id,
       suspect_id,
       swiped_at AS raw_ts,
       datetime(swiped_at) AS utc_ts,
       strftime('%H:%M', datetime(swiped_at)) AS utc_hhmm
FROM access_events
ORDER BY utc_ts ASC;`,
    watchOut: 'datetime() automatically converts ISO offsets like -05:00 to UTC; use datetime(ts, \'+5 hours\') to manually shift naive local logs.',
  },
];

/**
 * Pure search & tier filter for the Bureau SQL Field Manual.
 * Matches across title, keywords, summary, SQL syntax, and watchOut notes.
 */
export function filterFieldManualEntries(
  entries: readonly FieldManualEntry[],
  query: string,
  tier: ManualTierFilter = 'all'
): FieldManualEntry[] {
  const normalized = query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (tier !== 'all' && entry.tier !== tier) {
      return false;
    }

    if (!normalized) {
      return true;
    }

    const haystack = [
      entry.title,
      entry.tierLabel,
      entry.summary,
      entry.sql,
      entry.watchOut ?? '',
      ...entry.keywords,
    ]
      .join(' ')
      .toLowerCase();

    // Support multi-word queries where every token must appear
    const tokens = normalized.split(/\s+/).filter(Boolean);
    return tokens.every((token) => haystack.includes(token));
  });
}
