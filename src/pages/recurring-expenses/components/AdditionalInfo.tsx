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
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { useReactSettings } from '$app/common/hooks/useReactSettings';
import { CurrencySelector } from '$app/components/CurrencySelector';
import { Card, Element } from '$app/components/cards';
import { InputField } from '$app/components/forms';
import { NumberInputField } from '$app/components/forms/NumberInputField';
import Toggle from '$app/components/forms/Toggle';
import { PaymentTypeSelector } from '$app/components/payment-types/PaymentTypeSelector';
import { useExpenseCurrencyConversion } from '$app/pages/expenses/common/hooks/useExpenseCurrencyConversion';
import { RecurringExpenseCardProps } from './Details';

export function AdditionalInfo(props: RecurringExpenseCardProps) {
  const [t] = useTranslation();
  const { recurringExpense, handleChange, errors } = props;

  const colors = useColorScheme();
  const reactSettings = useReactSettings();

  const {
    currencySeparators,
    convertCurrency,
    setConvertCurrency,
    onConvertedAmountChange,
  } = useExpenseCurrencyConversion(recurringExpense, handleChange);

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
