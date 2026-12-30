/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

export interface ExpenseConversionState {
  id: string;
  amount: number;
  currency_id: string;
  invoice_currency_id: string;
  exchange_rate: number;
  foreign_amount: number;
}

export interface CurrencySnapshot {
  expenseId: string;
  currencyId: string;
  invoiceCurrencyId: string;
  amount: number;
  exchangeRate: number;
}

export type CurrencyRateLookup = (
  currencyId: string | number
) => { exchange_rate: number } | undefined;

export interface ConversionPatch {
  exchange_rate?: number;
  foreign_amount?: number;
}

export function createCurrencySnapshot(
  expense: ExpenseConversionState
): CurrencySnapshot {
  return {
    expenseId: expense.id,
    currencyId: expense.currency_id || '',
    invoiceCurrencyId: expense.invoice_currency_id || '',
    amount: expense.amount,
    exchangeRate: expense.exchange_rate,
  };
}

export function computeExpenseConversionPatch(
  prev: CurrencySnapshot | null,
  current: ExpenseConversionState,
  resolveCurrency: CurrencyRateLookup
): ConversionPatch | null {
  if (!prev || prev.expenseId !== current.id) {
    if (!current.id && !current.exchange_rate) {
      return {
        exchange_rate: 1,
      };
    }

    return null;
  }

  const currencyId = current.currency_id || '';
  const invoiceCurrencyId = current.invoice_currency_id || '';

  if (
    prev.currencyId !== currencyId ||
    prev.invoiceCurrencyId !== invoiceCurrencyId
  ) {
    if (invoiceCurrencyId && currencyId) {
      const convertCurrency = resolveCurrency(invoiceCurrencyId);
      const expenseCurrency = resolveCurrency(currencyId);

      if (
        convertCurrency &&
        expenseCurrency &&
        expenseCurrency.exchange_rate > 0
      ) {
        const exchangeRate =
          convertCurrency.exchange_rate / expenseCurrency.exchange_rate;

        return {
          exchange_rate: exchangeRate,
          foreign_amount: current.amount ? current.amount * exchangeRate : 0,
        };
      }

      return null;
    }

    return {
      exchange_rate: 1,
      foreign_amount: 0,
    };
  }

  if (prev.exchangeRate !== current.exchange_rate) {
    if (current.exchange_rate) {
      if (current.amount && invoiceCurrencyId) {
        return {
          foreign_amount: current.amount * current.exchange_rate,
        };
      }

      return null;
    }

    return {
      exchange_rate: 1,
      foreign_amount: current.amount && invoiceCurrencyId ? current.amount : 0,
    };
  }

  if (prev.amount !== current.amount) {
    if (current.exchange_rate && invoiceCurrencyId) {
      return {
        foreign_amount: current.amount * current.exchange_rate,
      };
    }

    if (current.foreign_amount !== 0) {
      return {
        foreign_amount: 0,
      };
    }

    return null;
  }

  return null;
}
