/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useReactSettings } from '$app/common/hooks/useReactSettings';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { DecimalInputSeparators } from '$app/common/interfaces/decimal-number-input-separators';
import { CurrencySelector } from '$app/components/CurrencySelector';
import { Card, Element } from '$app/components/cards';
import { InputField } from '$app/components/forms';
import { NumberInputField } from '$app/components/forms/NumberInputField';
import Toggle from '$app/components/forms/Toggle';
import { PaymentTypeSelector } from '$app/components/payment-types/PaymentTypeSelector';
import {
  CurrencySnapshot,
  computeExpenseConversionPatch,
  createCurrencySnapshot,
} from '$app/pages/expenses/common/helpers/currency-conversion';
import { useResolveCurrencySeparator } from '$app/pages/transactions/common/hooks/useResolveCurrencySeparator';
import { RecurringExpenseCardProps } from './Details';

export function AdditionalInfo(props: RecurringExpenseCardProps) {
  const [t] = useTranslation();
  const { recurringExpense, handleChange, errors } = props;

  const colors = useColorScheme();
  const company = useCurrentCompany();
  const reactSettings = useReactSettings();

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

  const isMarkPaid = () => {
    return (
      Boolean(recurringExpense?.payment_type_id) ||
      Boolean(recurringExpense?.payment_date) ||
      Boolean(recurringExpense?.transaction_reference)
    );
  };

  const onMarkPaid = (checked: boolean) => {
    if (!checked) {
      handleChange('payment_date', '');
      handleChange('payment_type_id', '');
      handleChange('transaction_reference', '');

      return;
    }

    handleChange('payment_date', dayjs().format('YYYY-MM-DD'));
  };

  const onConvertedAmountChange = (value: number) => {
    const normalizedValue = Number.isNaN(value) ? 0 : value;

    if (recurringExpense && normalizedValue) {
      handleChange('foreign_amount', normalizedValue);

      if (recurringExpense.amount) {
        const nextRate = normalizedValue / recurringExpense.amount;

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
    if (!recurringExpense) {
      prevSnapshotRef.current = null;
      return;
    }

    if (recurringExpense.invoice_currency_id) {
      const resolvedCurrencySeparators = resolveCurrencySeparator(
        recurringExpense.invoice_currency_id
      );

      if (resolvedCurrencySeparators) {
        setCurrencySeparators(resolvedCurrencySeparators);
      }
    }

    const patch = computeExpenseConversionPatch(
      prevSnapshotRef.current,
      recurringExpense,
      resolveCurrency
    );

    prevSnapshotRef.current = createCurrencySnapshot({
      ...recurringExpense,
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
    recurringExpense?.id,
    recurringExpense?.currency_id,
    recurringExpense?.invoice_currency_id,
    recurringExpense?.amount,
    recurringExpense?.exchange_rate,
  ]);

  useEffect(() => {
    if (!recurringExpense) {
      prevConvertExpenseIdRef.current = null;
      return;
    }

    if (
      typeof convertCurrency === 'undefined' ||
      prevConvertExpenseIdRef.current !== recurringExpense.id
    ) {
      prevConvertExpenseIdRef.current = recurringExpense.id;
      setConvertCurrency(
        Boolean(company?.convert_expense_currency) ||
          Boolean(recurringExpense.foreign_amount) ||
          Boolean(recurringExpense.invoice_currency_id)
      );
    }
  }, [
    recurringExpense?.id,
    recurringExpense?.foreign_amount,
    recurringExpense?.invoice_currency_id,
    company?.convert_expense_currency,
  ]);

  return (
    <Card
      title={t('additional_info')}
      isLoading={!recurringExpense}
      className="shadow-sm"
      style={{ borderColor: colors.$24 }}
      headerStyle={{ borderColor: colors.$20 }}
    >
      {recurringExpense && (
        <Element
          leftSide={t('should_be_invoiced')}
          leftSideHelp={t('mark_invoiceable_help')}
        >
          <Toggle
            checked={recurringExpense.should_be_invoiced}
            onChange={(value) => handleChange('should_be_invoiced', value)}
            cypressRef="shouldBeInvoicedToggle"
          />
        </Element>
      )}

      {recurringExpense && (
        <Element leftSide={t('mark_paid')} leftSideHelp={t('mark_paid_help')}>
          <Toggle
            checked={isMarkPaid()}
            onChange={onMarkPaid}
            cypressRef="markPaidToggle"
          />
        </Element>
      )}

      {recurringExpense && isMarkPaid() && (
        <Element leftSide={t('payment_type')}>
          <PaymentTypeSelector
            value={recurringExpense.payment_type_id}
            onChange={(id) => handleChange('payment_type_id', id)}
            errorMessage={errors?.errors.payment_type_id}
          />
        </Element>
      )}

      {recurringExpense && isMarkPaid() && (
        <Element leftSide={t('date')}>
          <InputField
            type="date"
            value={recurringExpense.payment_date}
            onValueChange={(date) => handleChange('payment_date', date)}
            errorMessage={errors?.errors.payment_date}
          />
        </Element>
      )}

      {recurringExpense && isMarkPaid() && (
        <Element leftSide={t('transaction_reference')}>
          <InputField
            value={recurringExpense.transaction_reference}
            onValueChange={(date) =>
              handleChange('transaction_reference', date)
            }
            errorMessage={errors?.errors.transaction_reference}
          />
        </Element>
      )}

      {recurringExpense && (
        <Element
          leftSide={t('convert_currency')}
          leftSideHelp={t('convert_expense_currency_help')}
        >
          <Toggle
            checked={convertCurrency || false}
            onChange={(value: boolean) => setConvertCurrency(value)}
            cypressRef="convertCurrencyToggle"
          />
        </Element>
      )}

      {recurringExpense && convertCurrency && (
        <>
          <Element leftSide={t('currency')}>
            <CurrencySelector
              value={recurringExpense.invoice_currency_id}
              onChange={(id) => handleChange('invoice_currency_id', id)}
              dismissable
              errorMessage={errors?.errors.invoice_currency_id}
            />
          </Element>

          <Element leftSide={t('exchange_rate')}>
            <NumberInputField
              value={recurringExpense.exchange_rate || ''}
              onValueChange={(value) => {
                const parsed = parseFloat(value);
                handleChange(
                  'exchange_rate',
                  Number.isNaN(parsed) ? 0 : parsed
                );
              }}
              errorMessage={errors?.errors.exchange_rate}
              disablePrecision
            />
          </Element>

          <Element leftSide={t('converted_amount')}>
            <NumberInputField
              border
              precision={
                reactSettings?.number_precision &&
                reactSettings?.number_precision > 0 &&
                reactSettings?.number_precision <= 100
                  ? reactSettings.number_precision
                  : currencySeparators?.precision || 2
              }
              className="auto"
              value={(recurringExpense.foreign_amount || 0).toString()}
              onValueChange={(value: string) => {
                const parsed = parseFloat(value);
                onConvertedAmountChange(Number.isNaN(parsed) ? 0 : parsed);
              }}
              errorMessage={errors?.errors.foreign_amount}
              disablePrecision
            />
          </Element>
        </>
      )}

      {recurringExpense && (
        <Element
          leftSide={t('add_documents_to_invoice')}
          leftSideHelp={t('add_documents_to_invoice_help')}
        >
          <Toggle
            checked={recurringExpense.invoice_documents}
            onChange={(value) => handleChange('invoice_documents', value)}
            cypressRef="addDocumentsToInvoiceToggle"
          />
        </Element>
      )}
    </Card>
  );
}
