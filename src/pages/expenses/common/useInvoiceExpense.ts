/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useSetAtom } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { route } from '$app/common/helpers/route';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useInvoiceEditorPaths } from '$app/common/hooks/useInvoiceEditor';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { Expense } from '$app/common/interfaces/expense';
import { Invoice } from '$app/common/interfaces/invoice';
import { useBlankInvoiceQuery } from '$app/common/queries/invoices';
import { invoiceAtom } from '$app/pages/invoices/common/atoms';
import {
  buildExpenseLineItem,
  calculateExpenseTaxRate,
  resolveExpenseLineCurrencyId,
} from './helpers/expense-line-item';

interface Params {
  onlyAddToInvoice?: boolean;
}
export function useInvoiceExpense(params?: Params) {
  const invoicePaths = useInvoiceEditorPaths();
  const navigate = useNavigate();
  const company = useCurrentCompany();
  const resolveCurrency = useResolveCurrency();

  const { data } = useBlankInvoiceQuery();

  const setInvoice = useSetAtom(invoiceAtom);

  const { onlyAddToInvoice } = params || {};

  const getPrecision = (expense: Expense, invoiceCurrencyId?: string) => {
    const currencyId = resolveExpenseLineCurrencyId(
      expense,
      invoiceCurrencyId,
      company?.settings.currency_id
    );

    return currencyId ? (resolveCurrency(currencyId)?.precision ?? 2) : 2;
  };

  const create = (expenses: Expense[]) => {
    if (onlyAddToInvoice) {
      setInvoice((current) => {
        if (!current) {
          return current;
        }

        const invoiceCurrencyId = current.client?.settings.currency_id;
        const targetUsesInclusiveTaxes = Boolean(current.uses_inclusive_taxes);

        return {
          ...current,
          line_items: [
            ...current.line_items,
            ...expenses.map((expense) =>
              buildExpenseLineItem({
                expense,
                targetUsesInclusiveTaxes,
                invoiceCurrencyId,
                precision: getPrecision(expense, invoiceCurrencyId),
              })
            ),
          ],
        };
      });

      return;
    }

    if (data) {
      const invoice: Invoice = { ...data };

      invoice.date = expenses[0]?.date;
      invoice.client_id = expenses[0]?.client_id;
      invoice.uses_inclusive_taxes = Boolean(expenses[0]?.uses_inclusive_taxes);
      invoice.project_id = expenses[0]?.project_id;
      invoice.vendor_id = expenses[0]?.vendor_id;

      const lineItems = expenses.map((expense) =>
        buildExpenseLineItem({
          expense,
          targetUsesInclusiveTaxes: Boolean(invoice.uses_inclusive_taxes),
          precision: getPrecision(expense),
        })
      );

      setInvoice({ ...invoice, line_items: lineItems });

      navigate(
        route(
          `${invoicePaths.create}?table=products&action=invoice_expense`,
          {}
        )
      );
    }
  };

  return {
    create,
    calculatedTaxRate: calculateExpenseTaxRate,
  };
}
