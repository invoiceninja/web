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
  calculateExpenseTaxRate,
  resolveExpenseLineCurrencyId,
  resolveInvoiceCurrencyId,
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

    const inclusiveToExclusive = buildExpenseLineItem({
      expense: inclusiveByAmount,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });
    expect(inclusiveToExclusive.cost).toBe(100);
    expect(inclusiveToExclusive.tax_rate1).toBe(13);
    const inclusiveToExclusiveSum = new InvoiceSum(
      makeInvoice(inclusiveToExclusive, false),
      USD
    ).build();
    expect(inclusiveToExclusiveSum.getTotalTaxes()).toBe(13);
    expect(inclusiveToExclusiveSum.getTotal()).toBe(113);

    const inclusiveToInclusive = buildExpenseLineItem({
      expense: inclusiveByAmount,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });
    expect(inclusiveToInclusive.cost).toBe(113);
    expect(inclusiveToInclusive.tax_rate1).toBe(13);
    const inclusiveToInclusiveSum = new InvoiceSumInclusive(
      makeInvoice(inclusiveToInclusive, true),
      USD
    ).build();
    expect(inclusiveToInclusiveSum.getTotalTaxes()).toBe(13);
    expect(inclusiveToInclusiveSum.getTotal()).toBe(113);

    const exclusiveToInclusive = buildExpenseLineItem({
      expense: exclusiveByAmount,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });
    expect(exclusiveToInclusive.cost).toBe(113);
    expect(exclusiveToInclusive.tax_rate1).toBe(13);
    const exclusiveToInclusiveSum = new InvoiceSumInclusive(
      makeInvoice(exclusiveToInclusive, true),
      USD
    ).build();
    expect(exclusiveToInclusiveSum.getTotalTaxes()).toBe(13);
    expect(exclusiveToInclusiveSum.getTotal()).toBe(113);

    const foreignToExclusive = buildExpenseLineItem({
      expense: foreignInclusiveByAmount,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });
    expect(foreignToExclusive.cost).toBe(200);
    expect(foreignToExclusive.tax_rate1).toBe(13);
    const foreignToExclusiveSum = new InvoiceSum(
      makeInvoice(foreignToExclusive, false),
      USD
    ).build();
    expect(foreignToExclusiveSum.getTotalTaxes()).toBe(26);
    expect(foreignToExclusiveSum.getTotal()).toBe(226);

    const foreignToInclusive = buildExpenseLineItem({
      expense: foreignInclusiveByAmount,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });
    expect(foreignToInclusive.cost).toBe(226);
    expect(foreignToInclusive.tax_rate1).toBe(13);
    const foreignToInclusiveSum = new InvoiceSumInclusive(
      makeInvoice(foreignToInclusive, true),
      USD
    ).build();
    expect(foreignToInclusiveSum.getTotalTaxes()).toBe(26);
    expect(foreignToInclusiveSum.getTotal()).toBe(226);
  });

  it('converts multiple fixed-amount inclusive taxes accurately for both calculators', () => {
    const expense = makeExpense({
      amount: 115,
      tax_name1: 'State',
      tax_amount1: 5,
      tax_rate1: 0,
      tax_name2: 'City',
      tax_amount2: 10,
      tax_rate2: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });

    const exclusiveItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });
    expect(exclusiveItem.cost).toBe(100);
    expect(exclusiveItem.tax_rate1).toBe(5);
    expect(exclusiveItem.tax_rate2).toBe(10);
    const exclusiveSum = new InvoiceSum(
      makeInvoice(exclusiveItem, false),
      USD
    ).build();
    expect(exclusiveSum.getTotalTaxes()).toBe(15);
    expect(exclusiveSum.getTotal()).toBe(115);

    const inclusiveItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });
    expect(inclusiveItem.cost).toBe(115);
    expect(inclusiveItem.tax_rate1).toBe(5);
    expect(inclusiveItem.tax_rate2).toBe(10);
    const inclusiveSum = new InvoiceSumInclusive(
      makeInvoice(inclusiveItem, true),
      USD
    ).build();
    expect(inclusiveSum.getTotalTaxes()).toBe(15);
    expect(inclusiveSum.getTotal()).toBe(115);
  });

  it('preserves fractional percentages for exclusive fixed-amount taxes', () => {
    const expense = makeExpense({
      amount: 100,
      tax_name1: 'Sales Tax',
      tax_amount1: 8.25,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: false,
    });

    const exclusiveItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });
    expect(exclusiveItem.cost).toBe(100);
    expect(exclusiveItem.tax_rate1).toBe(8.25);
    const exclusiveSum = new InvoiceSum(
      makeInvoice(exclusiveItem, false),
      USD
    ).build();
    expect(exclusiveSum.getTotalTaxes()).toBe(8.25);
    expect(exclusiveSum.getTotal()).toBe(108.25);

    const inclusiveItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });
    expect(inclusiveItem.cost).toBe(108.25);
    expect(inclusiveItem.tax_rate1).toBe(8.25);
    const inclusiveSum = new InvoiceSumInclusive(
      makeInvoice(inclusiveItem, true),
      USD
    ).build();
    expect(inclusiveSum.getTotalTaxes()).toBe(8.25);
    expect(inclusiveSum.getTotal()).toBe(108.25);
  });

  it('handles non-round fixed-amount inclusive taxes and guards invalid taxable bases', () => {
    const nonRoundExpense = makeExpense({
      amount: 300,
      tax_name1: 'VAT',
      tax_amount1: 10,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });

    const exclusiveItem = buildExpenseLineItem({
      expense: nonRoundExpense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });
    expect(exclusiveItem.cost).toBe(290);
    expect(
      new InvoiceSum(makeInvoice(exclusiveItem, false), USD).build().getTotal()
    ).toBe(300);

    const inclusiveItem = buildExpenseLineItem({
      expense: nonRoundExpense,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });
    expect(inclusiveItem.cost).toBe(300);
    expect(
      new InvoiceSumInclusive(makeInvoice(inclusiveItem, true), USD)
        .build()
        .getTotal()
    ).toBe(300);

    expect(
      calculateExpenseTaxRate(
        makeExpense({
          amount: 0,
          tax_amount1: 10,
          calculate_tax_by_amount: true,
          uses_inclusive_taxes: true,
        }),
        10,
        0
      )
    ).toBe(0);

    expect(
      calculateExpenseTaxRate(
        makeExpense({
          amount: 100,
          tax_amount1: 100,
          calculate_tax_by_amount: true,
          uses_inclusive_taxes: true,
        }),
        100,
        0
      )
    ).toBe(0);

    expect(
      calculateExpenseTaxRate(
        makeExpense({
          amount: 100,
          tax_amount1: 120,
          calculate_tax_by_amount: true,
          uses_inclusive_taxes: true,
        }),
        120,
        0
      )
    ).toBe(0);

    expect(
      calculateExpenseTaxRate(
        makeExpense({
          amount: 1e9,
          tax_amount1: 1,
          calculate_tax_by_amount: true,
          uses_inclusive_taxes: false,
        }),
        1,
        0
      )
    ).toBe(0);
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

  it('keeps inclusive fixed-amount tax inside cost when tax_name is blank', () => {
    const expense = makeExpense({
      amount: 113,
      tax_name1: '',
      tax_amount1: 13,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });

    expect(lineItem.cost).toBe(113);
    expect(lineItem.tax_rate1).toBe(0);

    const regularSum = new InvoiceSum(
      makeInvoice(lineItem, false),
      USD
    ).build();
    expect(regularSum.getTotalTaxes()).toBe(0);
    expect(regularSum.getTotal()).toBe(113);

    const amountDiscountInvoice: Invoice = {
      ...makeInvoice({ ...lineItem }, false),
      is_amount_discount: true,
      discount: 10,
    };
    const discountedSum = new InvoiceSum(amountDiscountInvoice, USD).build();
    expect(discountedSum.getTotalTaxes()).toBe(0);
    expect(discountedSum.getTotal()).toBe(103);
  });

  it('keeps inclusive fixed-amount tax inside cost when tax_name is 1 character', () => {
    const expense = makeExpense({
      amount: 113,
      tax_name1: 'T',
      tax_amount1: 13,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });

    expect(lineItem.cost).toBe(113);
    expect(lineItem.tax_rate1).toBe(0);

    const sum = new InvoiceSum(makeInvoice(lineItem, false), USD).build();
    expect(sum.getTotalTaxes()).toBe(0);
    expect(sum.getTotal()).toBe(113);
  });

  it('keeps inclusive rate tax inside cost when tax_name is blank or 1 character', () => {
    for (const taxName of ['', 'T']) {
      const expense = makeExpense({
        amount: 113,
        tax_name1: taxName,
        tax_rate1: 13,
        calculate_tax_by_amount: false,
        uses_inclusive_taxes: true,
      });

      const lineItem = buildExpenseLineItem({
        expense,
        targetUsesInclusiveTaxes: false,
        invoiceCurrencyId: '1',
      });

      expect(lineItem.cost).toBe(113);
      expect(lineItem.tax_rate1).toBe(0);

      const sum = new InvoiceSum(makeInvoice(lineItem, false), USD).build();
      expect(sum.getTotalTaxes()).toBe(0);
      expect(sum.getTotal()).toBe(113);
    }
  });

  it('backs out only applicable named taxes for mixed inclusive fixed-amount expenses', () => {
    const expense = makeExpense({
      amount: 115,
      tax_name1: 'State',
      tax_amount1: 5,
      tax_rate1: 0,
      tax_name2: '',
      tax_amount2: 10,
      tax_rate2: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });

    expect(lineItem.cost).toBe(110);
    expect(lineItem.tax_rate2).toBe(0);

    const sum = new InvoiceSum(makeInvoice(lineItem, false), USD).build();
    expect(sum.getTotalTaxes()).toBe(5);
    expect(sum.getTotal()).toBe(115);
  });

  it('backs out only applicable named taxes for mixed inclusive rate expenses', () => {
    const expense = makeExpense({
      amount: 115,
      tax_name1: 'State',
      tax_rate1: 5,
      tax_name2: 'C',
      tax_rate2: 10,
      calculate_tax_by_amount: false,
      uses_inclusive_taxes: true,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });

    expect(lineItem.cost).toBe(109.52);
    expect(lineItem.tax_rate1).toBe(5);
    expect(lineItem.tax_rate2).toBe(0);

    const sum = new InvoiceSum(makeInvoice(lineItem, false), USD).build();
    expect(sum.getTotalTaxes()).toBe(5.48);
    expect(sum.getTotal()).toBe(115);
  });

  it('does not add unnamed rate tax when converting exclusive expense to inclusive', () => {
    const expense = makeExpense({
      amount: 100,
      tax_name1: '',
      tax_rate1: 13,
      calculate_tax_by_amount: false,
      uses_inclusive_taxes: false,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: true,
      invoiceCurrencyId: '1',
    });

    expect(lineItem.cost).toBe(100);

    const sum = new InvoiceSumInclusive(
      makeInvoice(lineItem, true),
      USD
    ).build();
    expect(sum.getTotalTaxes()).toBe(0);
    expect(sum.getTotal()).toBe(100);
  });

  it('keeps cost unchanged and zeroes rate when inclusive fixed-amount taxable base is invalid', () => {
    const expense = makeExpense({
      amount: 100,
      tax_name1: 'VAT',
      tax_amount1: 120,
      tax_rate1: 0,
      calculate_tax_by_amount: true,
      uses_inclusive_taxes: true,
    });

    const lineItem = buildExpenseLineItem({
      expense,
      targetUsesInclusiveTaxes: false,
      invoiceCurrencyId: '1',
    });

    expect(lineItem.cost).toBe(100);
    expect(lineItem.tax_rate1).toBe(0);

    const sum = new InvoiceSum(makeInvoice(lineItem, false), USD).build();
    expect(sum.getTotalTaxes()).toBe(0);
    expect(sum.getTotal()).toBe(100);
  });
});

