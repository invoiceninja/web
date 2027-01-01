/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { describe, expect, test } from 'vitest';
import { Cell } from '$app/pages/reports/common/components/Preview';
import {
  compareValues,
  NumberFormat,
  parseNumericValue,
  sumColumns,
} from '$app/pages/reports/common/utils/sortingUtils';

const EUR: NumberFormat = { decimalSeparator: ',', precision: 2 };
const USD: NumberFormat = { decimalSeparator: '.', precision: 2 };
const KWD: NumberFormat = { decimalSeparator: '.', precision: 3 };

function cell(identifier: string, display_value: string | number): Cell {
  return {
    entity: identifier.split('.')[0],
    id: identifier.split('.')[1],
    hashed_id: null,
    value: String(display_value),
    display_value,
    identifier,
  };
}

describe('parseNumericValue', () => {
  test('returns numbers unchanged', () => {
    expect(parseNumericValue(42.5, EUR)).toBe(42.5);
  });

  test('parses amounts formatted with the company currency (EUR)', () => {
    expect(parseNumericValue('200,00', EUR)).toBe(200);
    expect(parseNumericValue('1.247,06', EUR)).toBe(1247.06);
    expect(parseNumericValue('1.234.567,89', EUR)).toBe(1234567.89);
    expect(parseNumericValue('-1.234,56', EUR)).toBe(-1234.56);
  });

  test('parses raw decimal strings in an EUR company', () => {
    expect(parseNumericValue('1247.060000', EUR)).toBe(1247.06);
    expect(parseNumericValue('200.000000', EUR)).toBe(200);
    expect(parseNumericValue('0.500000', EUR)).toBe(0.5);
    expect(parseNumericValue('1247.06', EUR)).toBe(1247.06);
  });

  test('parses values in a client currency in an EUR company', () => {
    expect(parseNumericValue('200.00', EUR)).toBe(200);
    expect(parseNumericValue('$200.00', EUR)).toBe(200);
    expect(parseNumericValue('US$ 1,247.06', EUR)).toBe(1247.06);
  });

  test('parses values of zero decimal currencies as thousands', () => {
    expect(parseNumericValue('1,000', EUR)).toBe(1000);
    expect(parseNumericValue('1.000', EUR)).toBe(1000);
    expect(parseNumericValue('¥1,000', USD)).toBe(1000);
    expect(parseNumericValue('1.234.567', USD)).toBe(1234567);
  });

  test('parses three decimal amounts of a three decimal company currency', () => {
    expect(parseNumericValue('1.500', KWD)).toBe(1.5);
    expect(parseNumericValue('1,234.500', KWD)).toBe(1234.5);
    expect(parseNumericValue('1,000', KWD)).toBe(1000);
  });

  test('keeps the results of US formatted values', () => {
    for (const [value, expected] of [
      ['200.00', 200],
      ['1,247.06', 1247.06],
      ['1,234,567.89', 1234567.89],
      ['$1,000.00', 1000],
      ['1247.060000', 1247.06],
      ['7', 7],
    ] as const) {
      expect(parseNumericValue(value, USD)).toBe(expected);
      expect(parseNumericValue(value)).toBe(expected);
    }
  });

  test('ignores spaces and apostrophes', () => {
    expect(parseNumericValue('1 000,00 €', EUR)).toBe(1000);
    expect(parseNumericValue('1\u00A0000,00 €', EUR)).toBe(1000);
    expect(parseNumericValue("1'000.00", USD)).toBe(1000);
  });

  test('returns 0 for values without a number', () => {
    expect(parseNumericValue('', EUR)).toBe(0);
    expect(parseNumericValue('abc', EUR)).toBe(0);
  });
});

describe('sumColumns', () => {
  test('sums an EUR invoice report with formatted amounts, raw balances and a USD client', () => {
    const rows = [
      [
        cell('client.name', 'EUR client'),
        cell('invoice.amount', '1.000,00'),
        cell('client.balance', '1000.000000'),
      ],
      [
        cell('client.name', 'EUR client'),
        cell('invoice.amount', '247,06'),
        cell('client.balance', '247.060000'),
      ],
      [
        cell('client.name', 'USD client'),
        cell('invoice.amount', '200,00'),
        cell('client.balance', '200.00'),
      ],
      [
        cell('client.name', 'No balance'),
        cell('invoice.amount', ''),
        cell('client.balance', ''),
      ],
    ];

    const sums = sumColumns(
      rows,
      new Set(['invoice.amount', 'client.balance']),
      EUR
    );

    expect(sums['invoice.amount']).toBeCloseTo(1447.06, 2);
    expect(sums['client.balance']).toBeCloseTo(1447.06, 2);
    expect(sums['client.name']).toBeUndefined();
  });
});

describe('compareValues', () => {
  test('sorts amounts formatted with a comma as decimal separator', () => {
    const values = ['1.000,00', '200,00', '12.000,00', '2.345,60'];

    const sorted = [...values].sort((a, b) =>
      compareValues(a, b, 'numeric', 'asc', EUR)
    );

    expect(sorted).toEqual(['200,00', '1.000,00', '2.345,60', '12.000,00']);
  });

  test('sorts raw decimal strings in an EUR company', () => {
    const values = ['1247.060000', '200.000000', '15.500000'];

    const sorted = [...values].sort((a, b) =>
      compareValues(a, b, 'numeric', 'asc', EUR)
    );

    expect(sorted).toEqual(['15.500000', '200.000000', '1247.060000']);
  });
});
