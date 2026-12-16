import test from 'node:test';
import assert from 'node:assert/strict';
import { translateSqliteError } from './errorTranslator';

test('translates no such table errors with Schema Drawer hint', () => {
  const err = translateSqliteError('no such table: witnesses');
  assert.equal(err.title, 'Table "witnesses" Not Found');
  assert.match(err.message, /witnesses/i);
  assert.match(err.hint ?? '', /Schema Drawer/i);
  assert.equal(err.rawError, 'no such table: witnesses');
});

test('translates no such column errors and detects double-quoted literals', () => {
  const standard = translateSqliteError('no such column: badge_num');
  assert.equal(standard.title, 'Column "badge_num" Not Found');
  assert.match(standard.hint ?? '', /single quotes/i);

  const doubleQuoted = translateSqliteError(
    'no such column: Meridian',
    'SELECT * FROM access_events WHERE zone_name = "Meridian"'
  );
  assert.match(doubleQuoted.hint ?? '', /single quotes \('Meridian'\)/i);
});

test('translates ambiguous column errors with table prefix guidance', () => {
  const err = translateSqliteError('ambiguous column name: suspect_id');
  assert.equal(err.title, 'Ambiguous Column "suspect_id"');
  assert.match(err.message, /more than one joined table/i);
  assert.match(err.hint ?? '', /suspects\.suspect_id/i);
});

test('translates syntax errors near a token', () => {
  const err = translateSqliteError('near "FROMM": syntax error');
  assert.equal(err.title, 'Syntax Error Near "FROMM"');
  assert.match(err.hint ?? '', /comma|parenthesis|typo|clause/i);
});

test('translates incomplete input errors', () => {
  const err = translateSqliteError('incomplete input');
  assert.equal(err.title, 'Incomplete SQL Query');
  assert.match(err.hint ?? '', /quote|parenthesis/i);
});

test('translates aggregate misuse errors with HAVING guidance', () => {
  const err = translateSqliteError('misuse of aggregate: COUNT()');
  assert.match(err.title, /Aggregate Misused/i);
  assert.match(err.message, /WHERE/i);
  assert.match(err.hint ?? '', /HAVING/i);
});

test('translates unrecognized token errors', () => {
  const err = translateSqliteError(`unrecognized token: "'unterminated"`);
  assert.equal(err.title, 'Unrecognized Character or Token');
  assert.match(err.hint ?? '', /quote|punctuation/i);
});

test('provides clean fallback while preserving rawError for unknown SQLite messages', () => {
  const err = translateSqliteError('Error: database disk image is malformed');
  assert.equal(err.title, 'Query Execution Error');
  assert.equal(err.message, 'database disk image is malformed');
  assert.equal(err.rawError, 'database disk image is malformed');
});
