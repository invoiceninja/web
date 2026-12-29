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
import {
  calculateImpliedPaymentAmount,
  resolveSelectedPaymentInvoices,
} from '$app/pages/payments/create/helpers/invoice-selection';

function makeIdGenerator() {
  let counter = 0;

  return () => `id-${++counter}`;
}

describe('resolveSelectedPaymentInvoices', () => {
  it('caps a ticked invoice amount to the selected credit total (#31)', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [{ id: 'inv-1', amount: 100, balance: 100 }],
      existingInvoices: [],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 30 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([{ _id: 'id-1', invoice_id: 'inv-1', amount: 30 }]);
  });

  it('allocates remaining credit across sequentially ticked invoices', () => {
    const firstTick = resolveSelectedPaymentInvoices({
      selectedResources: [{ id: 'inv-1', amount: 60, balance: 60 }],
      existingInvoices: [],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(firstTick).toEqual([
      { _id: 'id-1', invoice_id: 'inv-1', amount: 60 },
    ]);

    const secondTick = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-1', amount: 60, balance: 60 },
        { id: 'inv-2', amount: 70, balance: 70 },
      ],
      existingInvoices: firstTick,
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(secondTick).toEqual([
      { _id: 'id-1', invoice_id: 'inv-1', amount: 60 },
      { _id: 'id-1', invoice_id: 'inv-2', amount: 40 },
    ]);
  });

  it('caps bulk select-all invoices to the credit total in order', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-1', amount: 60, balance: 60 },
        { id: 'inv-2', amount: 70, balance: 70 },
        { id: 'inv-3', amount: 50, balance: 50 },
      ],
      existingInvoices: [],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([
      { _id: 'id-1', invoice_id: 'inv-1', amount: 60 },
      { _id: 'id-2', invoice_id: 'inv-2', amount: 40 },
      { _id: 'id-3', invoice_id: 'inv-3', amount: 0 },
    ]);
  });

  it('deducts already-selected invoices before newly ticked ones regardless of row order', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-new', amount: 70, balance: 70 },
        { id: 'inv-existing', amount: 60, balance: 60 },
      ],
      existingInvoices: [
        { _id: 'existing-1', invoice_id: 'inv-existing', amount: 60 },
      ],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([
      { _id: 'id-1', invoice_id: 'inv-new', amount: 40 },
      { _id: 'existing-1', invoice_id: 'inv-existing', amount: 60 },
    ]);
  });

  it('preserves manual edits and ids on existing invoices', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-1', amount: 100, balance: 100 },
        { id: 'inv-2', amount: 50, balance: 50 },
      ],
      existingInvoices: [{ _id: 'manual-1', invoice_id: 'inv-1', amount: 25 }],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([
      { _id: 'manual-1', invoice_id: 'inv-1', amount: 25 },
      { _id: 'id-1', invoice_id: 'inv-2', amount: 50 },
    ]);
  });

  it('sets newly ticked invoice amount to 0 when credit is already exhausted', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-1', amount: 30, balance: 30 },
        { id: 'inv-2', amount: 50, balance: 50 },
      ],
      existingInvoices: [
        { _id: 'existing-1', invoice_id: 'inv-1', amount: 30 },
      ],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 30 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([
      { _id: 'existing-1', invoice_id: 'inv-1', amount: 30 },
      { _id: 'id-1', invoice_id: 'inv-2', amount: 0 },
    ]);
  });

  it('does not cap invoice amounts when an explicit paymentAmount is entered', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [{ id: 'inv-1', amount: 100, balance: 100 }],
      existingInvoices: [],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 30 }],
      paymentAmount: 70,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([{ _id: 'id-1', invoice_id: 'inv-1', amount: 100 }]);
  });

  it('does not cap a ticked invoice to the credit total when capToCredits is false', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [{ id: 'inv-1', amount: 100, balance: 100 }],
      existingInvoices: [],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 30 }],
      paymentAmount: 0,
      capToCredits: false,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([{ _id: 'id-1', invoice_id: 'inv-1', amount: 100 }]);
  });

  it('does not cap a newly ticked second invoice to 0 when capToCredits is false', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-1', amount: 100, balance: 100 },
        { id: 'inv-2', amount: 50, balance: 50 },
      ],
      existingInvoices: [
        { _id: 'existing-1', invoice_id: 'inv-1', amount: 100 },
      ],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 30 }],
      paymentAmount: 0,
      capToCredits: false,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([
      { _id: 'existing-1', invoice_id: 'inv-1', amount: 100 },
      { _id: 'id-1', invoice_id: 'inv-2', amount: 50 },
    ]);
  });

  it('uses full balance or amount fallback for draft invoices when no credits are selected', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-open', amount: 100, balance: 65 },
        { id: 'inv-draft', amount: 80, balance: 0 },
      ],
      existingInvoices: [],
      selectedCredits: [],
      paymentAmount: 0,
      capToCredits: false,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([
      { _id: 'id-1', invoice_id: 'inv-open', amount: 65 },
      { _id: 'id-2', invoice_id: 'inv-draft', amount: 80 },
    ]);
  });

  it('handles decimal amounts without floating-point drift', () => {
    const result = resolveSelectedPaymentInvoices({
      selectedResources: [
        { id: 'inv-1', amount: 30.05, balance: 30.05 },
        { id: 'inv-2', amount: 100, balance: 100 },
      ],
      existingInvoices: [
        { _id: 'existing-1', invoice_id: 'inv-1', amount: 30.05 },
      ],
      selectedCredits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100.1 }],
      paymentAmount: 0,
      capToCredits: true,
      createId: makeIdGenerator(),
    });

    expect(result).toEqual([
      { _id: 'existing-1', invoice_id: 'inv-1', amount: 30.05 },
      { _id: 'id-1', invoice_id: 'inv-2', amount: 70.05 },
    ]);
  });
});

describe('calculateImpliedPaymentAmount', () => {
  it('returns null when no invoices are selected', () => {
    expect(calculateImpliedPaymentAmount([], [{ amount: 30 }])).toBeNull();
  });

  it('returns 0 when invoices equal credits', () => {
    expect(
      calculateImpliedPaymentAmount([{ amount: 30 }], [{ amount: 30 }])
    ).toBe(0);
  });

  it('returns the cash difference when invoices exceed credits', () => {
    expect(
      calculateImpliedPaymentAmount([{ amount: 100 }], [{ amount: 30 }])
    ).toBe(70);
  });

  it('returns total invoices when no credits are selected', () => {
    expect(
      calculateImpliedPaymentAmount([{ amount: 40 }, { amount: 60 }], [])
    ).toBe(100);
  });

  it('clamps to 0 when credits exceed invoices', () => {
    expect(
      calculateImpliedPaymentAmount([{ amount: 30 }], [{ amount: 50 }])
    ).toBe(0);
  });
});
