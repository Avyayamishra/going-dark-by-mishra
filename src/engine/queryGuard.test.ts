import test from 'node:test';
import assert from 'node:assert/strict';
import {
  READ_ONLY_ERROR_MESSAGE,
  hasStackedStatements,
  stripSqlComments,
  validateReadOnlyQuery,
} from './queryGuard';

test('validateReadOnlyQuery allows SELECT, WITH, EXPLAIN with comments and optional trailing semicolon', () => {
  const simple = validateReadOnlyQuery('SELECT * FROM suspects;');
  assert.equal(simple.allowed, true);

  const withComments = validateReadOnlyQuery(`
    -- Look up missing exits
    /* Cross-check suspects table */
    WITH missing AS (
      SELECT suspect_id FROM access_events WHERE exit_at IS NULL
    )
    SELECT * FROM missing;
  `);
  assert.equal(withComments.allowed, true);

  const explain = validateReadOnlyQuery('EXPLAIN QUERY PLAN SELECT * FROM call_logs');
  assert.equal(explain.allowed, true);
});

test('validateReadOnlyQuery allows semicolons inside string literals', () => {
  const res = validateReadOnlyQuery(
    "SELECT * FROM suspects WHERE full_name = 'Vance; DROP TABLE suspects;';"
  );
  assert.equal(res.allowed, true);
});

test('validateReadOnlyQuery blocks mutating and administrative commands with exact read-only message', () => {
  const blockedQueries = [
    'DELETE FROM suspects;',
    'DROP TABLE call_logs;',
    'UPDATE suspects SET alibi_status = "Verified";',
    "INSERT INTO suspects VALUES (999, 'Ghost', 'Ops', 'X', NULL);",
    'ALTER TABLE suspects ADD COLUMN notes TEXT;',
    'CREATE TABLE hacked (id INT);',
    'REPLACE INTO suspects VALUES (1, "a", "b", "c", "d");',
    'ATTACH DATABASE "other.db" AS other;',
    'DETACH DATABASE main;',
    'VACUUM;',
    'PRAGMA query_only = OFF;',
    '-- sneaky comment\nDROP TABLE access_events;',
    'EXPLAIN DELETE FROM suspects;',
    'WITH x AS (SELECT 1) DELETE FROM suspects;',
  ];

  for (const sql of blockedQueries) {
    const result = validateReadOnlyQuery(sql);
    assert.equal(result.allowed, false, `Expected blocked: ${sql}`);
    assert.equal(result.error?.code, 'READ_ONLY');
    assert.equal(result.error?.message, READ_ONLY_ERROR_MESSAGE);
  }
});

test('validateReadOnlyQuery blocks stacked multi-statements', () => {
  const stacked = [
    'SELECT 1; DROP TABLE suspects;',
    'SELECT * FROM suspects; SELECT * FROM call_logs;',
    'SELECT 1; -- trailing comment\nSELECT 2;',
    'SELECT 1;;',
  ];

  for (const sql of stacked) {
    const result = validateReadOnlyQuery(sql);
    assert.equal(result.allowed, false, `Expected stacked rejection: ${sql}`);
    assert.equal(result.error?.code, 'MULTI_STATEMENT');
  }
});

test('validateReadOnlyQuery rejects empty or comment-only input', () => {
  assert.equal(validateReadOnlyQuery('   ').allowed, false);
  assert.equal(validateReadOnlyQuery('-- only a comment').allowed, false);
  assert.equal(validateReadOnlyQuery('/* block comment */ ; ').allowed, false);
  assert.equal(validateReadOnlyQuery('   ').error?.code, 'EMPTY_QUERY');
});

test('stripSqlComments preserves string literals containing comment tokens', () => {
  const stripped = stripSqlComments(
    "SELECT '-- not a comment', '/* also literal */' FROM suspects -- real comment"
  );
  assert.ok(stripped.includes("'-- not a comment'"));
  assert.ok(stripped.includes("'/* also literal */'"));
  assert.equal(stripped.includes('real comment'), false);
  assert.equal(hasStackedStatements(stripped), false);
});
