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

interface ResolveSelectedPaymentInvoicesParams {
  selectedResources: SelectableInvoice[];
  existingInvoices: SelectedPaymentInvoice[];
  selectedCredits: SelectedPaymentCredit[];
  paymentAmount: number;
  capToCredits: boolean;
  createId: () => string;
}

export function resolveSelectedPaymentInvoices({
  selectedResources,
  existingInvoices,
  selectedCredits,
  paymentAmount,
  capToCredits,
  createId,
}: ResolveSelectedPaymentInvoicesParams): SelectedPaymentInvoice[] {
  const creditsTotal = roundToPrecision(
    selectedCredits.reduce(
      (sum, credit) => sum + (Number(credit.amount) || 0),
      0
    ),
    6
  );
  const shouldCapToCredits =
    capToCredits &&
    selectedCredits.length > 0 &&
    creditsTotal > 0 &&
    !paymentAmount;

  const existingById = new Map(
    existingInvoices.map((invoice) => [invoice.invoice_id, invoice])
  );

  let remainingCredit = 0;

  if (shouldCapToCredits) {
    const alreadyAllocated = selectedResources.reduce((sum, resource) => {
      const existing = existingById.get(resource.id);

      return sum + (existing ? Number(existing.amount) || 0 : 0);
    }, 0);

    remainingCredit = Math.max(
      0,
      roundToPrecision(creditsTotal - alreadyAllocated, 6)
    );
  }

  return selectedResources.map((resource) => {
    const existing = existingById.get(resource.id);

    if (existing) {
      return existing;
    }

    const defaultAmount =
      resource.balance > 0 ? resource.balance : resource.amount;

    if (!shouldCapToCredits || defaultAmount <= 0) {
      return {
        _id: createId(),
        invoice_id: resource.id,
        amount: defaultAmount,
      };
    }

    const cappedAmount = roundToPrecision(
      Math.min(defaultAmount, remainingCredit),
      6
    );
    remainingCredit = Math.max(
      0,
      roundToPrecision(remainingCredit - cappedAmount, 6)
    );

    return {
      _id: createId(),
      invoice_id: resource.id,
      amount: cappedAmount,
    };
  });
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
