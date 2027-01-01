import { Cell } from '../components/Preview';
import { numberFormattableColumns } from '../constants/columns';

export type SortDirection = 'asc' | 'desc';

export interface SortConfig {
  column: string;
  direction: SortDirection;
  sortType?: SortType;
}

export type SortType =
  | 'natural'
  | 'numeric'
  | 'date'
  | 'boolean'
  | 'currency'
  | 'case-sensitive'
  | 'case-insensitive';

function naturalCompare(a: string, b: string): number {
  const ax: (string | number)[] = [];
  const bx: (string | number)[] = [];

  a.replace(/(\d+)|(\D+)/g, (_, arg1, arg2) => {
    ax.push(arg1 ? parseInt(arg1, 10) : arg2);
    return '';
  });

  b.replace(/(\d+)|(\D+)/g, (_, arg1, arg2) => {
    bx.push(arg1 ? parseInt(arg1, 10) : arg2);
    return '';
  });

  for (let i = 0; i < Math.max(ax.length, bx.length); i++) {
    const aVal = ax[i];
    const bVal = bx[i];

    if (aVal === undefined) return -1;
    if (bVal === undefined) return 1;

    if (typeof aVal === 'number' && typeof bVal === 'number') {
      if (aVal !== bVal) return aVal - bVal;
    } else {
      const strA = String(aVal).toLowerCase();
      const strB = String(bVal).toLowerCase();
      if (strA !== strB) return strA < strB ? -1 : 1;
    }
  }

  return 0;
}

export function extractDisplayValue(cell: Cell): string | number {
  const { display_value } = cell;

  if (typeof display_value === 'number') {
    return display_value;
  }

  if (typeof display_value === 'string') {
    return display_value;
  }

  if (typeof display_value === 'object' && display_value !== null) {
    if ('props' in display_value && display_value.props?.children) {
      return String(display_value.props.children);
    }
  }

  return String(display_value);
}

function parseDateValue(value: string | number): number {
  if (typeof value === 'number') return value;

  const date = new Date(value);
  if (!isNaN(date.getTime())) {
    return date.getTime();
  }

  return new Date(0).getTime();
}

/**
 * The company currency's number format. Report values are not all formatted
 * with it: the API returns amounts formatted with the company currency
 * ("1.234,56" for EUR), raw decimal strings ("1234.560000") and values in a
 * client's currency side by side, so it only settles ambiguous values.
 */
export interface NumberFormat {
  decimalSeparator?: string;
  precision?: number;
}

/**
 * Finds the decimal separator of a value that contains only digits, "-",
 * "." and ",". When both "." and "," appear, the last one is the decimal
 * separator. A single separator that repeats is a thousands separator.
 * A single separator followed by exactly three digits ("1,000", "1.500")
 * is a thousands separator, unless the company currency has three decimals
 * and uses that separator for them.
 */
function inferDecimalSeparator(
  value: string,
  format?: NumberFormat
): string | undefined {
  const lastComma = value.lastIndexOf(',');
  const lastDot = value.lastIndexOf('.');

  if (lastComma > -1 && lastDot > -1) {
    return lastComma > lastDot ? ',' : '.';
  }

  if (lastComma === -1 && lastDot === -1) {
    return undefined;
  }

  const separator = lastComma > -1 ? ',' : '.';
  const parts = value.split(separator);

  if (parts.length > 2) {
    return undefined;
  }

  if (parts[1].length === 3) {
    return format?.precision === 3 && format.decimalSeparator === separator
      ? separator
      : undefined;
  }

  return separator;
}

/**
 * Parses a numeric report value, whichever of the formats above it uses.
 * Currency symbols, spaces and apostrophes are ignored.
 */
export function parseNumericValue(
  value: string | number,
  format?: NumberFormat
): number {
  if (typeof value === 'number') return value;

  const cleaned = String(value).replace(/[^\d,.-]/g, '');
  const separator = inferDecimalSeparator(cleaned, format);

  const normalized = separator
    ? cleaned
        .split(separator)
        .map((part) => part.replace(/[,.]/g, ''))
        .join('.')
    : cleaned.replace(/[,.]/g, '');

  const num = parseFloat(normalized);
  return isNaN(num) ? 0 : num;
}

/**
 * Sums the given columns over the rows, as shown in the preview's totals row.
 */
