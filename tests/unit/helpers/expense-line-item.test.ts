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
import { InvoiceSum } from '$app/common/helpers/invoices/invoice-sum';
import { InvoiceSumInclusive } from '$app/common/helpers/invoices/invoice-sum-inclusive';
import { Currency } from '$app/common/interfaces/currency';
import { Expense } from '$app/common/interfaces/expense';
import { Invoice } from '$app/common/interfaces/invoice';
import {
  buildExpenseLineItem,
  resolveExpenseLineCurrencyId,
} from '$app/pages/expenses/common/helpers/expense-line-item';
import currencies from '../../helpers/data/currencies';
import baseInvoice from '../../helpers/data/invoice';

const USD = currencies[0];
const JPY: Currency = { ...USD, id: '19', code: 'JPY', precision: 0 };

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'exp-1',
    user_id: 'user-1',
    assigned_user_id: '',
    vendor_id: '',
    invoice_id: '',
    client_id: 'client-1',
    bank_id: '',
    invoice_currency_id: '',
    expense_currency_id: '1',
    currency_id: '1',
    category_id: '',
    payment_type_id: '',
    recurring_expense_id: '',
    is_deleted: false,
    should_be_invoiced: true,
    invoice_documents: false,
    amount: 113,
    foreign_amount: 0,
    exchange_rate: 1,
    tax_name1: 'VAT',
    tax_rate1: 13,
    tax_name2: '',
    tax_rate2: 0,
    tax_name3: '',
    tax_rate3: 0,
    private_notes: '',
    public_notes: 'Expense notes',
    transaction_reference: '',
    transaction_id: '',
    date: '2026-12-01',
    number: '0001',
    payment_date: '',
    custom_value1: '',
    custom_value2: '',
    custom_value3: '',
    custom_value4: '',
    updated_at: 0,
    archived_at: 0,
    created_at: 0,
    project_id: '',
    tax_amount1: 0,
    tax_amount2: 0,
    tax_amount3: 0,
    uses_inclusive_taxes: true,
    calculate_tax_by_amount: false,
    entity_type: 'expenses',
    documents: [],
    ...overrides,
  };
}

function makeInvoice(
  lineItem: ReturnType<typeof buildExpenseLineItem>,
  usesInclusiveTaxes: boolean
): Invoice {
  return {
    ...structuredClone(baseInvoice),
    uses_inclusive_taxes: usesInclusiveTaxes,
    discount: 0,
    is_amount_discount: false,
    tax_name1: '',
    tax_rate1: 0,
    tax_name2: '',
    tax_rate2: 0,
    tax_name3: '',
    tax_rate3: 0,
    custom_surcharge1: 0,
    custom_surcharge2: 0,
    custom_surcharge3: 0,
    custom_surcharge4: 0,
    line_items: [lineItem],
  };
}

