/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { roundToPrecision } from '$app/common/helpers/invoices/round';

export interface SelectableInvoice {
  id: string;
  amount: number;
  balance: number;
}

export interface SelectableCredit {
  id: string;
  amount: number;
  balance: number;
}

export interface SelectedPaymentInvoice {
  _id: string;
  amount: number;
  invoice_id: string;
}

export interface SelectedPaymentCredit {
  _id: string;
  amount: number;
  credit_id: string;
}

export interface AllocationTracking {
  invoiceDefaults: Map<string, number>;
  creditDefaults: Map<string, number>;
  manualInvoiceIds: Set<string>;
  manualCreditIds: Set<string>;
}

export interface PaymentAllocationState {
  amount: number;
  invoices: SelectedPaymentInvoice[];
  credits: SelectedPaymentCredit[];
}

export function createAllocationTracking(
  initialInvoices: SelectedPaymentInvoice[] = [],
  initialCredits: SelectedPaymentCredit[] = []
): AllocationTracking {
  return {
    invoiceDefaults: new Map(
      initialInvoices.map((invoice) => [invoice.invoice_id, invoice.amount])
    ),
    creditDefaults: new Map(
      initialCredits.map((credit) => [credit.credit_id, credit.amount])
    ),
    manualInvoiceIds: new Set(),
    manualCreditIds: new Set(),
  };
}

export function resetAllocationTracking(tracking: AllocationTracking): void {
  tracking.invoiceDefaults.clear();
  tracking.creditDefaults.clear();
  tracking.manualInvoiceIds.clear();
  tracking.manualCreditIds.clear();
}

export function getDefaultAllocationAmount(resource: {
  amount: number;
  balance: number;
}): number {
  return resource.balance > 0 ? resource.balance : resource.amount;
}

function orderSelectedItems<
  TResource extends { id: string; amount: number; balance: number },
  TItem,
>(
  selectedResources: TResource[],
  existingItems: TItem[],
  getId: (item: TItem) => string,
  createItem: (resource: TResource) => TItem
): TItem[] {
  const selectedIds = new Set(selectedResources.map((resource) => resource.id));
  const ordered: TItem[] = [];
  const seenIds = new Set<string>();

  for (const existing of existingItems) {
    const id = getId(existing);

    if (selectedIds.has(id) && !seenIds.has(id)) {
      ordered.push(existing);
      seenIds.add(id);
    }
  }

  for (const resource of selectedResources) {
    if (!seenIds.has(resource.id)) {
      ordered.push(createItem(resource));
      seenIds.add(resource.id);
    }
  }

  return ordered;
}

function syncSelectionTracking(
  selectedResources: { id: string; amount: number; balance: number }[],
  defaultsMap: Map<string, number>,
  manualIdsSet: Set<string>
): void {
  const selectedIds = new Set<string>();

  for (const resource of selectedResources) {
    selectedIds.add(resource.id);
    defaultsMap.set(resource.id, getDefaultAllocationAmount(resource));
  }

  for (const id of manualIdsSet) {
    if (!selectedIds.has(id)) {
      manualIdsSet.delete(id);
    }
  }
}

function getAvailableCreditCapacity(
  selectedCredits: SelectedPaymentCredit[],
  creditDefaultAmounts?: ReadonlyMap<string, number>,
  manualCreditIds?: ReadonlySet<string>
): number {
  return roundToPrecision(
    selectedCredits.reduce((sum, credit) => {
      if (manualCreditIds?.has(credit.credit_id)) {
        return sum + (Number(credit.amount) || 0);
      }

      const defaultAmount = creditDefaultAmounts?.get(credit.credit_id);

      return sum + (defaultAmount ?? (Number(credit.amount) || 0));
    }, 0),
    6
  );
}

interface ResolveSelectedPaymentInvoicesParams {
  selectedResources: SelectableInvoice[];
  existingInvoices: SelectedPaymentInvoice[];
  selectedCredits: SelectedPaymentCredit[];
  paymentAmount: number;
  capToCredits: boolean;
  invoiceDefaultAmounts?: ReadonlyMap<string, number>;
  manualInvoiceIds?: ReadonlySet<string>;
  creditDefaultAmounts?: ReadonlyMap<string, number>;
  manualCreditIds?: ReadonlySet<string>;
  createId: () => string;
}