export function sumColumns(
  rows: Cell[][],
  identifiers: Set<string>,
  format?: NumberFormat
): Record<string, number> {
  const sums: Record<string, number> = {};

  identifiers.forEach((identifier) => {
    sums[identifier] = 0;
  });

  rows.forEach((row) => {
    row.forEach((cell) => {
      if (!identifiers.has(cell.identifier)) {
        return;
      }

      const value = extractDisplayValue(cell);

      if (value === '' || value === null || value === undefined) {
        return;
      }

      sums[cell.identifier] += parseNumericValue(value, format);
    });
  });

  return sums;
}

export function detectSortType(
  column: string,
  sampleValue: string | number
): SortType {
  // If the value is already a number type, sort numerically
  if (typeof sampleValue === 'number') {
    return 'numeric';
  }

  // Check column names that should be numeric
  if (numberFormattableColumns.some((col) => column.endsWith(col))) {
    return 'numeric';
  }

  // Check for date columns
  if (
    column.includes('date') ||
    column.includes('_at') ||
    column.includes('created') ||
    column.includes('updated')
  ) {
    return 'date';
  }

  // For string values, detect the type
  if (typeof sampleValue === 'string') {
    // Boolean check
    if (sampleValue === 'true' || sampleValue === 'false') {
      return 'boolean';
    }

    // Currency check (starts with currency symbol)
    if (/^[$\u20AC\u00A3\u00A5]/.test(sampleValue)) {
      return 'currency';
    }

    // Remove common formatting from numbers (commas, spaces)
    const cleaned = sampleValue.replace(/[,\s]/g, '').trim();

    // Check if it's a pure numeric string (including decimals and negatives)
    // Examples: "123", "123.45", "-123", "-123.45", "1,234.56"
    if (cleaned !== '' && /^-?\d+(\.\d+)?$/.test(cleaned)) {
      return 'numeric';
    }

    // If it contains both letters and numbers (like "Invoice-123", "Room 2A")
    // This is for natural sorting
    if (/\d/.test(sampleValue) && /[a-zA-Z]/.test(sampleValue)) {
      return 'natural';
    }

    // Pure numeric strings without formatting
    if (/^\d+$/.test(sampleValue.trim())) {
      return 'numeric';
    }
  }

  // Default to case-insensitive text sorting
  return 'case-insensitive';
}

export function compareValues(
  a: string | number,
  b: string | number,
  sortType: SortType = 'case-insensitive',
  direction: SortDirection = 'asc',
  format?: NumberFormat
): number {
  let result = 0;

  switch (sortType) {
    case 'natural':
      result = naturalCompare(String(a), String(b));
      break;

    case 'numeric':
    case 'currency':
      result = parseNumericValue(a, format) - parseNumericValue(b, format);
      break;

    case 'date':
      result = parseDateValue(a) - parseDateValue(b);
      break;

    case 'boolean': {
      const aBool = String(a).toLowerCase() === 'true' ? 1 : 0;
      const bBool = String(b).toLowerCase() === 'true' ? 1 : 0;
      result = aBool - bBool;
      break;
    }

    case 'case-sensitive':
      result = String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
      break;

    case 'case-insensitive':
    default:
      result =
        String(a).toLowerCase() < String(b).toLowerCase()
          ? -1
          : String(a).toLowerCase() > String(b).toLowerCase()
            ? 1
            : 0;
      break;
  }

  return direction === 'desc' ? -result : result;
}

export function sortRows(
  rows: Cell[][],
  sortConfigs: SortConfig[],
  format?: NumberFormat
): Cell[][] {
  if (sortConfigs.length === 0) return rows;

  return [...rows].sort((rowA, rowB) => {
    for (const config of sortConfigs) {
      const cellA = rowA.find((cell) => cell.identifier === config.column);
      const cellB = rowB.find((cell) => cell.identifier === config.column);

      if (!cellA || !cellB) continue;

      const valueA = extractDisplayValue(cellA);
      const valueB = extractDisplayValue(cellB);

      const sortType = config.sortType || detectSortType(config.column, valueA);

      const result = compareValues(
        valueA,
        valueB,
        sortType,
        config.direction,
        format
      );

      if (result !== 0) return result;
    }

    return 0;
  });
}

export function groupRows(
  rows: Cell[][],
  groupByColumn: string
): Map<string, Cell[][]> {
  const groups = new Map<string, Cell[][]>();

  rows.forEach((row) => {
    const cell = row.find((c) => c.identifier === groupByColumn);
    if (!cell) return;

    const key = String(extractDisplayValue(cell));
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)!.push(row);
  });

  return groups;
}
