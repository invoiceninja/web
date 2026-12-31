/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2021. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import collect from 'collect.js';
import { useAtom } from 'jotai';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { v4 } from 'uuid';
import { useColorScheme } from '$app/common/colors';
import { endpoint } from '$app/common/helpers';
import { useClientResolver } from '$app/common/hooks/clients/useClientResolver';
import { useCreditResolver } from '$app/common/hooks/credits/useCreditResolver';
import { useInvoiceResolver } from '$app/common/hooks/invoices/useInvoiceResolver';
import { useFormatMoney } from '$app/common/hooks/money/useFormatMoney';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { usePaymentTypes } from '$app/common/hooks/usePaymentTypes';
import { useTitle } from '$app/common/hooks/useTitle';
import { Client } from '$app/common/interfaces/client';
import { Credit } from '$app/common/interfaces/credit';
import { Invoice } from '$app/common/interfaces/invoice';
import { Payment } from '$app/common/interfaces/payment';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { useBlankPaymentQuery } from '$app/common/queries/payments';
import { Banner } from '$app/components/Banner';
import { Container } from '$app/components/Container';
import { ConvertCurrency } from '$app/components/ConvertCurrency';
import { CustomField } from '$app/components/CustomField';
import { Card, Element } from '$app/components/cards';
import { Divider } from '$app/components/cards/Divider';
import { ClientSelector } from '$app/components/clients/ClientSelector';
import { DataTable } from '$app/components/DataTable';
import { ErrorMessage } from '$app/components/ErrorMessage';
import { InputField, InputLabel, SelectField } from '$app/components/forms';
import { NumberInputField } from '$app/components/forms/NumberInputField';
import Toggle from '$app/components/forms/Toggle';
import { InvoiceSelector } from '$app/components/invoices/InvoiceSelector';
import { Default } from '$app/components/layouts/Default';
import { usePaymentTypeSelectProps } from '$app/components/payment-types/usePaymentTypeSelectProps';
import { paymentAtom } from '../common/atoms';
import { useApplyInvoiceTableColumns } from '../common/hooks/useApplyInvoiceTableColumns';
import { TableTotalFooter } from './components/TableTotalFooter';
import {
  type AllocationTracking,
  applyCreditAmountEdit,
  applyCreditSelection,
  applyInvoiceAmountEdit,
  applyInvoiceSelection,
  applyPaymentAmountEdit,
  calculateImpliedPaymentAmount,
  createAllocationTracking,
  getDefaultAllocationAmount,
  preparePaymentForSave,
  rebalancePaymentCredits,
  resetAllocationTracking,
} from './helpers/invoice-selection';
import { useCreditColumns } from './hooks/useCreditColumns';
import { useSave } from './hooks/useSave';

export interface PaymentOnCreation
  extends Omit<Payment, 'invoices' | 'credits'> {
  invoices: PaymentInvoice[];
  credits: PaymentCredit[];
}

interface PaymentInvoice {
  _id: string;
  amount: number;
  invoice_id: string;
}

interface PaymentCredit {
  _id: string;
  amount: number;
  credit_id: string;
}