export function resolveSelectedPaymentInvoices({
  selectedResources,
  existingInvoices,
  selectedCredits,
  paymentAmount,
  capToCredits,
  invoiceDefaultAmounts,
  manualInvoiceIds,
  creditDefaultAmounts,
  manualCreditIds,
  createId,
}: ResolveSelectedPaymentInvoicesParams): SelectedPaymentInvoice[] {
  const mergedDefaults = new Map(invoiceDefaultAmounts);

  for (const resource of selectedResources) {
    mergedDefaults.set(resource.id, getDefaultAllocationAmount(resource));
  }

  const orderedInvoices = orderSelectedItems(
    selectedResources,
    existingInvoices,
    (invoice) => invoice.invoice_id,
    (resource) => ({
      _id: createId(),
      invoice_id: resource.id,
      amount: getDefaultAllocationAmount(resource),
    })
  );

  // When callers do not pass explicit manualInvoiceIds, treat pre-existing
  // invoice rows as locked so manual amounts are preserved.
  const effectiveManualIds =
    manualInvoiceIds ??
    new Set(existingInvoices.map((invoice) => invoice.invoice_id));

  return rebalanceAutoPaymentInvoices({
    existingInvoices: orderedInvoices,
    selectedCredits,
    paymentAmount,
    capToCredits,
    invoiceDefaultAmounts: mergedDefaults,
    manualInvoiceIds: effectiveManualIds,
    creditDefaultAmounts,
    manualCreditIds,
  });
}

interface RebalanceAutoPaymentInvoicesParams {
  existingInvoices: SelectedPaymentInvoice[];
  selectedCredits: SelectedPaymentCredit[];
  paymentAmount: number;
  capToCredits: boolean;
  invoiceDefaultAmounts: ReadonlyMap<string, number>;
  manualInvoiceIds: ReadonlySet<string>;
  creditDefaultAmounts?: ReadonlyMap<string, number>;
  manualCreditIds?: ReadonlySet<string>;
}

export function rebalanceAutoPaymentInvoices({
  existingInvoices,
  selectedCredits,
  paymentAmount,
  capToCredits,
  invoiceDefaultAmounts,
  manualInvoiceIds,
  creditDefaultAmounts,
  manualCreditIds,
}: RebalanceAutoPaymentInvoicesParams): SelectedPaymentInvoice[] {
  if (!capToCredits || existingInvoices.length === 0) {
    return existingInvoices;
  }

  const creditsTotal = getAvailableCreditCapacity(
    selectedCredits,
    creditDefaultAmounts,
    manualCreditIds
  );
  const shouldCapToCredits =
    selectedCredits.length > 0 && creditsTotal > 0 && !paymentAmount;

  if (!shouldCapToCredits) {
    return existingInvoices.map((invoice) => {
      if (manualInvoiceIds.has(invoice.invoice_id)) {
        return invoice;
      }

      const defaultAmount =
        invoiceDefaultAmounts.get(invoice.invoice_id) ?? invoice.amount;

      return defaultAmount === invoice.amount
        ? invoice
        : { ...invoice, amount: defaultAmount };
    });
  }

  const manualTotal = roundToPrecision(
    existingInvoices.reduce(
      (sum, invoice) =>
        sum +
        (manualInvoiceIds.has(invoice.invoice_id)
          ? Number(invoice.amount) || 0
          : 0),
      0
    ),
    6
  );

  let remainingCredit = Math.max(
    0,
    roundToPrecision(creditsTotal - manualTotal, 6)
  );

  return existingInvoices.map((invoice) => {
    if (manualInvoiceIds.has(invoice.invoice_id)) {
      return invoice;
    }

    const defaultAmount =
      invoiceDefaultAmounts.get(invoice.invoice_id) ?? invoice.amount;

    if (defaultAmount <= 0) {
      return defaultAmount === invoice.amount
        ? invoice
        : { ...invoice, amount: defaultAmount };
    }

    const cappedAmount = roundToPrecision(
      Math.min(defaultAmount, remainingCredit),
      6
    );
    remainingCredit = Math.max(
      0,
      roundToPrecision(remainingCredit - cappedAmount, 6)
    );

    return cappedAmount === invoice.amount
      ? invoice
      : { ...invoice, amount: cappedAmount };
  });
}

interface RebalancePaymentCreditsParams {
  credits: SelectedPaymentCredit[];
  selectedInvoices: Pick<SelectedPaymentInvoice, 'amount'>[];
  paymentAmount: number;
  creditDefaultAmounts: ReadonlyMap<string, number>;
  manualCreditIds: ReadonlySet<string>;
}