describe('resolveInvoiceCurrencyId', () => {
  it('prefers explicit client currency over group and company currencies', () => {
    expect(
      resolveInvoiceCurrencyId(
        {
          settings: { currency_id: '3' },
          group_settings: { settings: { currency_id: '2' } } as any,
        },
        '1'
      )
    ).toBe('3');
  });

  it('falls back to group settings currency when client currency is empty', () => {
    expect(
      resolveInvoiceCurrencyId(
        {
          settings: { currency_id: '' },
          group_settings: { settings: { currency_id: '2' } } as any,
        },
        '1'
      )
    ).toBe('2');
  });

  it('falls back to company currency when client and group currencies are empty', () => {
    expect(
      resolveInvoiceCurrencyId(
        {
          settings: { currency_id: '' },
          group_settings: { settings: { currency_id: '' } } as any,
        },
        '1'
      )
    ).toBe('1');
  });

  it('returns undefined when group_settings_id is set but group_settings is not loaded', () => {
    expect(
      resolveInvoiceCurrencyId(
        {
          settings: { currency_id: '' },
          group_settings_id: 'group-1',
        },
        '1'
      )
    ).toBeUndefined();
  });

  it('returns undefined when no client is provided', () => {
    expect(resolveInvoiceCurrencyId(undefined, '1')).toBeUndefined();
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
