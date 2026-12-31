/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { productLineItemTags } from '$app/common/helpers/line-item-tags';
import { Currency } from '$app/common/interfaces/currency';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { Product } from '$app/common/interfaces/product';

export interface ProductLineItemCompanySettings {
  fill_products?: boolean;
  enable_product_quantity?: boolean;
  default_quantity?: boolean;
  convert_products?: boolean;
  settings?: {
    currency_id?: string;
  };
}

export type CurrencyRateResolver = (
  currencyId: string | number
) => Pick<Currency, 'exchange_rate'> | undefined;

export interface ApplyProductToLineItemParams {
  lineItem: InvoiceItem;
  product: Product;
  company?: ProductLineItemCompanySettings;
  clientCurrencyId?: string;
  resolveCurrency?: CurrencyRateResolver;
  relationType?: 'client_id' | 'vendor_id';
  type?: 'product' | 'task';
  preserveBilling?: boolean;
  withOptionalLines?: boolean;
  fallbackNotesToProductKey?: boolean;
  disableQuickbooksIntegration?: boolean;
}

export function isBlankManualTaskLine(lineItem: InvoiceItem): boolean {
  return (
    !lineItem.task_id &&
    !lineItem.notes &&
    !lineItem.product_key &&
    !lineItem.tags &&
    !lineItem.cost &&
    lineItem.quantity === 1
  );
}

export function applyProductToLineItem({
  lineItem,
  product,
  company,
  clientCurrencyId,
  resolveCurrency,
  relationType = 'client_id',
  type = 'product',
  preserveBilling = false,
  withOptionalLines = false,
  fallbackNotesToProductKey = false,
  disableQuickbooksIntegration = import.meta.env
    .VITE_DISABLE_QUICKBOOKS_INTEGRATION === 'true',
}: ApplyProductToLineItemParams): InvoiceItem {
  const next: InvoiceItem = { ...lineItem };

  next.product_key = product.product_key || next.product_key;

  const currentPrice =
    product.cost > 0 && relationType === 'vendor_id'
      ? product.cost
      : product.price || 0;

  // Task lines own their logged hours, rate, and tags (including valid 0
  // values), so selecting a service never overwrites quantity or tags and
  // fills remaining metadata additively. A brand-new blank manual task row
  // still fills its initial rate unless preserveBilling is set. Product lines
  // take the selected product's values, replacing the previous product's.
  const additive = type === 'task';
  const shouldFill = (populated: boolean) => !additive || !populated;
  const shouldFillCost =
    !additive || (!preserveBilling && isBlankManualTaskLine(lineItem));

  if (company?.fill_products && !additive) {
    if (!company.enable_product_quantity) {
      next.quantity = 1;
    } else {
      next.quantity = company.default_quantity ? 1 : (product.quantity ?? 1);
    }
  }

  if (company?.fill_products && shouldFillCost) {
    const companyCurrencyId = company.settings?.currency_id;

    if (
      company.convert_products &&
      clientCurrencyId &&
      companyCurrencyId &&
      clientCurrencyId !== companyCurrencyId &&
      resolveCurrency
    ) {
      const clientCurrency = resolveCurrency(clientCurrencyId);
      const companyCurrency = resolveCurrency(companyCurrencyId);
      const clientRate = Number(clientCurrency?.exchange_rate);
      const companyRate = Number(companyCurrency?.exchange_rate);

      if (
        Number.isFinite(clientRate) &&
        clientRate > 0 &&
        Number.isFinite(companyRate) &&
        companyRate > 0
      ) {
        next.cost = currentPrice * (clientRate / companyRate);
      } else {
        next.cost = currentPrice;
      }
    } else {
      next.cost = currentPrice;
    }
  }

  const fillNotes = additive || Boolean(company?.fill_products);
  const productNotes = fallbackNotesToProductKey
    ? product.notes || product.product_key
    : product.notes;

  if (fillNotes && productNotes && shouldFill(Boolean(next.notes))) {
    next.notes = productNotes;
  }

  if (shouldFill(Boolean(next.tax_name1 || next.tax_rate1))) {
    next.tax_name1 = product.tax_name1 || '';
    next.tax_rate1 = product.tax_rate1 || 0;
  }

  if (shouldFill(Boolean(next.tax_name2 || next.tax_rate2))) {
    next.tax_name2 = product.tax_name2 || '';
    next.tax_rate2 = product.tax_rate2 || 0;
  }

  if (shouldFill(Boolean(next.tax_name3 || next.tax_rate3))) {
    next.tax_name3 = product.tax_name3 || '';
    next.tax_rate3 = product.tax_rate3 || 0;
  }

  if (shouldFill(Boolean(next.custom_value1))) {
    next.custom_value1 = product.custom_value1 || '';
  }

  if (shouldFill(Boolean(next.custom_value2))) {
    next.custom_value2 = product.custom_value2 || '';
  }

  if (shouldFill(Boolean(next.custom_value3))) {
    next.custom_value3 = product.custom_value3 || '';
  }

  if (shouldFill(Boolean(next.custom_value4))) {
    next.custom_value4 = product.custom_value4 || '';
  }

  // '1' is the default tax category, so it counts as not populated.
  if (shouldFill(Boolean(next.tax_id && next.tax_id !== '1'))) {
    next.tax_id = product.tax_id || '1';
  }

  if (shouldFill(Boolean(next.product_cost))) {
    next.product_cost = product.cost;
  }

  if (
    !disableQuickbooksIntegration &&
    shouldFill(Boolean(next.income_account_id))
  ) {
    next.income_account_id = product.income_account_id || '';
  }

  if (type === 'product') {
    next.tags = productLineItemTags(product);
  }

  if (withOptionalLines && product.is_optional) {
    next.is_optional = true;
  }

  return next;
}