describe('buildExpenseLineItem', () => {
  it('converts a tax-inclusive expense to net cost on a tax-exclusive invoice (#10)', () => {
    const expense = makeExpense({
      amount: 113,
      tax_name1: 'VAT',
      tax_rate1: 13,
      uses_inclusive_taxes: true,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
      precision: 2,
    });

    expect(lineItem.cost).toBe(100);
    expect(lineItem.line_total).toBe(100);
    expect(lineItem.tax_rate1).toBe(13);

    const sum = new InvoiceSum(makeInvoice(lineItem, false), USD).build();

    expect(sum.getTotalTaxes()).toBe(13);
    expect(sum.getTotal()).toBe(113);
  });

  it('converts a tax-exclusive expense to gross cost on a tax-inclusive invoice', () => {
    const expense = makeExpense({
      amount: 100,
      tax_name1: 'VAT',
      tax_rate1: 13,
      uses_inclusive_taxes: false,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
      precision: 2,
    });

    expect(lineItem.cost).toBe(113);
    expect(lineItem.line_total).toBe(113);
    expect(lineItem.tax_rate1).toBe(13);

    const sum = new InvoiceSumInclusive(
      makeInvoice(lineItem, true),
      USD
    ).build();

    expect(sum.getTotalTaxes()).toBe(13);
    expect(sum.getTotal()).toBe(113);
  });

  it('keeps cost unchanged when expense and invoice share the same tax mode', () => {
    const inclusiveItem = buildExpenseLineItem({
      expense: makeExpense({ amount: 113, uses_inclusive_taxes: true }),
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });
    const exclusiveItem = buildExpenseLineItem({
      expense: makeExpense({ amount: 100, uses_inclusive_taxes: false }),
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });

    expect(inclusiveItem.cost).toBe(113);
    expect(exclusiveItem.cost).toBe(100);
  });

  it('converts multiple tax rates in both directions and round-trips cleanly', () => {
    const inclusiveExpense = makeExpense({
      amount: 115,
      tax_name1: 'State',
      tax_rate1: 5,
      tax_name2: 'City',
      tax_rate2: 10,
      uses_inclusive_taxes: true,
    });
    const exclusiveLineItem = buildExpenseLineItem({
      expense: inclusiveExpense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });

    expect(exclusiveLineItem.cost).toBe(100);
    expect(
      new InvoiceSum(makeInvoice(exclusiveLineItem, false), USD)
        .build()
        .getTotal()
    ).toBe(115);

    const exclusiveExpense = makeExpense({
      amount: 100,
      tax_name1: 'State',
      tax_rate1: 5,
      tax_name2: 'City',
      tax_rate2: 10,
      uses_inclusive_taxes: false,
    });
    const inclusiveLineItem = buildExpenseLineItem({
      expense: exclusiveExpense,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });

    expect(inclusiveLineItem.cost).toBe(115);
    expect(
      new InvoiceSumInclusive(makeInvoice(inclusiveLineItem, true), USD)
        .build()
        .getTotal()
    ).toBe(115);
  });

  it('handles non-round inclusive tax percentages consistently with InvoiceSum', () => {
    const expense = makeExpense({
      amount: 100,
      tax_name1: 'GST',
      tax_rate1: 10,
      uses_inclusive_taxes: true,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
      precision: 2,
    });

    expect(lineItem.cost).toBe(90.91);

    const sum = new InvoiceSum(makeInvoice(lineItem, false), USD).build();

    expect(sum.getTotalTaxes()).toBe(9.09);
    expect(sum.getTotal()).toBe(100);
  });

  it('converts tax entered by amount and scales tax for foreign currency', () => {
    const inclusiveByAmount = makeExpense({
      amount: 113,
      tax_name1: 'VAT',
      tax_amount1: 13,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });
    const exclusiveByAmount = makeExpense({
      amount: 100,
      tax_name1: 'VAT',
      tax_amount1: 13,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: false,
    });
    const foreignInclusiveByAmount = makeExpense({
      amount: 113,
      foreign_amount: 226,
      currency_id: '2',
      tax_name1: 'VAT',
      tax_amount1: 13,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });

    expect(
      buildExpenseLineItem({
        expense: inclusiveByAmount,
        targetUsesInclusiveTaxes: false,
        invoiceCurrencyId: '1',
      }).cost
    ).toBe(100);

    expect(
      buildExpenseLineItem({
        expense: exclusiveByAmount,
        targetUsesInclusiveTaxes: true,
        invoiceCurrencyId: '1',
      }).cost
    ).toBe(113);

    expect(
      buildExpenseLineItem({
        expense: foreignInclusiveByAmount,
        targetUsesInclusiveTaxes: false,
        invoiceCurrencyId: '1',
      }).cost
    ).toBe(200);
  });

  it('uses foreign_amount only when expense currency differs from invoice currency', () => {
    const expense = makeExpense({
      amount: 113,
      foreign_amount: 226,
      currency_id: '2',
      tax_name1: 'VAT',
      tax_rate1: 13,
      uses_inclusive_taxes: true,
    });

    expect(
      buildExpenseLineItem({
        expense,
        targetUsesInclusiveTaxes: false,
        invoiceCurrencyId: '1',
      }).cost
    ).toBe(200);

    expect(
      buildExpenseLineItem({
        expense,
        targetUsesInclusiveTaxes: false,
        invoiceCurrencyId: '2',
      }).cost
    ).toBe(100);
  });

  it('keeps zero-tax expenses unchanged and respects zero-decimal currency precision', () => {
    const zeroTaxExpense = makeExpense({
      amount: 113,
      tax_name1: '',
      tax_rate1: 0,
      uses_inclusive_taxes: true,
    });
    const jpyExpense = makeExpense({
      amount: 1100,
      tax_name1: 'JCT',
      tax_rate1: 10,
      uses_inclusive_taxes: true,
    });

    expect(
      buildExpenseLineItem({
        expense: zeroTaxExpense,
        targetUsesInclusiveTaxes: false,
        invoiceCurrencyId: '1',
      }).cost
    ).toBe(113);

    const jpyItem = buildExpenseLineItem({
      expense: jpyExpense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '19',
      precision: JPY.precision,
    });

    expect(jpyItem.cost).toBe(1000);
    expect(jpyItem.line_total).toBe(1000);
  });
});

describe('resolveExpenseLineCurrencyId', () => {
  it('ignores leftover invoice_currency_id when foreign_amount is 0', () => {
    const expense = makeExpense({
      currency_id: '1',
      invoice_currency_id: '19',
      foreign_amount: 0,
    });

    expect(resolveExpenseLineCurrencyId(expense, undefined, '2')).toBe('1');
  });

  it('uses invoice_currency_id when foreign_amount is actually used', () => {
    const expense = makeExpense({
      currency_id: '1',
      invoice_currency_id: '19',
      foreign_amount: 1100,
    });

    expect(resolveExpenseLineCurrencyId(expense, undefined, '2')).toBe('19');
    expect(resolveExpenseLineCurrencyId(expense, '3', '2')).toBe('19');
  });

  it('uses invoiceCurrencyId when expense currency matches even if foreign_amount is set', () => {
    const expense = makeExpense({
      currency_id: '1',
      invoice_currency_id: '19',
      foreign_amount: 1100,
    });

    expect(resolveExpenseLineCurrencyId(expense, '1', '2')).toBe('1');
  });
});
