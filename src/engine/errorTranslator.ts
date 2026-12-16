import type { FriendlySqlError } from './types';

export function translateSqliteError(rawError: string, sql?: string): FriendlySqlError {
  const cleaned = rawError.replace(/^Error:\s*/i, '').trim() || 'Unknown SQLite error';

  // 1. no such table: X
  const noTableMatch = cleaned.match(/no such table:\s*([^\s;]+)/i);
  if (noTableMatch) {
    const tableName = noTableMatch[1];
    return {
      title: `Table "${tableName}" Not Found`,
      message: `There is no table named "${tableName}" in this case database.`,
      hint: 'Check the Schema Drawer on the left for exact table names (e.g., suspects, call_logs, access_events).',
      rawError: cleaned,
      code: 'SQLITE_ERROR',
    };
  }

  // 2. no such column: Y
  const noColumnMatch = cleaned.match(/no such column:\s*([^\s;]+)/i);
  if (noColumnMatch) {
    const columnName = noColumnMatch[1];
    const usedDoubleQuotes = Boolean(sql && sql.includes(`"${columnName}"`));
    return {
      title: `Column "${columnName}" Not Found`,
      message: `SQLite could not find a column named "${columnName}" in the referenced table(s).`,
      hint: usedDoubleQuotes
        ? `Double quotes mark identifiers in SQL. If "${columnName}" is a text value, wrap it in single quotes ('${columnName}') instead.`
        : 'Double-check spelling, table aliases in JOIN clauses, or ensure text values use single quotes instead of double quotes.',
      rawError: cleaned,
      code: 'SQLITE_ERROR',
    };
  }

  // 3. ambiguous column name: C
  const ambiguousMatch = cleaned.match(/ambiguous column name:\s*([^\s;]+)/i);
  if (ambiguousMatch) {
    const colName = ambiguousMatch[1];
    return {
      title: `Ambiguous Column "${colName}"`,
      message: `The column "${colName}" exists in more than one joined table, so SQLite doesn't know which one to read.`,
      hint: `Prefix it with the table name or alias (for example, suspects.${colName} or a.${colName}).`,
      rawError: cleaned,
      code: 'SQLITE_ERROR',
    };
  }

  // 4. near "X": syntax error
  const syntaxMatch = cleaned.match(/near\s+"([^"]*)":\s*syntax error/i);
  if (syntaxMatch) {
    const nearToken = syntaxMatch[1];
    return {
      title: `Syntax Error Near "${nearToken}"`,
      message: `SQLite could not parse the query near "${nearToken}".`,
      hint: 'Check for a missing comma, unmatched parenthesis, keyword typo, or clause order (SELECT -> FROM -> JOIN -> WHERE -> GROUP BY -> ORDER BY -> LIMIT).',
      rawError: cleaned,
      code: 'SQLITE_ERROR',
    };
  }

  // 5. incomplete input
  if (/incomplete input/i.test(cleaned)) {
    return {
      title: 'Incomplete SQL Query',
      message: 'Your query ends unexpectedly before a clause, string, or parenthesis is finished.',
      hint: 'Look for an unclosed single quote (\'), missing closing parenthesis ), or unfinished JOIN / WHERE expression.',
      rawError: cleaned,
      code: 'SQLITE_ERROR',
    };
  }

  // 6. misuse of aggregate
  const aggregateMatch = cleaned.match(/misuse of aggregate(?::\s*([^\s;]+))?/i);
  if (aggregateMatch) {
    const fnName = aggregateMatch[1] ? ` (${aggregateMatch[1]})` : '';
    return {
      title: `Aggregate Misused${fnName}`,
      message:
        'Aggregate functions like COUNT, SUM, AVG, MIN, or MAX cannot be evaluated directly inside a WHERE clause.',
      hint: 'Use GROUP BY with a HAVING clause to filter aggregated results instead of WHERE.',
      rawError: cleaned,
      code: 'SQLITE_ERROR',
    };
  }

  // 7. unrecognized token
  const tokenMatch = cleaned.match(/unrecognized token:\s*(.+)$/i);
  if (tokenMatch) {
    const token = tokenMatch[1].trim();
    return {
      title: 'Unrecognized Character or Token',
      message: `SQLite encountered an unexpected token (${token}) that it couldn't interpret.`,
      hint: 'Check for an unclosed string quote, stray punctuation, or smart/curly quotes pasted into the editor.',
      rawError: cleaned,
      code: 'SQLITE_ERROR',
    };
  }

  // 8. read-only database protection from PRAGMA query_only
  if (/attempt to write a readonly database/i.test(cleaned)) {
    return {
      title: 'Read-Only Archive',
      message:
        'Evidence databases are read-only. You can inspect records with SELECT or WITH queries, but modifying the archive is blocked.',
      hint: 'Remove any write operations and run a SELECT inspection query instead.',
      rawError: cleaned,
      code: 'READ_ONLY',
    };
  }

  // Fallback for any other SQLite error
  return {
    title: 'Query Execution Error',
    message: cleaned,
    hint: 'Review your table names, column aliases, and SQL syntax, or inspect the raw error below.',
    rawError: cleaned,
    code: 'SQLITE_ERROR',
  };
}
