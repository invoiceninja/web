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
import {
  compareValues,
  parseNumericValue,
} from '$app/pages/reports/common/utils/sortingUtils';

describe('parseNumericValue', () => {
  test('returns numbers unchanged', () => {
    expect(parseNumericValue(42.5)).toBe(42.5);
  });

  test('parses values with a comma as decimal separator', () => {
    expect(parseNumericValue('200,00', ',')).toBe(200);
    expect(parseNumericValue('1.000,00', ',')).toBe(1000);
    expect(parseNumericValue('2.345,60', ',')).toBe(2345.6);
    expect(parseNumericValue('1.234.567,89', ',')).toBe(1234567.89);
    expect(parseNumericValue('-1.234,56', ',')).toBe(-1234.56);
    expect(parseNumericValue('1.000', ',')).toBe(1000);
  });

  test('parses values with a dot as decimal separator', () => {
    expect(parseNumericValue('200.00', '.')).toBe(200);
    expect(parseNumericValue('1,000.00', '.')).toBe(1000);
    expect(parseNumericValue('1,234,567.89', '.')).toBe(1234567.89);
    expect(parseNumericValue('1.500', '.')).toBe(1.5);
  });

  test('ignores currency symbols, spaces and apostrophes', () => {
    expect(parseNumericValue('1 000,00 €', ',')).toBe(1000);
    expect(parseNumericValue('1\u00A0000,00 €', ',')).toBe(1000);
    expect(parseNumericValue('$1,000.00', '.')).toBe(1000);
    expect(parseNumericValue("1'000.00", '.')).toBe(1000);
  });

  test('infers the decimal separator when none is given', () => {
    expect(parseNumericValue('200,00')).toBe(200);
    expect(parseNumericValue('1.000,00')).toBe(1000);
    expect(parseNumericValue('1,000.00')).toBe(1000);
    expect(parseNumericValue('12,3')).toBe(12.3);
    expect(parseNumericValue('1,000')).toBe(1000);
    expect(parseNumericValue('1.234.567')).toBe(1234567);
    expect(parseNumericValue('7')).toBe(7);
  });

  test('returns 0 for values without a number', () => {
    expect(parseNumericValue('')).toBe(0);
    expect(parseNumericValue('abc')).toBe(0);
  });
});

describe('compareValues', () => {
  test('sorts amounts formatted with a comma as decimal separator', () => {
    const values = ['1.000,00', '200,00', '12.000,00', '2.345,60'];

    const sorted = [...values].sort((a, b) =>
      compareValues(a, b, 'numeric', 'asc', ',')
    );

    expect(sorted).toEqual(['200,00', '1.000,00', '2.345,60', '12.000,00']);
  });
});
