/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { describe, expect, it } from 'vitest';
import {
  computeExpenseConversionPatch,
  createCurrencySnapshot,
  ExpenseConversionState,
} from '$app/pages/expenses/common/helpers/currency-conversion';

const rates: Record<string, { exchange_rate: number }> = {
  '1': { exchange_rate: 1 },
  '2': { exchange_rate: 0.8 },
  '3': { exchange_rate: 0.9 },
  '99': { exchange_rate: 0 },
};

const lookup = (id: string | number) => rates[String(id)];

function makeExpense(
  overrides: Partial<ExpenseConversionState> = {}
): ExpenseConversionState {
  return {
    id: 'exp-1',
    amount: 100,
    currency_id: '1',
    invoice_currency_id: '3',
    exchange_rate: 2.5,
    foreign_amount: 250,
    ...overrides,
  };
}

describe('computeExpenseConversionPatch', () => {
  it('preserves saved exchange_rate on initial load (#12)', () => {
    const expense = makeExpense();

    expect(computeExpenseConversionPatch(null, expense, lookup)).toBeNull();
  });

  it('initializes exchange_rate to 1 for a blank new expense on initial load', () => {
    const expense = makeExpense({
      id: '',
      exchange_rate: 0,
      invoice_currency_id: '',
      foreign_amount: 0,
    });

    expect(computeExpenseConversionPatch(null, expense, lookup)).toEqual({
      exchange_rate: 1,
    });
  });

  it('preserves exchange_rate for a cloned converted expense on initial load', () => {
    const expense = makeExpense({
      id: '',
      exchange_rate: 2.5,
      foreign_amount: 250,
    });

    expect(computeExpenseConversionPatch(null, expense, lookup)).toBeNull();
  });

  it('returns null for a saved expense with exchange_rate 0 on initial load', () => {
    const expense = makeExpense({
      id: 'exp-1',
      exchange_rate: 0,
      foreign_amount: 0,
    });

    expect(computeExpenseConversionPatch(null, expense, lookup)).toBeNull();
  });

  it('preserves saved exchange_rate when switching to a different expense', () => {
    const prev = createCurrencySnapshot(makeExpense({ id: 'exp-1' }));
    const next = makeExpense({
      id: 'exp-2',
      currency_id: '1',
      invoice_currency_id: '2',
      exchange_rate: 1.75,
      foreign_amount: 175,
    });

    expect(computeExpenseConversionPatch(prev, next, lookup)).toBeNull();
  });

  it('recalculates exchange_rate and foreign_amount when invoice_currency_id changes', () => {
    const prev = createCurrencySnapshot(
      makeExpense({ invoice_currency_id: '3' })
    );
    const next = makeExpense({ invoice_currency_id: '2' });

    expect(computeExpenseConversionPatch(prev, next, lookup)).toEqual({
      exchange_rate: 0.8,
      foreign_amount: 80,
    });
  });

  it('recalculates exchange_rate and foreign_amount when currency_id changes', () => {
    const prev = createCurrencySnapshot(
      makeExpense({ currency_id: '1', invoice_currency_id: '3' })
    );
    const next = makeExpense({ currency_id: '2', invoice_currency_id: '3' });

    expect(computeExpenseConversionPatch(prev, next, lookup)).toEqual({
      exchange_rate: 0.9 / 0.8,
      foreign_amount: 100 * (0.9 / 0.8),
    });
  });

  it('resets exchange_rate to 1 and foreign_amount to 0 when a currency is cleared', () => {
    const prev = createCurrencySnapshot(
      makeExpense({ invoice_currency_id: '3' })
    );

    expect(
      computeExpenseConversionPatch(
        prev,
        makeExpense({ invoice_currency_id: '' }),
        lookup
      )
    ).toEqual({
      exchange_rate: 1,
      foreign_amount: 0,
    });

    expect(
      computeExpenseConversionPatch(
        prev,
        makeExpense({ currency_id: '' }),
        lookup
      )
    ).toEqual({
      exchange_rate: 1,
      foreign_amount: 0,
    });
  });

  it('recalculates foreign_amount using the preserved exchange_rate when amount changes', () => {
    const prev = createCurrencySnapshot(
      makeExpense({ amount: 100, exchange_rate: 2.5 })
    );
    const next = makeExpense({ amount: 200, exchange_rate: 2.5 });

    expect(computeExpenseConversionPatch(prev, next, lookup)).toEqual({
      foreign_amount: 500,
    });
  });

  it('clears foreign_amount when amount changes and no invoice currency is selected', () => {
    const prev = createCurrencySnapshot(
      makeExpense({ amount: 100, invoice_currency_id: '', foreign_amount: 50 })
    );
    const next = makeExpense({
      amount: 200,
      invoice_currency_id: '',
      foreign_amount: 50,
    });

    expect(computeExpenseConversionPatch(prev, next, lookup)).toEqual({
      foreign_amount: 0,
    });
  });

  it('recalculates foreign_amount when exchange_rate changes and resets when cleared to 0', () => {
    const prev = createCurrencySnapshot(
      makeExpense({ amount: 100, exchange_rate: 2.5 })
    );

    expect(
      computeExpenseConversionPatch(
        prev,
        makeExpense({ amount: 100, exchange_rate: 3 }),
        lookup
      )
    ).toEqual({
      foreign_amount: 300,
    });

    expect(
      computeExpenseConversionPatch(
        prev,
        makeExpense({ amount: 100, exchange_rate: 0 }),
        lookup
      )
    ).toEqual({
      exchange_rate: 1,
      foreign_amount: 100,
    });

    expect(
      computeExpenseConversionPatch(
        prev,
        makeExpense({ amount: 100, invoice_currency_id: '', exchange_rate: 0 }),
        lookup
      )
    ).toEqual({
      exchange_rate: 1,
      foreign_amount: 0,
    });
  });

  it('returns null safely when currency rate is missing or zero', () => {
    const prev = createCurrencySnapshot(makeExpense({ currency_id: '1' }));

    expect(
      computeExpenseConversionPatch(
        prev,
        makeExpense({ currency_id: '99' }),
        lookup
      )
    ).toBeNull();

    expect(
      computeExpenseConversionPatch(
        prev,
        makeExpense({ currency_id: '999' }),
        lookup
      )
    ).toBeNull();
  });
});
