import { describe, expect, it } from 'vitest';
import type { TableSchema } from '../engine/types';
import {
  buildTablePreviewSql,
  computeInitialErLayout,
  extractForeignKeyEdges,
  filterSchema,
  formatShortSqlType,
  insertJoinClauseIntoSql,
} from './schemaSearch';

const SAMPLE_SCHEMA: TableSchema[] = [
  {
    name: 'suspects',
    rowCount: 12,
    columns: [
      { name: 'suspect_id', type: 'INTEGER', isPrimaryKey: true, isNotNull: true },
      { name: 'full_name', type: 'TEXT', isPrimaryKey: false, isNotNull: true },
      { name: 'badge_code', type: 'TEXT', isPrimaryKey: false, isNotNull: true },
      { name: 'alibi_status', type: 'TEXT', isPrimaryKey: false, isNotNull: false },
    ],
  },
  {
    name: 'call_logs',
    rowCount: 18,
    columns: [
      { name: 'call_id', type: 'INTEGER', isPrimaryKey: true, isNotNull: true },
      {
        name: 'caller_id',
        type: 'INTEGER',
        isPrimaryKey: false,
        isNotNull: false,
        foreignKey: { targetTable: 'suspects', targetColumn: 'suspect_id' },
      },
      { name: 'receiver_number', type: 'TEXT', isPrimaryKey: false, isNotNull: true },
      { name: 'called_at', type: 'TIMESTAMP', isPrimaryKey: false, isNotNull: true },
    ],
  },
  {
    name: 'access_events',
    rowCount: 21,
    columns: [
      { name: 'event_id', type: 'INTEGER', isPrimaryKey: true, isNotNull: true },
      {
        name: 'suspect_id',
        type: 'INTEGER',
        isPrimaryKey: false,
        isNotNull: true,
        foreignKey: { targetTable: 'suspects', targetColumn: 'suspect_id' },
      },
      { name: 'zone_name', type: 'TEXT', isPrimaryKey: false, isNotNull: true },
      { name: 'exit_at', type: 'TEXT', isPrimaryKey: false, isNotNull: false },
    ],
  },
];

describe('filterSchema', () => {
  it('returns all tables without auto-expanding when query is empty', () => {
    const res = filterSchema(SAMPLE_SCHEMA, '   ');
    expect(res).toHaveLength(3);
    expect(res.every((item) => item.autoExpand === false)).toBe(true);
    expect(res[0].visibleColumns).toHaveLength(4);
  });

  it('matches table names and keeps all columns visible for matched tables', () => {
    const res = filterSchema(SAMPLE_SCHEMA, 'access_');
    expect(res).toHaveLength(1);
    expect(res[0].table.name).toBe('access_events');
    expect(res[0].matchedByTable).toBe(true);
    expect(res[0].visibleColumns).toHaveLength(4);
  });

  it('matches column names case-insensitively and auto-expands matching tables', () => {
    const res = filterSchema(SAMPLE_SCHEMA, 'CALLER_ID');
    expect(res).toHaveLength(1);
    expect(res[0].table.name).toBe('call_logs');
    expect(res[0].matchedByTable).toBe(false);
    expect(res[0].autoExpand).toBe(true);
    expect(res[0].matchedColumnNames).toEqual(['caller_id']);
    expect(res[0].visibleColumns.map((c) => c.name)).toEqual(['caller_id']);
  });

  it('matches across multiple tables when a shared column name or FK target matches', () => {
    const res = filterSchema(SAMPLE_SCHEMA, 'suspect_id');
    expect(res.map((r) => r.table.name)).toEqual(['suspects', 'call_logs', 'access_events']);
    expect(res.every((r) => r.autoExpand)).toBe(true);
  });
});

describe('extractForeignKeyEdges & ER layout', () => {
  it('extracts valid foreign-key edges and formats SQL JOIN hints', () => {
    const edges = extractForeignKeyEdges(SAMPLE_SCHEMA);
    expect(edges).toHaveLength(2);
    expect(edges[0]).toEqual({
      id: 'call_logs.caller_id->suspects.suspect_id',
      sourceTable: 'call_logs',
      sourceColumn: 'caller_id',
      targetTable: 'suspects',
      targetColumn: 'suspect_id',
      joinHint: 'JOIN call_logs ON suspects.suspect_id = call_logs.caller_id',
    });
    expect(edges[1].joinHint).toBe(
      'JOIN access_events ON suspects.suspect_id = access_events.suspect_id'
    );
  });

  it('ignores dangling foreign keys pointing to non-existent tables', () => {
    const withDangling: TableSchema[] = [
      ...SAMPLE_SCHEMA,
      {
        name: 'orphans',
        rowCount: 1,
        columns: [
          {
            name: 'missing_ref',
            type: 'INTEGER',
            isPrimaryKey: false,
            isNotNull: false,
            foreignKey: { targetTable: 'ghost_table', targetColumn: 'id' },
          },
        ],
      },
    ];
    expect(extractForeignKeyEdges(withDangling)).toHaveLength(2);
  });

  it('computes non-overlapping initial positions placing hub table on the left', () => {
    const edges = extractForeignKeyEdges(SAMPLE_SCHEMA);
    const layout = computeInitialErLayout(SAMPLE_SCHEMA, edges);

    expect(layout.suspects.x).toBeLessThan(layout.call_logs.x);
    expect(layout.suspects.x).toBeLessThan(layout.access_events.x);
    expect(layout.call_logs.y).not.toBe(layout.access_events.y);
  });
});

describe('SQL formatting & helper utilities', () => {
  it('abbreviates common SQLite types cleanly', () => {
    expect(formatShortSqlType('INTEGER')).toBe('INT');
    expect(formatShortSqlType('VARCHAR(64)')).toBe('TEXT');
    expect(formatShortSqlType('TIMESTAMP')).toBe('TIME');
    expect(formatShortSqlType('REAL')).toBe('REAL');
  });

  it('builds table preview query and injects JOIN clauses cleanly', () => {
    expect(buildTablePreviewSql('call_logs')).toBe('SELECT * FROM call_logs LIMIT 20;');

    const withWhere = `SELECT * FROM suspects\nWHERE alibi_status IS NULL;`;
    expect(
      insertJoinClauseIntoSql(
        withWhere,
        'JOIN call_logs ON suspects.suspect_id = call_logs.caller_id'
      )
    ).toBe(
      `SELECT * FROM suspects\nJOIN call_logs ON suspects.suspect_id = call_logs.caller_id\nWHERE alibi_status IS NULL;`
    );

    expect(
      insertJoinClauseIntoSql(
        'SELECT * FROM suspects;',
        'JOIN access_events ON suspects.suspect_id = access_events.suspect_id'
      )
    ).toBe(
      `SELECT * FROM suspects\nJOIN access_events ON suspects.suspect_id = access_events.suspect_id;`
    );
  });
});
