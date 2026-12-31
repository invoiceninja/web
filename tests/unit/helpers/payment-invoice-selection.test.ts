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
  applyCreditAmountEdit,
  applyCreditSelection,
  applyInvoiceAmountEdit,
  applyInvoiceSelection,
  applyPaymentAmountEdit,
  calculateImpliedPaymentAmount,
  createAllocationTracking,
  type PaymentAllocationState,
  preparePaymentForSave,
  rebalancePaymentCredits,
  resolveSelectedPaymentInvoices,
  type SelectableCredit,
  type SelectableInvoice,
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
      { _id: 'existing-1', invoice_id: 'inv-existing', amount: 60 },
      { _id: 'id-1', invoice_id: 'inv-new', amount: 40 },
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

function createPaymentFlowHarness(capToCredits: boolean) {
  const createId = makeIdGenerator();
  const tracking = createAllocationTracking();
  let state: PaymentAllocationState = {
    amount: 0,
    invoices: [],
    credits: [],
  };

  return {
    get state() {
      return state;
    },
    get tracking() {
      return tracking;
    },
    get impliedPaymentAmount() {
      if (state.amount) {
        return null;
      }

      return calculateImpliedPaymentAmount(state.invoices, state.credits);
    },
    selectInvoices(selectedResources: SelectableInvoice[]) {
      state = applyInvoiceSelection(state, selectedResources, tracking, {
        capToCredits,
        createId,
      });
    },
    selectCredits(selectedResources: SelectableCredit[]) {
      state = applyCreditSelection(state, selectedResources, tracking, {
        capToCredits,
        createId,
      });
    },
    editCreditAmount(creditId: string, nextAmount: number) {
      state = applyCreditAmountEdit(state, creditId, nextAmount, tracking);
    },
    editInvoiceAmount(invoiceId: string, nextAmount: number) {
      state = applyInvoiceAmountEdit(state, invoiceId, nextAmount, tracking);
    },
    setPaymentAmount(nextAmount: number) {
      state = applyPaymentAmountEdit(state, nextAmount, tracking, {
        capToCredits,
      });
    },
    toSavePayload() {
      return preparePaymentForSave(state);
    },
  };
}

