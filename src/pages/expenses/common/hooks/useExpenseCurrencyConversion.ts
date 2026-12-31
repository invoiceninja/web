/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useEffect, useRef, useState } from 'react';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { DecimalInputSeparators } from '$app/common/interfaces/decimal-number-input-separators';
import { useResolveCurrencySeparator } from '$app/pages/transactions/common/hooks/useResolveCurrencySeparator';
import {
  CurrencySnapshot,
  computeExpenseConversionPatch,
  createCurrencySnapshot,
  ExpenseConversionState,
} from '../helpers/currency-conversion';

export function useExpenseCurrencyConversion(
  expense: ExpenseConversionState | undefined,
  handleChange: (
    property: 'exchange_rate' | 'foreign_amount',
    value: number
  ) => void
) {
  const company = useCurrentCompany();
  const resolveCurrency = useResolveCurrency();
  const resolveCurrencySeparator = useResolveCurrencySeparator();

  const [currencySeparators, setCurrencySeparators] =
    useState<DecimalInputSeparators>({
      decimalSeparator: ',',
      precision: 2,
      thousandSeparator: '.',
    });

  const [convertCurrency, setConvertCurrency] = useState<boolean>();
  const prevSnapshotRef = useRef<CurrencySnapshot | null>(null);
  const prevConvertExpenseIdRef = useRef<string | null>(null);

  const onConvertedAmountChange = (value: number) => {
    const normalizedValue = Number.isNaN(value) ? 0 : value;

    if (expense && normalizedValue) {
      handleChange('foreign_amount', normalizedValue);

      if (expense.amount) {
        const nextRate = normalizedValue / expense.amount;

        if (prevSnapshotRef.current) {
          prevSnapshotRef.current = {
            ...prevSnapshotRef.current,
            exchangeRate: nextRate,
          };
        }

        handleChange('exchange_rate', nextRate);
      }
    } else {
      handleChange('foreign_amount', 0);
    }
  };

  useEffect(() => {
    if (!expense) {
      prevSnapshotRef.current = null;
      return;
    }

    if (expense.invoice_currency_id) {
      const resolvedCurrencySeparators = resolveCurrencySeparator(
        expense.invoice_currency_id
      );

      if (resolvedCurrencySeparators) {
        setCurrencySeparators(resolvedCurrencySeparators);
      }
    }

    const patch = computeExpenseConversionPatch(
      prevSnapshotRef.current,
      expense,
      resolveCurrency
    );

    prevSnapshotRef.current = createCurrencySnapshot({
      ...expense,
      ...(patch?.exchange_rate !== undefined && {
        exchange_rate: patch.exchange_rate,
      }),
      ...(patch?.foreign_amount !== undefined && {
        foreign_amount: patch.foreign_amount,
      }),
    });

    if (patch?.exchange_rate !== undefined) {
      handleChange('exchange_rate', patch.exchange_rate);
    }

    if (patch?.foreign_amount !== undefined) {
      handleChange('foreign_amount', patch.foreign_amount);
    }
  }, [
    expense?.id,
    expense?.currency_id,
    expense?.invoice_currency_id,
    expense?.amount,
    expense?.exchange_rate,
  ]);

  useEffect(() => {
    if (!expense) {
      prevConvertExpenseIdRef.current = null;
      return;
    }

    if (
      typeof convertCurrency === 'undefined' ||
      prevConvertExpenseIdRef.current !== expense.id
    ) {
      prevConvertExpenseIdRef.current = expense.id;
      setConvertCurrency(
        Boolean(company?.convert_expense_currency) ||
          Boolean(expense.foreign_amount) ||
          Boolean(expense.invoice_currency_id)
      );
    }
  }, [
    expense?.id,
    expense?.foreign_amount,
    expense?.invoice_currency_id,
    company?.convert_expense_currency,
  ]);

  return {
    currencySeparators,
    convertCurrency,
    setConvertCurrency,
    onConvertedAmountChange,
  };
}
