export type SortDirection = 'asc' | 'desc';

export interface TableSortState {
  column: string;
  direction: SortDirection;
}

const STRICT_NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

function isNullish(value: unknown): boolean {
  return value === null || value === undefined;
}

function toStrictFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || !STRICT_NUMBER_PATTERN.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Cycles column sort state: none -> asc -> desc -> none.
 * Clicking a different column starts at 'asc'.
 */
export function cycleSortState(
  current: TableSortState | null,
  column: string
): TableSortState | null {
  if (!current || current.column !== column) {
    return { column, direction: 'asc' };
  }
  if (current.direction === 'asc') {
    return { column, direction: 'desc' };
  }
  return null;
}

/**
 * NULL-safe mixed-type comparator:
 * - NULL / undefined values ALWAYS sort to the bottom regardless of sort direction.
 * - Finite numbers (and strict numeric pairs) sort numerically.
 * - Strings & ISO dates sort lexicographically (case-insensitive, with deterministic tie-breaker).
 * - Mixed numeric vs non-numeric text: numeric values sort before text in asc (and after in desc).
 */
export function compareCellValues(
  a: unknown,
  b: unknown,
  direction: SortDirection
): number {
  const aNull = isNullish(a);
  const bNull = isNullish(b);

  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;

  const multiplier = direction === 'asc' ? 1 : -1;

  const numA = toStrictFiniteNumber(a);
  const numB = toStrictFiniteNumber(b);

  if (numA !== null && numB !== null) {
    if (numA !== numB) {
      return (numA - numB) * multiplier;
    }
    return 0;
  }

  // Mixed number vs non-numeric string: keep numbers grouped before text in asc
  if (numA !== null && numB === null) {
    return -1 * multiplier;
  }
  if (numA === null && numB !== null) {
    return 1 * multiplier;
  }

  const strA = String(a);
  const strB = String(b);
  const lowerA = strA.toLowerCase();
  const lowerB = strB.toLowerCase();

  if (lowerA < lowerB) return -1 * multiplier;
  if (lowerA > lowerB) return 1 * multiplier;
  if (strA < strB) return -1 * multiplier;
  if (strA > strB) return 1 * multiplier;
  return 0;
}

/**
 * Pure, non-mutating client-side table sorter preserving original row order on ties.
 */
export function sortRowsByColumn<T>(
  rows: readonly T[],
  sort: TableSortState | null,
  getCellValue: (row: T, column: string) => unknown
): T[] {
  if (!sort) return [...rows];

  const indexed = rows.map((row, index) => ({ row, index }));
  indexed.sort((left, right) => {
    const cmp = compareCellValues(
      getCellValue(left.row, sort.column),
      getCellValue(right.row, sort.column),
      sort.direction
    );
    return cmp !== 0 ? cmp : left.index - right.index;
  });

  return indexed.map((entry) => entry.row);
}
