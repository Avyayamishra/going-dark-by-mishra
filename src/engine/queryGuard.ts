import type { FriendlySqlError } from './types';

export const READ_ONLY_ERROR_MESSAGE =
  'Evidence databases are read-only. You can inspect records with SELECT or WITH queries, but modifying the archive is blocked.';

const ALLOWED_LEADING_KEYWORDS = new Set(['SELECT', 'WITH', 'EXPLAIN']);

const BLOCKED_MUTATING_KEYWORDS = new Set([
  'INSERT',
  'UPDATE',
  'DELETE',
  'DROP',
  'ALTER',
  'CREATE',
  'ATTACH',
  'DETACH',
  'VACUUM',
  'PRAGMA',
  'REINDEX',
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'SAVEPOINT',
  'RELEASE',
]);

export interface QueryGuardResult {
  allowed: boolean;
  normalizedSql: string;
  error?: FriendlySqlError;
}

/**
 * Strips SQL comments (-- line comments and /* block comments *\/) while preserving
 * single-quoted string literals, double-quoted identifiers, backtick/bracket identifiers,
 * and newlines so tokenization remains accurate.
 */
export function stripSqlComments(sql: string): string {
  let out = '';
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const next = i + 1 < len ? sql[i + 1] : '';

    // Single-quoted string literal ('...') with '' escaping
    if (ch === "'") {
      out += ch;
      i += 1;
      while (i < len) {
        out += sql[i];
        if (sql[i] === "'") {
          if (i + 1 < len && sql[i + 1] === "'") {
            out += sql[i + 1];
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Double-quoted identifier ("...") with "" escaping
    if (ch === '"') {
      out += ch;
      i += 1;
      while (i < len) {
        out += sql[i];
        if (sql[i] === '"') {
          if (i + 1 < len && sql[i + 1] === '"') {
            out += sql[i + 1];
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Backtick identifier (`...`)
    if (ch === '`') {
      out += ch;
      i += 1;
      while (i < len) {
        out += sql[i];
        if (sql[i] === '`') {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Bracket identifier ([...])
    if (ch === '[') {
      out += ch;
      i += 1;
      while (i < len) {
        out += sql[i];
        if (sql[i] === ']') {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Line comment (-- ...)
    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sql[i] !== '\n') {
        i += 1;
      }
      out += ' ';
      continue;
    }

    // Block comment (/* ... */)
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len) {
        if (sql[i] === '*' && i + 1 < len && sql[i + 1] === '/') {
          i += 2;
          break;
        }
        i += 1;
      }
      out += ' ';
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Checks whether the comment-stripped SQL contains more than one statement separated
 * by semicolons outside of string literals or quoted identifiers.
 * Allows a single optional trailing semicolon.
 */
export function hasStackedStatements(commentStrippedSql: string): boolean {
  let i = 0;
  const len = commentStrippedSql.length;
  let seenSemicolon = false;

  while (i < len) {
    const ch = commentStrippedSql[i];

    // Skip single-quoted strings
    if (ch === "'") {
      if (seenSemicolon) return true;
      i += 1;
      while (i < len) {
        if (commentStrippedSql[i] === "'") {
          if (i + 1 < len && commentStrippedSql[i + 1] === "'") {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Skip double-quoted identifiers
    if (ch === '"') {
      if (seenSemicolon) return true;
      i += 1;
      while (i < len) {
        if (commentStrippedSql[i] === '"') {
          if (i + 1 < len && commentStrippedSql[i + 1] === '"') {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Skip backtick / bracket identifiers
    if (ch === '`' || ch === '[') {
      if (seenSemicolon) return true;
      const closeChar = ch === '`' ? '`' : ']';
      i += 1;
      while (i < len && commentStrippedSql[i] !== closeChar) {
        i += 1;
      }
      if (i < len) i += 1;
      continue;
    }

    if (ch === ';') {
      if (seenSemicolon) {
        return true;
      }
      seenSemicolon = true;
      i += 1;
      continue;
    }

    if (seenSemicolon && !/\s/.test(ch)) {
      return true;
    }

    i += 1;
  }

  return false;
}

/**
 * Extracts all unquoted SQL keyword tokens in uppercase (for secondary CTE / EXPLAIN checks).
 */
function extractUnquotedKeywords(commentStrippedSql: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const len = commentStrippedSql.length;

  while (i < len) {
    const ch = commentStrippedSql[i];

    if (ch === "'" || ch === '"' || ch === '`' || ch === '[') {
      const closeChar = ch === '[' ? ']' : ch;
      i += 1;
      while (i < len) {
        if (commentStrippedSql[i] === closeChar) {
          if (
            (closeChar === "'" || closeChar === '"') &&
            i + 1 < len &&
            commentStrippedSql[i + 1] === closeChar
          ) {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let word = ch;
      i += 1;
      while (i < len && /[A-Za-z0-9_]/.test(commentStrippedSql[i])) {
        word += commentStrippedSql[i];
        i += 1;
      }
      tokens.push(word.toUpperCase());
      continue;
    }

    i += 1;
  }

  return tokens;
}

export function validateReadOnlyQuery(sql: string): QueryGuardResult {
  const stripped = stripSqlComments(sql).trim();

  if (!stripped || stripped === ';') {
    return {
      allowed: false,
      normalizedSql: '',
      error: {
        title: 'Empty Query',
        message: 'Enter a SELECT or WITH query to inspect the case archive.',
        hint: 'Try querying a table from the Schema Drawer, e.g. SELECT * FROM suspects LIMIT 10;',
        rawError: 'Empty SQL statement',
        code: 'EMPTY_QUERY',
      },
    };
  }

  if (hasStackedStatements(stripped)) {
    return {
      allowed: false,
      normalizedSql: stripped,
      error: {
        title: 'Multiple Statements Blocked',
        message:
          'Only a single read-only SQL statement can be executed at a time. Remove extra semicolons or stacked commands.',
        hint: 'Run one SELECT or WITH query per execution; a single trailing semicolon is fine.',
        rawError: 'Stacked multi-statement SQL rejected by query guard',
        code: 'MULTI_STATEMENT',
      },
    };
  }

  const keywords = extractUnquotedKeywords(stripped);
  const firstKeyword = keywords[0] ?? '';

  if (BLOCKED_MUTATING_KEYWORDS.has(firstKeyword) || !ALLOWED_LEADING_KEYWORDS.has(firstKeyword)) {
    return {
      allowed: false,
      normalizedSql: stripped,
      error: {
        title: 'Read-Only Archive',
        message: READ_ONLY_ERROR_MESSAGE,
        hint: 'Use SELECT, WITH, or EXPLAIN to inspect records without altering evidence.',
        rawError: `Blocked statement starting with "${firstKeyword || 'UNKNOWN'}"`,
        code: 'READ_ONLY',
      },
    };
  }

  // Defense-in-depth: block CTEs or EXPLAIN statements wrapping a mutating command
  // (e.g. EXPLAIN DELETE FROM suspects, WITH x AS (...) DELETE FROM suspects,
  // or WITH x AS (...) REPLACE INTO ...), while permitting the scalar REPLACE() function.
  for (let i = 1; i < keywords.length; i += 1) {
    const kw = keywords[i];
    const isReplaceInto = kw === 'REPLACE' && keywords[i + 1] === 'INTO';
    if (BLOCKED_MUTATING_KEYWORDS.has(kw) || isReplaceInto) {
      return {
        allowed: false,
        normalizedSql: stripped,
        error: {
          title: 'Read-Only Archive',
          message: READ_ONLY_ERROR_MESSAGE,
          hint: `Detected blocked keyword "${kw}". Only read-only SELECT queries are permitted.`,
          rawError: `Blocked mutating keyword "${kw}" inside ${firstKeyword} statement`,
          code: 'READ_ONLY',
        },
      };
    }
  }

  return {
    allowed: true,
    normalizedSql: sql.trim(),
  };
}