export default function Create() {
  const { documentTitle } = useTitle('create_payment');

  const [t] = useTranslation();
  const [searchParams] = useSearchParams();

  const hasCapturedPreSelection = useRef<boolean>(false);
  const hasInvoiceTableSelection = useRef<boolean>(false);
  const hasCreditTableSelection = useRef<boolean>(false);

  const pages = [
    { name: t('payments'), href: '/payments' },
    { name: t('new_payment'), href: '/payments/create' },
  ];

  const colors = useColorScheme();
  const company = useCurrentCompany();
  const clientResolver = useClientResolver();
  const creditResolver = useCreditResolver();
  const invoiceResolver = useInvoiceResolver();
  const formatMoney = useFormatMoney();

  const paymentTypes = usePaymentTypes();

  const [payment, setPayment] = useAtom(paymentAtom);
  const [errors, setErrors] = useState<ValidationBag>();
  const [isFormBusy, setIsFormBusy] = useState<boolean>(false);
  const [sendEmail, setSendEmail] = useState(
    company?.settings?.client_manual_payment_notification
  );
  const [convertCurrency, setConvertCurrency] = useState(false);

  const paymentTypeSelectProps = usePaymentTypeSelectProps(payment?.type_id);

  const [initialEndpoints, setInitialEndpoints] = useState<{
    invoices: string;
    credits: string;
  }>({
    invoices: '',
    credits: '',
  });

  const [preSelectedInvoiceIds, setPreSelectedInvoiceIds] = useState<string[]>(
    []
  );
  const [preSelectedCreditIds, setPreSelectedCreditIds] = useState<string[]>(
    () => {
      if (searchParams.has('credit')) {
        return [searchParams.get('credit') as string];
      }

      if (searchParams.get('action') === 'apply' && payment?.credits.length) {
        return payment.credits.map((credit) => credit.credit_id);
      }

      return [];
    }
  );
  const [resolvedClient, setResolvedClient] = useState<Client>();

  const { data: blankPayment } = useBlankPaymentQuery();

  const allocationTrackingRef = useRef<AllocationTracking>(
    createAllocationTracking(payment?.invoices, payment?.credits)
  );

  const isApplyCreditFlow = useMemo(
    () => searchParams.has('credit') || searchParams.get('action') === 'apply',
    [searchParams]
  );

  const creditColumns = useCreditColumns({
    payment,
    errors,
    onCreditAmountChange: (creditId, nextAmount) =>
      setPayment(
        (current) =>
          current &&
          applyCreditAmountEdit(
            current,
            creditId,
            nextAmount,
            allocationTrackingRef.current
          )
      ),
  });
  const invoiceColumns = useApplyInvoiceTableColumns({
    payment,
    errors,
    onInvoiceAmountChange: (invoiceId, nextAmount) =>
      setPayment(
        (current) =>
          current &&
          applyInvoiceAmountEdit(
            current,
            invoiceId,
            nextAmount,
            allocationTrackingRef.current
          )
      ),
  });

  useEffect(() => {
    setPayment((current) => {
      let value = current;

      if (
        searchParams.get('action') !== 'enter' &&
        searchParams.get('action') !== 'apply'
      ) {
        value = undefined;
      }

      if (typeof blankPayment !== 'undefined' && typeof value === 'undefined') {
        value = {
          ...blankPayment.data.data,
          invoices: [],
          credits: [],
          client_id: '',
          type_id: company?.settings?.payment_type_id ?? '',
        };
      }

      return value;
    });

    if (searchParams.has('client')) {
      setPayment(
        (current) =>
          current && {
            ...current,
            client_id: searchParams.get('client') as string,
          }
      );
    }

    if (searchParams.has('client') && searchParams.has('invoice')) {
      invoiceResolver
        .find(searchParams.get('invoice') as string)
        .then((invoice) => {
          const defaultAmount = getDefaultAllocationAmount(invoice);
          allocationTrackingRef.current.invoiceDefaults.set(
            invoice.id,
            defaultAmount
          );

          setPayment((current) => {
            if (!current) {
              return current;
            }

            const nextInvoices = [
              {
                _id: v4(),
                invoice_id: invoice.id,
                amount: defaultAmount,
              },
            ];

            return {
              ...current,
              invoices: nextInvoices,
              credits: rebalancePaymentCredits({
                credits: current.credits,
                selectedInvoices: nextInvoices,
                paymentAmount: current.amount,
                creditDefaultAmounts:
                  allocationTrackingRef.current.creditDefaults,
                manualCreditIds: allocationTrackingRef.current.manualCreditIds,
              }),
            };
          });
        });
    }

    if (searchParams.has('client') && searchParams.has('credit')) {
      creditResolver
        .find(searchParams.get('credit') as string)
        .then((credit) => {
          const defaultAmount = getDefaultAllocationAmount(credit);
          allocationTrackingRef.current.creditDefaults.set(
            credit.id,
            defaultAmount
          );

          setPayment((current) => {
            if (!current) {
              return current;
            }

            const nextCredits = rebalancePaymentCredits({
              credits: [
                {
                  _id: v4(),
                  credit_id: credit.id,
                  amount: defaultAmount,
                },
              ],
              selectedInvoices: current.invoices,
              paymentAmount: current.amount,
              creditDefaultAmounts:
                allocationTrackingRef.current.creditDefaults,
              manualCreditIds: allocationTrackingRef.current.manualCreditIds,
            });

            return {
              ...current,
              credits: nextCredits,
            };
          });
        });
    }

    if (searchParams.has('type')) {
      setPayment(
        (current) =>
          current && { ...current, type_id: searchParams.get('type') ?? '' }
      );
    }
  }, [blankPayment]);

  useEffect(() => {
    if (hasCapturedPreSelection.current) {
      return;
    }

    if (searchParams.has('invoice')) {
      hasCapturedPreSelection.current = true;

      setPreSelectedInvoiceIds([searchParams.get('invoice') as string]);

      return;
    }

    if (searchParams.get('action') === 'enter' && payment?.invoices.length) {
      hasCapturedPreSelection.current = true;

      setPreSelectedInvoiceIds(
        payment.invoices.map((invoice) => invoice.invoice_id)
      );
    }
  }, [payment?.invoices, searchParams]);

  useEffect(() => {
    let isCurrent = true;

    if (!payment?.client_id) {
      setResolvedClient(undefined);
      return;
    }

    clientResolver.find(payment.client_id).then((client) => {
      if (isCurrent) {
        setResolvedClient(client);
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [payment?.client_id]);

  useEffect(() => {
    if (
      payment?.client_id &&
      (searchParams.get('client') === payment?.client_id ||
        !searchParams.get('client'))
    ) {
      const withInvoices = preSelectedInvoiceIds.join(',');
      const withCredits = preSelectedCreditIds.join(',');

      setInitialEndpoints({
        invoices: `/api/v1/invoices?include=client&payable=${
          payment?.client_id
        }&per_page=100&sort=date|desc&per_page=1000${
          withInvoices ? `&with=${withInvoices}` : ''
        }`,
        credits: `/api/v1/credits?include=client&client_id=${
          payment?.client_id
        }&per_page=100&applicable=true${
          withCredits ? `&with=${withCredits}` : ''
        }`,
      });
    }
  }, [
    payment?.client_id,
    searchParams,
    preSelectedInvoiceIds,
    preSelectedCreditIds,
  ]);

  useEffect(() => {
    return () => {
      setInitialEndpoints({
        invoices: '',
        credits: '',
      });

      resetAllocationTracking(allocationTrackingRef.current);
      setPayment(undefined);
    };
  }, []);

  const handleChange = <
    TField extends keyof PaymentOnCreation,
    TValue extends PaymentOnCreation[TField],
  >(
    field: TField,
    value: TValue
  ) => {
    setPayment((current) => current && { ...current, [field]: value });
  };

  const onSubmit = useSave({ setErrors, setIsFormBusy, isFormBusy });

  const isPrefilledFlow = useMemo(() => {
    const action = searchParams.get('action');

    return (
      searchParams.has('invoice') || action === 'enter' || isApplyCreditFlow
    );
  }, [searchParams, isApplyCreditFlow]);

  const impliedPaymentAmount = useMemo(() => {
    if (!payment || payment.amount) {
      return null;
    }

    return calculateImpliedPaymentAmount(payment.invoices, payment.credits);
  }, [payment]);

  const invoiceSelectorEndpoint = useMemo(
    () =>
      endpoint(
        `/api/v1/invoices?include=client&filter_deleted_clients=true&sort=date|desc${
          payment?.client_id ? `&payable=${payment.client_id}` : '&payable=true'
        }`
      ),
    [payment?.client_id]
  );

  return (
    <Default
      title={documentTitle}
      breadcrumbs={pages}
      onSaveClick={() =>
        payment &&
        onSubmit(
          preparePaymentForSave(payment) as unknown as Payment,
          sendEmail
        )
      }
      disableSaveButton={!payment || isFormBusy}
      aboveMainContainer={
        Boolean(payment && payment.amount < 0) && (
          <Banner variant="orange" style={{ borderColor: colors.$5 }}>
            {t('negative_payment_warning')}
          </Banner>
        )
      }
    >
      <Container breadcrumbs={[]}>
        <Card
          title={t('enter_payment')}
          className="shadow-sm"
          style={{ borderColor: colors.$24 }}
          headerStyle={{ borderColor: colors.$20 }}
        >
          <Element leftSide={t('client')}>
            <ClientSelector
              onChange={(client) => {
                setInitialEndpoints({
                  invoices: '',
                  credits: '',
                });

                hasInvoiceTableSelection.current = false;
                hasCreditTableSelection.current = false;
                setPreSelectedInvoiceIds([]);
                setPreSelectedCreditIds([]);
                resetAllocationTracking(allocationTrackingRef.current);

                setTimeout(() => {
                  handleChange('client_id', client?.id as string);
                  handleChange(
                    'currency_id',
                    client?.settings.currency_id || '1'
                  );
                  handleChange('invoices', []);
                  handleChange('credits', []);
                }, 25);
              }}
              onClearButtonClick={() => {
                hasInvoiceTableSelection.current = false;
                hasCreditTableSelection.current = false;
                setPreSelectedInvoiceIds([]);
                setPreSelectedCreditIds([]);
                resetAllocationTracking(allocationTrackingRef.current);
                handleChange('client_id', '');
                handleChange('currency_id', '');
                handleChange('invoices', []);
                handleChange('credits', []);
              }}
              errorMessage={errors?.errors.client_id}
              defaultValue={payment?.client_id}
              value={payment?.client_id}
              readonly={isPrefilledFlow}
              initiallyVisible={!payment?.client_id}
            />
          </Element>

          <div className="flex items-center px-5 sm:px-6 py-1">
            <div
              className="flex-1 border-b"
              style={{ borderColor: colors.$21 }}
            />
            <span
              className="px-4 text-xs font-medium uppercase"
              style={{ color: colors.$22, opacity: 0.8 }}
            >
              {t('or')}
            </span>
            <div
              className="flex-1 border-b"
              style={{ borderColor: colors.$21 }}
            />
          </div>

          <Element leftSide={t('invoice')}>
            <InvoiceSelector
              value={preSelectedInvoiceIds[0] ?? ''}
              endpoint={invoiceSelectorEndpoint}
              onChange={(invoice) => {
                setInitialEndpoints({
                  invoices: '',
                  credits: '',
                });

                hasInvoiceTableSelection.current = false;
                hasCreditTableSelection.current = false;
                setPreSelectedInvoiceIds([invoice.id]);
                setPreSelectedCreditIds([]);
                resetAllocationTracking(allocationTrackingRef.current);

                const defaultAmount = getDefaultAllocationAmount(invoice);
                allocationTrackingRef.current.invoiceDefaults.set(
                  invoice.id,
                  defaultAmount
                );

                setTimeout(() => {
                  handleChange('client_id', invoice.client_id);
                  handleChange(
                    'currency_id',
                    invoice.client?.settings.currency_id || '1'
                  );
                  handleChange('credits', []);
                  handleChange('invoices', [
                    {
                      _id: v4(),
                      invoice_id: invoice.id,
                      amount: defaultAmount,
                    },
                  ]);
                }, 25);
              }}
              onClearButtonClick={() => {
                setPreSelectedInvoiceIds([]);
                allocationTrackingRef.current.invoiceDefaults.clear();
                setPayment(
                  (current) =>
                    current &&
                    applyInvoiceSelection(
                      current,
                      [],
                      allocationTrackingRef.current,
                      {
                        capToCredits: isApplyCreditFlow,
                        createId: v4,
                      }
                    )
                );
              }}
              clearButton={Boolean(preSelectedInvoiceIds.length)}
            />
          </Element>

          <Element
            leftSide={t('amount_received')}
            leftSideHelp={t('amount_received_help')}
          >
            <NumberInputField
              value={payment?.amount || ''}
              placeholder={
                impliedPaymentAmount !== null
                  ? String(
                      formatMoney(
                        impliedPaymentAmount,
                        resolvedClient?.country_id,
                        resolvedClient?.settings.currency_id ||
                          payment?.currency_id
                      )
                    )
                  : undefined
              }
              onValueChange={(value) => {
                const nextAmount = isNaN(parseFloat(value))
                  ? 0
                  : parseFloat(value);

                setPayment(
                  (current) =>
                    current &&
                    applyPaymentAmountEdit(
                      current,
                      nextAmount,
                      allocationTrackingRef.current,
                      { capToCredits: isApplyCreditFlow }
                    )
                );
              }}
              errorMessage={errors?.errors.amount}
              changeOverride
            />
          </Element>

          {payment?.client_id && <Divider />}

          {payment?.client_id && initialEndpoints.invoices && (
            <div className="block px-4 sm:px-6 mt-4">
              <DataTable<Invoice>
                resource="invoice"
                queryIdentificator="/api/v1/invoices"
                endpoint={initialEndpoints.invoices}
                columns={invoiceColumns}
                onSelectedResourcesChange={(selectedResources) => {
                  if (selectedResources.length > 0) {
                    hasInvoiceTableSelection.current = true;
                  } else {
                    if (hasInvoiceTableSelection.current) {
                      setPreSelectedInvoiceIds([]);
                    }

                    hasInvoiceTableSelection.current = false;
                  }

                  setPayment(
                    (current) =>
                      current &&
                      applyInvoiceSelection(
                        current,
                        selectedResources,
                        allocationTrackingRef.current,
                        {
                          capToCredits: isApplyCreditFlow,
                          createId: v4,
                        }
                      )
                  );
                }}
                withoutPagination
                withoutStatusFilter
                withoutAllBulkActions
                preSelected={preSelectedInvoiceIds}
                emptyState={
                  <div className="flex items-center justify-center pt-2">
                    <span className="text-sm" style={{ color: colors.$17 }}>
                      {t('no_invoices_found')}
                    </span>
                  </div>
                }
                beforeFilterInput={<InputLabel>{t('invoices')}</InputLabel>}
                styleOptions={{
                  withoutBottomBorder: Boolean(payment?.invoices.length),
                }}
                withoutBottomPadding={Boolean(payment?.invoices.length)}
                withoutBottomRounding={Boolean(payment?.invoices.length)}
              />

              <TableTotalFooter resource="invoice" payment={payment} />
            </div>
          )}

          {errors?.errors.invoices && (
            <div className="px-6">
              <ErrorMessage className="mt-2">
                {errors?.errors.invoices}
              </ErrorMessage>
            </div>
          )}

          {payment?.client_id && <Divider />}

          {payment?.client_id && initialEndpoints.credits && (
            <div className="block px-4 sm:px-6 mt-4">
              <DataTable<Credit>
                resource="credit"
                queryIdentificator="/api/v1/credits"
                endpoint={initialEndpoints.credits}
                columns={creditColumns}
                onSelectedResourcesChange={(selectedResources) => {
                  if (selectedResources.length > 0) {
                    hasCreditTableSelection.current = true;

                    setPayment(
                      (current) =>
                        current &&
                        applyCreditSelection(
                          current,
                          selectedResources,
                          allocationTrackingRef.current,
                          {
                            capToCredits: isApplyCreditFlow,
                            createId: v4,
                          }
                        )
                    );
                  } else if (hasCreditTableSelection.current) {
                    setPreSelectedCreditIds([]);
                    hasCreditTableSelection.current = false;

                    setPayment(
                      (current) =>
                        current &&
                        applyCreditSelection(
                          current,
                          [],
                          allocationTrackingRef.current,
                          {
                            capToCredits: isApplyCreditFlow,
                            createId: v4,
                          }
                        )
                    );
                  }
                }}
                withoutPagination
                withoutStatusFilter
                withoutAllBulkActions
                preSelected={preSelectedCreditIds}
                emptyState={
                  <div className="flex items-center justify-center py-2">
                    <span className="text-sm" style={{ color: colors.$17 }}>
                      {t('no_credits_found')}
                    </span>
                  </div>
                }
                beforeFilterInput={<InputLabel>{t('credits')}</InputLabel>}
                styleOptions={{
                  withoutBottomBorder: Boolean(payment?.credits.length),
                }}
                withoutBottomPadding={Boolean(payment?.credits.length)}
                withoutBottomRounding={Boolean(payment?.credits.length)}
              />

              <TableTotalFooter resource="credit" payment={payment} />
            </div>
          )}

          {errors?.errors.credits && (
            <div className="px-6">
              <ErrorMessage className="mt-2">
                {errors?.errors.credits}
              </ErrorMessage>
            </div>
          )}

          {payment?.client_id && <Divider />}

          <Element leftSide={t('payment_date')}>
            <InputField
              type="date"
              id="date"
              value={payment?.date}
              onValueChange={(value) => handleChange('date', value)}
              errorMessage={errors?.errors.date}
            />
          </Element>

          <Element leftSide={t('payment_type')}>
            <SelectField
              value={payment?.type_id}
              onValueChange={(value) => handleChange('type_id', value)}
              errorMessage={errors?.errors.type_id}
              withBlank
              customSelector
              {...paymentTypeSelectProps}
            >
              {paymentTypes.map(([key, value], index) => (
                <option value={key} key={index}>
                  {value}
                </option>
              ))}
            </SelectField>
          </Element>

          <Element leftSide={t('transaction_reference')}>
            <InputField
              id="transaction_reference"
              onValueChange={(value) =>
                handleChange('transaction_reference', value)
              }
              errorMessage={errors?.errors.transaction_reference}
            />
          </Element>

          <Element leftSide={t('private_notes')}>
            <InputField
              element="textarea"
              id="private_notes"
              onValueChange={(value) => handleChange('private_notes', value)}
              errorMessage={errors?.errors.private_notes}
            />
          </Element>

          {company?.custom_fields?.payment1 && (
            <CustomField
              field="payment1"
              defaultValue={payment?.custom_value1}
              value={company?.custom_fields?.payment1}
              onValueChange={(value) =>
                handleChange('custom_value1', value.toString())
              }
            />
          )}

          {company?.custom_fields?.payment2 && (
            <CustomField
              field="payment2"
              defaultValue={payment?.custom_value2}
              value={company?.custom_fields?.payment2}
              onValueChange={(value) =>
                handleChange('custom_value2', value.toString())
              }
            />
          )}

          {company?.custom_fields?.payment3 && (
            <CustomField
              field="payment3"
              defaultValue={payment?.custom_value3}
              value={company?.custom_fields?.payment3}
              onValueChange={(value) =>
                handleChange('custom_value3', value.toString())
              }
            />
          )}

          {company?.custom_fields?.payment4 && (
            <CustomField
              field="payment4"
              defaultValue={payment?.custom_value4}
              value={company?.custom_fields?.payment4}
              onValueChange={(value) =>
                handleChange('custom_value4', value.toString())
              }
            />
          )}

          <Element leftSide={t('send_email')}>
            <Toggle checked={sendEmail} onChange={setSendEmail} />
          </Element>

          <Element leftSide={t('convert_currency')}>
            <Toggle
              checked={Boolean(payment?.exchange_currency_id)}
              onChange={(value) => {
                setConvertCurrency(value);

                if (!value) handleChange('exchange_currency_id', '');
                else handleChange('exchange_currency_id', '1');

                handleChange('exchange_rate', 1);
              }}
            />
          </Element>

          {convertCurrency && payment && (
            <ConvertCurrency
              exchangeRate={payment.exchange_rate.toString() || '1'}
              exchangeCurrencyId={payment.exchange_currency_id}
              currencyId={payment.currency_id || '1'}
              amount={
                (collect(payment?.invoices).sum('amount') as number) +
                (payment?.amount ?? 0)
              }
              onChange={(exchangeRate, exchangeCurrencyId) => {
                handleChange('exchange_rate', exchangeRate);
                handleChange('exchange_currency_id', exchangeCurrencyId);
              }}
              onExchangeRateChange={(value) =>
                handleChange('exchange_rate', value)
              }
            />
          )}
        </Card>
      </Container>
    </Default>
  );
}
