import { describe, expect, it } from 'vitest';
import {
  MAX_ROWS_PER_TABLE,
  formatSqlLiteral,
  generateTableSql,
  importCsvTable,
  importJsonTable,
  inferColumnType,
  parseCsvMatrix,
  sanitizeSqlIdentifier,
} from './tableImporter';

describe('tableImporter', () => {
  describe('sanitizeSqlIdentifier', () => {
    it('normalizes filenames, camelCase, spaces, punctuation, and reserved keywords', () => {
      expect(sanitizeSqlIdentifier('Access Logs (2026).csv', 'table')).toBe(
        'access_logs_2026'
      );
      expect(sanitizeSqlIdentifier('badgeId', 'column')).toBe('badge_id');
      expect(sanitizeSqlIdentifier('123records.json', 'table')).toBe(
        't_123records'
      );
      expect(sanitizeSqlIdentifier('order', 'table')).toBe('order_data');
      expect(sanitizeSqlIdentifier('select', 'column')).toBe('select_val');
      expect(sanitizeSqlIdentifier('sqlite_master.csv', 'table')).toBe(
        'user_sqlite_master'
      );
      expect(sanitizeSqlIdentifier('   ', 'column')).toBe('col');
    });
  });

  describe('parseCsvMatrix & importCsvTable', () => {
    it('handles quoted fields, embedded commas, escaped quotes, CRLF/LF, BOM, and NULLs', () => {
      const csv =
        '\uFEFF"Badge ID", "Full Name", Notes, Clearance, Balance\r\n' +
        '00412,"Vance, ""Elena""","Said ""hello"", then left",3,125.50\r\n' +
        '00518,Marcus Bell,NULL,4,\r\n' +
        '00999,"O\'Connor, Liam","",2,0.75\n';

      const matrix = parseCsvMatrix(csv);
      expect(matrix).toHaveLength(4);
      expect(matrix[1][1]).toBe('Vance, "Elena"');
      expect(matrix[1][2]).toBe('Said "hello", then left');

      const imported = importCsvTable(csv, 'Staff Roster.csv');
      expect(imported.ok).toBe(true);
      if (!imported.ok) return;

      const { table } = imported;
      expect(table.name).toBe('staff_roster');
      expect(table.columns.map((c) => c.name)).toEqual([
        'badge_id',
        'full_name',
        'notes',
        'clearance',
        'balance',
      ]);

      // Leading-zero badge codes stay TEXT so "00412" is not truncated to 412
      expect(table.columns.map((c) => c.type)).toEqual([
        'TEXT',
        'TEXT',
        'TEXT',
        'INTEGER',
        'REAL',
      ]);

      // Unique badge_id auto-selected as PK
      expect(table.columns[0].isPrimaryKey).toBe(true);

      // NULL and "" normalize to null
      expect(table.rows[1].notes).toBeNull();
      expect(table.rows[1].balance).toBeNull();
      expect(table.rows[2].notes).toBeNull();
      expect(table.rows[2].full_name).toBe("O'Connor, Liam");
    });

    it('trims tables exceeding MAX_ROWS_PER_TABLE with a calm warning', () => {
      const header = 'id,label\n';
      const rows = Array.from(
        { length: MAX_ROWS_PER_TABLE + 25 },
        (_, i) => `${i + 1},Row ${i + 1}`
      ).join('\n');

      const imported = importCsvTable(header + rows, 'large_dump.csv');
      expect(imported.ok).toBe(true);
      if (!imported.ok) return;

      expect(imported.table.rows).toHaveLength(MAX_ROWS_PER_TABLE);
      expect(imported.warnings.length).toBeGreaterThan(0);
    });
  });

  describe('importJsonTable', () => {
    it('unions keys across objects so missing keys become NULL and infers types', () => {
      const json = JSON.stringify([
        { eventId: 1, actor: 'Elena', amount: 42.5 },
        { eventId: 2, actor: 'Marcus', memo: "O'Brien's keycard", amount: 'NULL' },
        { eventId: 3, actor: '', memo: 'Checked vault' },
      ]);

      const imported = importJsonTable(json, 'vaultEvents.json');
      expect(imported.ok).toBe(true);
      if (!imported.ok) return;

      const { table } = imported;
      expect(table.name).toBe('vault_events');
      expect(table.columns.map((c) => c.name)).toEqual([
        'event_id',
        'actor',
        'amount',
        'memo',
      ]);
      expect(table.columns.map((c) => c.type)).toEqual([
        'INTEGER',
        'TEXT',
        'REAL',
        'TEXT',
      ]);

      expect(table.rows[0].memo).toBeNull();
      expect(table.rows[1].amount).toBeNull();
      expect(table.rows[2].actor).toBeNull();
      expect(table.rows[2].amount).toBeNull();
    });

    it('rejects non-array JSON cleanly', () => {
      const imported = importJsonTable('{"a": 1}', 'bad.json');
      expect(imported.ok).toBe(false);
    });
  });

  describe('inferColumnType & generateTableSql', () => {
    it('infers INTEGER, REAL, TEXT accurately and escapes single quotes in SQL', () => {
      expect(inferColumnType([1, 2, null, '45'])).toBe('INTEGER');
      expect(inferColumnType([1, 2.5, null])).toBe('REAL');
      expect(inferColumnType(['0042', '0091'])).toBe('TEXT');
      expect(inferColumnType([null, null])).toBe('TEXT');

      expect(formatSqlLiteral("O'Connor's Badge", 'TEXT')).toBe(
        "'O''Connor''s Badge'"
      );
      expect(formatSqlLiteral(null, 'INTEGER')).toBe('NULL');
      expect(formatSqlLiteral(42, 'INTEGER')).toBe('42');
      expect(formatSqlLiteral(3.14, 'REAL')).toBe('3.14');
    });

    it('emits CREATE TABLE with PK/FK in parent-first order and escaped INSERTs', () => {
      const parent = importCsvTable(
        'badge_id,name\nB-101,Elena\nB-202,"O\'Neil, Marcus"',
        'staff.csv'
      );
      const child = importJsonTable(
        JSON.stringify([
          { log_id: 1, badge_id: 'B-202', note: "Used 'override'" },
        ]),
        'logs.json'
      );
      expect(parent.ok && child.ok).toBe(true);
      if (!parent.ok || !child.ok) return;

      // Wire FK from child.badge_id -> staff.badge_id, pass child first to verify topological ordering
      child.table.columns[1].foreignKey = {
        targetTable: 'staff',
        targetColumn: 'badge_id',
      };

      const sql = generateTableSql([child.table, parent.table]);
      expect(sql.indexOf('CREATE TABLE staff')).toBeLessThan(
        sql.indexOf('CREATE TABLE logs')
      );
      expect(sql).toContain('badge_id TEXT PRIMARY KEY');
      expect(sql).toContain('FOREIGN KEY (badge_id) REFERENCES staff(badge_id)');
      expect(sql).toContain("'O''Neil, Marcus'");
      expect(sql).toContain("'Used ''override'''");
    });
  });
});