describe('bidirectional credit and invoice allocation', () => {
  for (const capToCredits of [false, true]) {
    it(`reduces a $100 credit to $60 for a $60 invoice in both selection orders (capToCredits=${capToCredits})`, () => {
      const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };
      const cred100: SelectableCredit = {
        id: 'cred-1',
        amount: 100,
        balance: 100,
      };

      const invoiceFirst = createPaymentFlowHarness(capToCredits);
      invoiceFirst.selectInvoices([inv60]);
      invoiceFirst.selectCredits([cred100]);

      const creditFirst = createPaymentFlowHarness(capToCredits);
      creditFirst.selectCredits([cred100]);
      creditFirst.selectInvoices([inv60]);

      expect(invoiceFirst.state.invoices.map((i) => i.amount)).toEqual([60]);
      expect(invoiceFirst.state.credits.map((c) => c.amount)).toEqual([60]);
      expect(invoiceFirst.impliedPaymentAmount).toBe(0);

      expect(creditFirst.state.invoices.map((i) => i.amount)).toEqual([60]);
      expect(creditFirst.state.credits.map((c) => c.amount)).toEqual([60]);
      expect(creditFirst.impliedPaymentAmount).toBe(0);
    });
  }

  it('allocates a single $100 credit across multiple invoices totaling $60', () => {
    const inv1: SelectableInvoice = { id: 'inv-1', amount: 40, balance: 40 };
    const inv2: SelectableInvoice = { id: 'inv-2', amount: 20, balance: 20 };
    const cred1: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };

    const flow = createPaymentFlowHarness(false);
    flow.selectCredits([cred1]);
    flow.selectInvoices([inv1, inv2]);

    expect(flow.state.invoices.map((i) => [i.invoice_id, i.amount])).toEqual([
      ['inv-1', 40],
      ['inv-2', 20],
    ]);
    expect(flow.state.credits.map((c) => [c.credit_id, c.amount])).toEqual([
      ['cred-1', 60],
    ]);
  });

  it('allocates multiple credits to match $60 invoice in both selection orders', () => {
    const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };
    const cred40: SelectableCredit = { id: 'cred-1', amount: 40, balance: 40 };
    const cred50: SelectableCredit = { id: 'cred-2', amount: 50, balance: 50 };

    const invoiceFirst = createPaymentFlowHarness(false);
    invoiceFirst.selectInvoices([inv60]);
    invoiceFirst.selectCredits([cred40, cred50]);

    const creditFirst = createPaymentFlowHarness(false);
    creditFirst.selectCredits([cred40, cred50]);
    creditFirst.selectInvoices([inv60]);

    expect(
      invoiceFirst.state.credits.map((c) => [c.credit_id, c.amount])
    ).toEqual([
      ['cred-1', 40],
      ['cred-2', 20],
    ]);
    expect(
      creditFirst.state.credits.map((c) => [c.credit_id, c.amount])
    ).toEqual([
      ['cred-1', 40],
      ['cred-2', 20],
    ]);
    expect(invoiceFirst.impliedPaymentAmount).toBe(0);
    expect(creditFirst.impliedPaymentAmount).toBe(0);
  });

  it('preserves selection order priority when a lower-row credit is ticked first', () => {
    const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };
    const credTop: SelectableCredit = {
      id: 'cred-top',
      amount: 50,
      balance: 50,
    };
    const credBottom: SelectableCredit = {
      id: 'cred-bottom',
      amount: 40,
      balance: 40,
    };

    const flow = createPaymentFlowHarness(false);
    flow.selectInvoices([inv60]);
    flow.selectCredits([credBottom]);
    // DataTable emits selectedResources in row order (top before bottom)
    flow.selectCredits([credTop, credBottom]);

    expect(flow.state.credits.map((c) => [c.credit_id, c.amount])).toEqual([
      ['cred-bottom', 40],
      ['cred-top', 20],
    ]);
  });

  it('uses full credit capacity when ticking more invoices after auto-reduction in apply-credit flow', () => {
    const cred100: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };
    const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };
    const inv70: SelectableInvoice = { id: 'inv-2', amount: 70, balance: 70 };

    const flow = createPaymentFlowHarness(true);
    flow.selectCredits([cred100]);
    flow.selectInvoices([inv60]);

    expect(flow.state.credits.map((c) => c.amount)).toEqual([60]);
    expect(flow.state.invoices.map((i) => i.amount)).toEqual([60]);

    // Tick second $70 invoice: uses full $100 capacity, not the auto-reduced $60
    flow.selectInvoices([inv60, inv70]);
    expect(flow.state.invoices.map((i) => [i.invoice_id, i.amount])).toEqual([
      ['inv-1', 60],
      ['inv-2', 40],
    ]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([100]);

    // Uncheck second invoice: credit shrinks back to $60
    flow.selectInvoices([inv60]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([60]);

    // Uncheck first invoice: credit restores to full $100
    flow.selectInvoices([]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([100]);
  });

  it('rebalances auto-capped invoices when adding/removing credits on apply-credit flow only', () => {
    const inv100: SelectableInvoice = {
      id: 'inv-1',
      amount: 100,
      balance: 100,
    };
    const inv50: SelectableInvoice = { id: 'inv-2', amount: 50, balance: 50 };
    const cred30: SelectableCredit = { id: 'cred-1', amount: 30, balance: 30 };
    const cred40: SelectableCredit = { id: 'cred-2', amount: 40, balance: 40 };

    const applyFlow = createPaymentFlowHarness(true);
    applyFlow.selectCredits([cred30]);
    applyFlow.selectInvoices([inv100, inv50]);
    applyFlow.editInvoiceAmount('inv-1', 20); // manual edit preserved
    applyFlow.selectCredits([cred30, cred40]); // capacity becomes $70

    expect(
      applyFlow.state.invoices.map((i) => [i.invoice_id, i.amount])
    ).toEqual([
      ['inv-1', 20],
      ['inv-2', 50],
    ]);

    applyFlow.selectCredits([cred30]); // capacity drops to $30
    expect(
      applyFlow.state.invoices.map((i) => [i.invoice_id, i.amount])
    ).toEqual([
      ['inv-1', 20],
      ['inv-2', 10],
    ]);

    // On normal flow, adding/removing credits never alters invoice amounts
    const normalFlow = createPaymentFlowHarness(false);
    normalFlow.selectCredits([cred30]);
    normalFlow.selectInvoices([inv100]);
    normalFlow.selectCredits([cred30, cred40]);
    expect(normalFlow.state.invoices.map((i) => i.amount)).toEqual([100]);
    normalFlow.selectCredits([]);
    expect(normalFlow.state.invoices.map((i) => i.amount)).toEqual([100]);
  });

  it('preserves manual credit edits while rebalancing other auto credits', () => {
    const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };
    const inv100: SelectableInvoice = {
      id: 'inv-2',
      amount: 100,
      balance: 100,
    };
    const cred40: SelectableCredit = { id: 'cred-1', amount: 40, balance: 40 };
    const cred50: SelectableCredit = { id: 'cred-2', amount: 50, balance: 50 };

    const flow = createPaymentFlowHarness(false);
    flow.selectInvoices([inv60]);
    flow.selectCredits([cred40, cred50]);
    flow.editCreditAmount('cred-1', 25);

    expect(flow.state.credits.map((c) => [c.credit_id, c.amount])).toEqual([
      ['cred-1', 25],
      ['cred-2', 35],
    ]);

    // Adding another invoice expands auto credit while keeping manual credit at 25
    flow.selectInvoices([inv60, inv100]);
    expect(flow.state.credits.map((c) => [c.credit_id, c.amount])).toEqual([
      ['cred-1', 25],
      ['cred-2', 50],
    ]);

    // Clearing all invoices keeps manual credit at 25 and restores auto credit to 50
    flow.selectInvoices([]);
    expect(flow.state.credits.map((c) => [c.credit_id, c.amount])).toEqual([
      ['cred-1', 25],
      ['cred-2', 50],
    ]);
  });

  it('respects a manual credit edit made before selecting invoices in both flows', () => {
    const inv100: SelectableInvoice = {
      id: 'inv-1',
      amount: 100,
      balance: 100,
    };
    const cred100: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };

    const normalFlow = createPaymentFlowHarness(false);
    normalFlow.selectCredits([cred100]);
    normalFlow.editCreditAmount('cred-1', 30);
    normalFlow.selectInvoices([inv100]);

    expect(normalFlow.state.invoices.map((i) => i.amount)).toEqual([100]);
    expect(normalFlow.state.credits.map((c) => c.amount)).toEqual([30]);
    expect(normalFlow.impliedPaymentAmount).toBe(70);

    const applyFlow = createPaymentFlowHarness(true);
    applyFlow.selectCredits([cred100]);
    applyFlow.editCreditAmount('cred-1', 30);
    applyFlow.selectInvoices([inv100]);

    expect(applyFlow.state.invoices.map((i) => i.amount)).toEqual([30]);
    expect(applyFlow.state.credits.map((c) => c.amount)).toEqual([30]);
    expect(applyFlow.impliedPaymentAmount).toBe(0);
  });

  it('preserves manual invoice edits while auto credits adjust to match', () => {
    const inv100: SelectableInvoice = {
      id: 'inv-1',
      amount: 100,
      balance: 100,
    };
    const cred100: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };

    const flow = createPaymentFlowHarness(false);
    flow.selectInvoices([inv100]);
    flow.selectCredits([cred100]);
    flow.editInvoiceAmount('inv-1', 45);

    expect(flow.state.invoices.map((i) => i.amount)).toEqual([45]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([45]);

    flow.editInvoiceAmount('inv-1', 80);
    expect(flow.state.invoices.map((i) => i.amount)).toEqual([80]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([80]);
  });

  it('supports mixed credit and cash payments across all selection orders', () => {
    const inv100: SelectableInvoice = {
      id: 'inv-1',
      amount: 100,
      balance: 100,
    };
    const cred30: SelectableCredit = { id: 'cred-1', amount: 30, balance: 30 };
    const cred100: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };

    // Normal flow with blank cash implies $70 cash in both orders
    const invFirstImplied = createPaymentFlowHarness(false);
    invFirstImplied.selectInvoices([inv100]);
    invFirstImplied.selectCredits([cred30]);
    expect(invFirstImplied.state.invoices.map((i) => i.amount)).toEqual([100]);
    expect(invFirstImplied.state.credits.map((c) => c.amount)).toEqual([30]);
    expect(invFirstImplied.impliedPaymentAmount).toBe(70);

    const credFirstImplied = createPaymentFlowHarness(false);
    credFirstImplied.selectCredits([cred30]);
    credFirstImplied.selectInvoices([inv100]);
    expect(credFirstImplied.state.invoices.map((i) => i.amount)).toEqual([100]);
    expect(credFirstImplied.state.credits.map((c) => c.amount)).toEqual([30]);
    expect(credFirstImplied.impliedPaymentAmount).toBe(70);

    // Explicit $40 cash with $100 invoice + $100 credit -> credit reduces to $60 in every order
    const cashFirst = createPaymentFlowHarness(false);
    cashFirst.setPaymentAmount(40);
    cashFirst.selectInvoices([inv100]);
    cashFirst.selectCredits([cred100]);

    const creditFirstCash = createPaymentFlowHarness(false);
    creditFirstCash.selectCredits([cred100]);
    creditFirstCash.selectInvoices([inv100]);
    creditFirstCash.setPaymentAmount(40);

    const invoiceFirstCash = createPaymentFlowHarness(false);
    invoiceFirstCash.selectInvoices([inv100]);
    invoiceFirstCash.selectCredits([cred100]);
    invoiceFirstCash.setPaymentAmount(40);

    for (const flow of [cashFirst, creditFirstCash, invoiceFirstCash]) {
      expect(flow.state.amount).toBe(40);
      expect(flow.state.invoices.map((i) => i.amount)).toEqual([100]);
      expect(flow.state.credits.map((c) => c.amount)).toEqual([60]);
    }
  });

  it('switches cleanly between apply-credit capping and mixed cash+credit when cash changes', () => {
    const inv100: SelectableInvoice = {
      id: 'inv-1',
      amount: 100,
      balance: 100,
    };
    const cred30: SelectableCredit = { id: 'cred-1', amount: 30, balance: 30 };

    const flow = createPaymentFlowHarness(true);
    flow.selectCredits([cred30]);
    flow.selectInvoices([inv100]);
    expect(flow.state.invoices.map((i) => i.amount)).toEqual([30]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([30]);

    // Entering $70 cash restores auto-capped invoice to $100
    flow.setPaymentAmount(70);
    expect(flow.state.invoices.map((i) => i.amount)).toEqual([100]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([30]);

    // Clearing cash back to 0 re-caps invoice to $30
    flow.setPaymentAmount(0);
    expect(flow.state.invoices.map((i) => i.amount)).toEqual([30]);
    expect(flow.state.credits.map((c) => c.amount)).toEqual([30]);
  });

  it('does not inflate credit allocation when paymentAmount is negative', () => {
    const result = rebalancePaymentCredits({
      credits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100 }],
      selectedInvoices: [{ amount: 60 }],
      paymentAmount: -20,
      creditDefaultAmounts: new Map([['cred-1', 100]]),
      manualCreditIds: new Set(),
    });

    expect(result).toEqual([{ _id: 'c-1', credit_id: 'cred-1', amount: 60 }]);
  });

  it('handles decimal precision without floating-point drift when rebalancing credits', () => {
    const result = rebalancePaymentCredits({
      credits: [
        { _id: 'c-1', credit_id: 'cred-1', amount: 0.2 },
        { _id: 'c-2', credit_id: 'cred-2', amount: 1.5 },
      ],
      selectedInvoices: [{ amount: 0.3 }],
      paymentAmount: 0,
      creditDefaultAmounts: new Map([
        ['cred-1', 0.2],
        ['cred-2', 1.5],
      ]),
      manualCreditIds: new Set(),
    });

    expect(result).toEqual([
      { _id: 'c-1', credit_id: 'cred-1', amount: 0.2 },
      { _id: 'c-2', credit_id: 'cred-2', amount: 0.1 },
    ]);

    const mixedCash = rebalancePaymentCredits({
      credits: [{ _id: 'c-1', credit_id: 'cred-1', amount: 100.1 }],
      selectedInvoices: [{ amount: 100.1 }],
      paymentAmount: 30.05,
      creditDefaultAmounts: new Map([['cred-1', 100.1]]),
      manualCreditIds: new Set(),
    });

    expect(mixedCash).toEqual([
      { _id: 'c-1', credit_id: 'cred-1', amount: 70.05 },
    ]);
  });

  it('strips auto-zeroed credits on save without mutating form state', () => {
    const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };
    const cred60: SelectableCredit = { id: 'cred-1', amount: 60, balance: 60 };
    const cred50: SelectableCredit = { id: 'cred-2', amount: 50, balance: 50 };

    const flow = createPaymentFlowHarness(false);
    flow.selectInvoices([inv60]);
    flow.selectCredits([cred60, cred50]);

    expect(flow.state.credits.map((c) => [c.credit_id, c.amount])).toEqual([
      ['cred-1', 60],
      ['cred-2', 0],
    ]);

    const payload = flow.toSavePayload();
    expect(payload.credits.map((c) => [c.credit_id, c.amount])).toEqual([
      ['cred-1', 60],
    ]);
    // Form state keeps both selected rows untouched
    expect(flow.state.credits).toHaveLength(2);

    // Entering full cash zeroes all credits; save payload omits them
    const cashFlow = createPaymentFlowHarness(false);
    cashFlow.selectInvoices([{ id: 'inv-1', amount: 100, balance: 100 }]);
    cashFlow.selectCredits([{ id: 'cred-1', amount: 30, balance: 30 }]);
    cashFlow.setPaymentAmount(100);
    expect(cashFlow.state.credits.map((c) => c.amount)).toEqual([0]);
    expect(cashFlow.toSavePayload().credits).toEqual([]);
    expect(cashFlow.state.credits).toHaveLength(1);
  });

  it('expands a remaining auto-capped invoice when the first invoice is unchecked on apply-credit flow', () => {
    const cred100: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };
    const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };
    const inv70: SelectableInvoice = { id: 'inv-2', amount: 70, balance: 70 };

    const autoFlow = createPaymentFlowHarness(true);
    autoFlow.selectCredits([cred100]);
    autoFlow.selectInvoices([inv60]);
    autoFlow.selectInvoices([inv60, inv70]);
    expect(
      autoFlow.state.invoices.map((i) => [i.invoice_id, i.amount])
    ).toEqual([
      ['inv-1', 60],
      ['inv-2', 40],
    ]);

    autoFlow.selectInvoices([inv70]);
    expect(
      autoFlow.state.invoices.map((i) => [i.invoice_id, i.amount])
    ).toEqual([['inv-2', 70]]);
    expect(autoFlow.state.credits.map((c) => c.amount)).toEqual([70]);

    // When the capped second invoice was manually edited to 25, it stays locked
    const manualFlow = createPaymentFlowHarness(true);
    manualFlow.selectCredits([cred100]);
    manualFlow.selectInvoices([inv60]);
    manualFlow.selectInvoices([inv60, inv70]);
    manualFlow.editInvoiceAmount('inv-2', 25);
    manualFlow.selectInvoices([inv70]);
    expect(
      manualFlow.state.invoices.map((i) => [i.invoice_id, i.amount])
    ).toEqual([['inv-2', 25]]);
    expect(manualFlow.state.credits.map((c) => c.amount)).toEqual([25]);
  });

  it('preserves invoice selection order when credit table refetches or changes', () => {
    const cred100: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };
    const cred20: SelectableCredit = { id: 'cred-2', amount: 20, balance: 20 };
    const invB: SelectableInvoice = { id: 'inv-B', amount: 70, balance: 70 };
    const invA: SelectableInvoice = { id: 'inv-A', amount: 60, balance: 60 };

    const flow = createPaymentFlowHarness(true);
    flow.selectCredits([cred100]);
    flow.selectInvoices([invA]);
    // DataTable emits rows in table order (inv-B above inv-A)
    flow.selectInvoices([invB, invA]);

    expect(flow.state.invoices.map((i) => [i.invoice_id, i.amount])).toEqual([
      ['inv-A', 60],
      ['inv-B', 40],
    ]);

    // Simulated credit table refetch re-emitting [cred-1]
    flow.selectCredits([cred100]);
    expect(flow.state.invoices.map((i) => [i.invoice_id, i.amount])).toEqual([
      ['inv-A', 60],
      ['inv-B', 40],
    ]);

    // Adding and removing a second credit keeps inv-A prioritized over inv-B
    flow.selectCredits([cred100, cred20]);
    expect(flow.state.invoices.map((i) => [i.invoice_id, i.amount])).toEqual([
      ['inv-A', 60],
      ['inv-B', 60],
    ]);

    flow.selectCredits([cred100]);
    expect(flow.state.invoices.map((i) => [i.invoice_id, i.amount])).toEqual([
      ['inv-A', 60],
      ['inv-B', 40],
    ]);
  });

  it('ignores no-op blur edits and initial mount zero paymentAmount', () => {
    const cred100: SelectableCredit = {
      id: 'cred-1',
      amount: 100,
      balance: 100,
    };
    const inv60: SelectableInvoice = { id: 'inv-1', amount: 60, balance: 60 };

    const flow = createPaymentFlowHarness(false);
    flow.selectCredits([cred100]);
    flow.selectInvoices([inv60]);

    const beforeNoOp = flow.state;
    flow.setPaymentAmount(0);
    expect(flow.state).toBe(beforeNoOp);

    flow.editCreditAmount('cred-1', 60);
    expect(flow.tracking.manualCreditIds.size).toBe(0);

    flow.editInvoiceAmount('inv-1', 60);
    expect(flow.tracking.manualInvoiceIds.size).toBe(0);
  });
});