export function rebalancePaymentCredits({
  credits,
  selectedInvoices,
  paymentAmount,
  creditDefaultAmounts,
  manualCreditIds,
}: RebalancePaymentCreditsParams): SelectedPaymentCredit[] {
  if (credits.length === 0) {
    return credits;
  }

  if (selectedInvoices.length === 0) {
    return credits.map((credit) => {
      if (manualCreditIds.has(credit.credit_id)) {
        return credit;
      }

      const defaultAmount =
        creditDefaultAmounts.get(credit.credit_id) ?? credit.amount;

      return defaultAmount === credit.amount
        ? credit
        : { ...credit, amount: defaultAmount };
    });
  }

  const invoicesTotal = roundToPrecision(
    selectedInvoices.reduce(
      (sum, invoice) => sum + (Number(invoice.amount) || 0),
      0
    ),
    6
  );
  const cashAmount = Math.max(0, Number(paymentAmount) || 0);
  const targetCreditTotal = Math.max(
    0,
    roundToPrecision(invoicesTotal - cashAmount, 6)
  );
  const manualTotal = roundToPrecision(
    credits.reduce(
      (sum, credit) =>
        sum +
        (manualCreditIds.has(credit.credit_id)
          ? Number(credit.amount) || 0
          : 0),
      0
    ),
    6
  );

  let remainingTarget = Math.max(
    0,
    roundToPrecision(targetCreditTotal - manualTotal, 6)
  );

  return credits.map((credit) => {
    if (manualCreditIds.has(credit.credit_id)) {
      return credit;
    }

    const defaultAmount =
      creditDefaultAmounts.get(credit.credit_id) ??
      (Number(credit.amount) || 0);

    if (defaultAmount <= 0) {
      return defaultAmount === credit.amount
        ? credit
        : { ...credit, amount: defaultAmount };
    }

    const allocatedAmount = roundToPrecision(
      Math.min(defaultAmount, remainingTarget),
      6
    );
    remainingTarget = Math.max(
      0,
      roundToPrecision(remainingTarget - allocatedAmount, 6)
    );

    return allocatedAmount === credit.amount
      ? credit
      : { ...credit, amount: allocatedAmount };
  });
}

export function applyInvoiceSelection<T extends PaymentAllocationState>(
  state: T,
  selectedResources: SelectableInvoice[],
  tracking: AllocationTracking,
  options: { capToCredits: boolean; createId: () => string }
): T {
  syncSelectionTracking(
    selectedResources,
    tracking.invoiceDefaults,
    tracking.manualInvoiceIds
  );

  if (selectedResources.length === 0) {
    return {
      ...state,
      invoices: [],
      credits: rebalancePaymentCredits({
        credits: state.credits,
        selectedInvoices: [],
        paymentAmount: state.amount,
        creditDefaultAmounts: tracking.creditDefaults,
        manualCreditIds: tracking.manualCreditIds,
      }),
    };
  }

  const nextInvoices = resolveSelectedPaymentInvoices({
    selectedResources,
    existingInvoices: state.invoices,
    selectedCredits: state.credits,
    paymentAmount: state.amount,
    capToCredits: options.capToCredits,
    invoiceDefaultAmounts: tracking.invoiceDefaults,
    manualInvoiceIds: tracking.manualInvoiceIds,
    creditDefaultAmounts: tracking.creditDefaults,
    manualCreditIds: tracking.manualCreditIds,
    createId: options.createId,
  });

  const nextCredits = rebalancePaymentCredits({
    credits: state.credits,
    selectedInvoices: nextInvoices,
    paymentAmount: state.amount,
    creditDefaultAmounts: tracking.creditDefaults,
    manualCreditIds: tracking.manualCreditIds,
  });

  return {
    ...state,
    invoices: nextInvoices,
    credits: nextCredits,
  };
}

export function applyCreditSelection<T extends PaymentAllocationState>(
  state: T,
  selectedResources: SelectableCredit[],
  tracking: AllocationTracking,
  options: { capToCredits: boolean; createId: () => string }
): T {
  syncSelectionTracking(
    selectedResources,
    tracking.creditDefaults,
    tracking.manualCreditIds
  );

  if (selectedResources.length === 0) {
    const nextInvoices = rebalanceAutoPaymentInvoices({
      existingInvoices: state.invoices,
      selectedCredits: [],
      paymentAmount: state.amount,
      capToCredits: options.capToCredits,
      invoiceDefaultAmounts: tracking.invoiceDefaults,
      manualInvoiceIds: tracking.manualInvoiceIds,
      creditDefaultAmounts: tracking.creditDefaults,
      manualCreditIds: tracking.manualCreditIds,
    });

    return {
      ...state,
      invoices: nextInvoices,
      credits: [],
    };
  }

  const orderedCredits = orderSelectedItems(
    selectedResources,
    state.credits,
    (credit) => credit.credit_id,
    (resource) => ({
      _id: options.createId(),
      credit_id: resource.id,
      amount: getDefaultAllocationAmount(resource),
    })
  );

  const nextInvoices = rebalanceAutoPaymentInvoices({
    existingInvoices: state.invoices,
    selectedCredits: orderedCredits,
    paymentAmount: state.amount,
    capToCredits: options.capToCredits,
    invoiceDefaultAmounts: tracking.invoiceDefaults,
    manualInvoiceIds: tracking.manualInvoiceIds,
    creditDefaultAmounts: tracking.creditDefaults,
    manualCreditIds: tracking.manualCreditIds,
  });

  const nextCredits = rebalancePaymentCredits({
    credits: orderedCredits,
    selectedInvoices: nextInvoices,
    paymentAmount: state.amount,
    creditDefaultAmounts: tracking.creditDefaults,
    manualCreditIds: tracking.manualCreditIds,
  });

  return {
    ...state,
    invoices: nextInvoices,
    credits: nextCredits,
  };
}

