/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { blankLineItem } from '$app/common/constants/blank-line-item';
import { InclusiveTax } from '$app/common/helpers/invoices/inclusive-tax';
import {
  percentageOf,
  roundToPrecision,
} from '$app/common/helpers/invoices/round';
import { Client } from '$app/common/interfaces/client';
import { Expense } from '$app/common/interfaces/expense';
import {
  InvoiceItem,
  InvoiceItemType,
} from '$app/common/interfaces/invoice-item';

export function calculateExpenseTaxRate(
  expense: Expense,
  amount: number,
  defaultRate: number
): number {
  if (expense.calculate_tax_by_amount) {
    const taxAmount = Number(amount || 0);

    if (!taxAmount) {
      return 0;
    }

    const totalTaxAmount =
      Number(expense.tax_amount1 || 0) +
      Number(expense.tax_amount2 || 0) +
      Number(expense.tax_amount3 || 0);
    const taxableAmount = expense.uses_inclusive_taxes
      ? expense.amount - totalTaxAmount
      : expense.amount;

    if (
      !expense.amount ||
      Math.abs(taxableAmount) < 1e-10 ||
      expense.amount * taxableAmount <= 0
    ) {
      return 0;
    }

    const rate = (taxAmount / taxableAmount) * 100;

    return Math.abs(rate) < 1e-6 ? 0 : roundToPrecision(rate, 6);
  }

  return defaultRate;
}

export function resolveInvoiceCurrencyId(
  client?: Partial<
    Pick<Client, 'settings' | 'group_settings' | 'group_settings_id'>
  >,
  companyCurrencyId?: string
): string | undefined {
  if (!client) {
    return undefined;
  }

  if (client.settings?.currency_id) {
    return client.settings.currency_id;
  }

  if (client.group_settings?.settings?.currency_id) {
    return client.group_settings.settings.currency_id;
  }

  if (client.group_settings_id && !client.group_settings) {
    return undefined;
  }

  return companyCurrencyId;
}

function usesForeignExpenseAmount(
  expense: Expense,
  invoiceCurrencyId?: string
): boolean {
  if (invoiceCurrencyId) {
    return (
      expense.currency_id !== invoiceCurrencyId && expense.foreign_amount > 0
    );
  }

  return expense.foreign_amount > 0;
}

export function resolveExpenseBaseAmount(
  expense: Expense,
  invoiceCurrencyId?: string
): number {
  return usesForeignExpenseAmount(expense, invoiceCurrencyId)
    ? expense.foreign_amount
    : expense.amount;
}

export function resolveExpenseLineCurrencyId(
  expense: Expense,
  invoiceCurrencyId?: string,
  companyCurrencyId?: string
): string | undefined {
  if (usesForeignExpenseAmount(expense, invoiceCurrencyId)) {
    return (
      expense.invoice_currency_id ||
      invoiceCurrencyId ||
      expense.currency_id ||
      companyCurrencyId
    );
  }

  return invoiceCurrencyId || expense.currency_id || companyCurrencyId;
}

export function convertExpenseAmountForInvoice(
  expense: Expense,
  baseAmount: number,
  targetUsesInclusiveTaxes: boolean,
  precision = 2
): number {
  const expenseUsesInclusive = Boolean(expense.uses_inclusive_taxes);
  const invoiceUsesInclusive = Boolean(targetUsesInclusiveTaxes);

  if (expenseUsesInclusive === invoiceUsesInclusive) {
    return baseAmount;
  }

  const scale =
    baseAmount !== expense.amount && expense.amount > 0
      ? baseAmount / expense.amount
      : 1;

  if (expenseUsesInclusive && !invoiceUsesInclusive) {
    if (expense.calculate_tax_by_amount) {
      const totalTax =
        (Number(expense.tax_amount1 || 0) +
          Number(expense.tax_amount2 || 0) +
          Number(expense.tax_amount3 || 0)) *
        scale;

      return roundToPrecision(baseAmount - totalTax, precision);
    }

    return InclusiveTax.backout(
      baseAmount,
      [expense.tax_rate1 || 0, expense.tax_rate2 || 0, expense.tax_rate3 || 0],
      precision
    ).net;
  }

  if (expense.calculate_tax_by_amount) {
    const totalTax =
      (Number(expense.tax_amount1 || 0) +
        Number(expense.tax_amount2 || 0) +
        Number(expense.tax_amount3 || 0)) *
      scale;

    return roundToPrecision(baseAmount + totalTax, precision);
  }

  const totalTax = [
    expense.tax_rate1 || 0,
    expense.tax_rate2 || 0,
    expense.tax_rate3 || 0,
  ].reduce(
    (sum, rate) => sum + (rate ? percentageOf(baseAmount, rate, precision) : 0),
    0
  );

  return roundToPrecision(baseAmount + totalTax, precision);
}

interface BuildExpenseLineItemParams {
  expense: Expense;
  targetUsesInclusiveTaxes: boolean;
  invoiceCurrencyId?: string;
  precision?: number;
}

export function buildExpenseLineItem({
  expense,
  targetUsesInclusiveTaxes,
  invoiceCurrencyId,
  precision = 2,
}: BuildExpenseLineItemParams): InvoiceItem {
  const baseAmount = resolveExpenseBaseAmount(expense, invoiceCurrencyId);
  const cost = convertExpenseAmountForInvoice(
    expense,
    baseAmount,
    targetUsesInclusiveTaxes,
    precision
  );

  return {
    ...blankLineItem(),
    type_id: InvoiceItemType.Product,
    cost,
    quantity: 1,
    product_key: expense?.category?.name ?? '',
    notes: expense.public_notes,
    line_total: cost,
    expense_id: expense.id,
    tax_name1: expense.tax_name1,
    tax_rate1: calculateExpenseTaxRate(
      expense,
      expense.tax_amount1,
      expense.tax_rate1
    ),
    tax_name2: expense.tax_name2,
    tax_rate2: calculateExpenseTaxRate(
      expense,
      expense.tax_amount2,
      expense.tax_rate2
    ),
    tax_name3: expense.tax_name3,
    tax_rate3: calculateExpenseTaxRate(
      expense,
      expense.tax_amount3,
      expense.tax_rate3
    ),
    custom_value1: expense.custom_value1,
    custom_value2: expense.custom_value2,
    custom_value3: expense.custom_value3,
    custom_value4: expense.custom_value4,
  };
}
