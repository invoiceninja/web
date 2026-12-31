/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { FormikProps } from 'formik';
import { useTranslation } from 'react-i18next';
import { date } from '$app/common/helpers';
import { route } from '$app/common/helpers/route';
import { useFormatMoney } from '$app/common/hooks/money/useFormatMoney';
import { useCurrentCompanyDateFormats } from '$app/common/hooks/useCurrentCompanyDateFormats';
import { useDisableNavigation } from '$app/common/hooks/useDisableNavigation';
import { useInvoiceEditorPaths } from '$app/common/hooks/useInvoiceEditor';
import { Invoice } from '$app/common/interfaces/invoice';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { DataTableColumns } from '$app/components/DataTable';
import { DynamicLink } from '$app/components/DynamicLink';
import {
  DataTableColumnsExtended,
  useAllInvoiceColumns,
} from '$app/pages/invoices/common/hooks/useInvoiceColumns';
import { PaymentOnCreation } from '../..';
import { TableNumberInputField } from '../components/TableNumberInputField';

export interface ApplyInvoice {
  _id: string;
  amount: number;
  number: string;
  balance: number;
  invoice_id: string;
}

interface UseApplyInvoiceTableColumnsProps {
  payment: PaymentOnCreation | undefined;
  errors: ValidationBag | undefined;
  formik?: FormikProps<{ invoices: ApplyInvoice[] }>;
  isApplyPage?: boolean;
  onInvoiceAmountChange?: (invoiceId: string, amount: number) => void;
}

export function useApplyInvoiceTableColumns({
  payment,
  errors,
  formik,
  isApplyPage = false,
  onInvoiceAmountChange,
}: UseApplyInvoiceTableColumnsProps): DataTableColumns<Invoice> {
  const invoicePaths = useInvoiceEditorPaths();
  const invoiceColumns = useAllInvoiceColumns();
  type InvoiceColumns = (typeof invoiceColumns)[number];

  const [t] = useTranslation();

  const { dateFormat } = useCurrentCompanyDateFormats();

  const formatMoney = useFormatMoney();
  const disableNavigation = useDisableNavigation();

  const columns: DataTableColumnsExtended<Invoice, InvoiceColumns> = [
    {
      column: 'number',
      id: 'number',
      label: t('number'),
      format: (value, invoice) => (
        <DynamicLink
          to={route(invoicePaths.edit, { id: invoice.id })}
          renderSpan={disableNavigation('invoice', invoice)}
        >
          {value}
        </DynamicLink>
      ),
    },
    {
      column: 'date',
      id: 'date',
      label: t('date'),
      format: (value) => date(value, dateFormat),
    },
    {
      column: 'balance',
      id: 'balance',
      label: t('balance'),
      format: (value, invoice) =>
        formatMoney(
          value,
          invoice?.client?.country_id,
          invoice?.client?.settings.currency_id
        ),
    },
    {
      column: 'received',
      id: 'id',
      label: t('received'),
      format: (_, invoice) => {
        let invoiceIndex = -1;

        if (isApplyPage) {
          invoiceIndex =
            formik?.values.invoices.findIndex(
              (p) => p.invoice_id === invoice.id
            ) ?? -1;
        } else {
          invoiceIndex =
            payment?.invoices.findIndex((p) => p.invoice_id === invoice.id) ??
            -1;
        }

        return (
          <TableNumberInputField
            value={
              (isApplyPage
                ? formik?.values.invoices.find(
                    (p) => p.invoice_id === invoice.id
                  )?.amount
                : payment?.invoices.find((p) => p.invoice_id === invoice.id)
                    ?.amount) || 0
            }
            onValueChange={(value) => {
              if (invoiceIndex === -1) return;

              const nextAmount = isNaN(parseFloat(value))
                ? 0
                : parseFloat(value);

              onInvoiceAmountChange?.(invoice.id, nextAmount);

              formik?.setFieldValue(
                `invoices.${invoiceIndex}.amount`,
                parseFloat(value)
              );
            }}
            disabled={invoiceIndex === -1}
            errorMessage={[
              ...(errors?.errors[`invoices.${invoiceIndex}.amount`] || []),
              ...(errors?.errors[`invoices.${invoiceIndex}.invoice_id`] || []),
            ]}
          />
        );
      },
    },
  ];

  return columns;
}