export function applyCreditAmountEdit<T extends PaymentAllocationState>(
  state: T,
  creditId: string,
  nextAmount: number,
  tracking: AllocationTracking
): T {
  const existing = state.credits.find(
    (credit) => credit.credit_id === creditId
  );

  if (
    !existing ||
    roundToPrecision(nextAmount, 6) ===
      roundToPrecision(Number(existing.amount) || 0, 6)
  ) {
    return state;
  }

  tracking.manualCreditIds.add(creditId);

  const updatedCredits = state.credits.map((credit) =>
    credit.credit_id === creditId ? { ...credit, amount: nextAmount } : credit
  );

  return {
    ...state,
    credits: rebalancePaymentCredits({
      credits: updatedCredits,
      selectedInvoices: state.invoices,
      paymentAmount: state.amount,
      creditDefaultAmounts: tracking.creditDefaults,
      manualCreditIds: tracking.manualCreditIds,
    }),
  };
}

export function applyInvoiceAmountEdit<T extends PaymentAllocationState>(
  state: T,
  invoiceId: string,
  nextAmount: number,
  tracking: AllocationTracking
): T {
  const existing = state.invoices.find(
    (invoice) => invoice.invoice_id === invoiceId
  );

  if (
    !existing ||
    roundToPrecision(nextAmount, 6) ===
      roundToPrecision(Number(existing.amount) || 0, 6)
  ) {
    return state;
  }

  tracking.manualInvoiceIds.add(invoiceId);

  const updatedInvoices = state.invoices.map((invoice) =>
    invoice.invoice_id === invoiceId
      ? { ...invoice, amount: nextAmount }
      : invoice
  );

  return {
    ...state,
    invoices: updatedInvoices,
    credits: rebalancePaymentCredits({
      credits: state.credits,
      selectedInvoices: updatedInvoices,
      paymentAmount: state.amount,
      creditDefaultAmounts: tracking.creditDefaults,
      manualCreditIds: tracking.manualCreditIds,
    }),
  };
}

export function applyPaymentAmountEdit<T extends PaymentAllocationState>(
  state: T,
  nextAmount: number,
  tracking: AllocationTracking,
  options: { capToCredits: boolean }
): T {
  if (
    roundToPrecision(nextAmount, 6) ===
    roundToPrecision(Number(state.amount) || 0, 6)
  ) {
    return state;
  }

  const nextInvoices = rebalanceAutoPaymentInvoices({
    existingInvoices: state.invoices,
    selectedCredits: state.credits,
    paymentAmount: nextAmount,
    capToCredits: options.capToCredits,
    invoiceDefaultAmounts: tracking.invoiceDefaults,
    manualInvoiceIds: tracking.manualInvoiceIds,
    creditDefaultAmounts: tracking.creditDefaults,
    manualCreditIds: tracking.manualCreditIds,
  });

  const nextCredits = rebalancePaymentCredits({
    credits: state.credits,
    selectedInvoices: nextInvoices,
    paymentAmount: nextAmount,
    creditDefaultAmounts: tracking.creditDefaults,
    manualCreditIds: tracking.manualCreditIds,
  });

  return {
    ...state,
    amount: nextAmount,
    invoices: nextInvoices,
    credits: nextCredits,
  };
}

export function preparePaymentForSave<
  T extends Pick<PaymentAllocationState, 'credits'>,
>(payment: T): T {
  const activeCredits = payment.credits.filter(
    (credit) => (Number(credit.amount) || 0) > 0
  );

  if (activeCredits.length === payment.credits.length) {
    return payment;
  }

  return {
    ...payment,
    credits: activeCredits,
  };
}

export function calculateImpliedPaymentAmount(
  invoices: Pick<SelectedPaymentInvoice, 'amount'>[],
  credits: Pick<SelectedPaymentCredit, 'amount'>[]
): number | null {
  if (invoices.length === 0) {
    return null;
  }

  const invoicesTotal = roundToPrecision(
    invoices.reduce((sum, invoice) => sum + (Number(invoice.amount) || 0), 0),
    6
  );
  const creditsTotal = roundToPrecision(
    credits.reduce((sum, credit) => sum + (Number(credit.amount) || 0), 0),
    6
  );

  return Math.max(0, roundToPrecision(invoicesTotal - creditsTotal, 6));
}
