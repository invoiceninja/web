/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Client } from '$app/common/interfaces/client';
import { Company } from '$app/common/interfaces/company.interface';
import { Invoice } from '$app/common/interfaces/invoice';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';

export const TAX_SLOTS = [1, 2, 3] as const;

export type TaxSlot = (typeof TAX_SLOTS)[number];

export type InvoiceTaxFields = Pick<
  Invoice,
  | 'tax_name1'
  | 'tax_rate1'
  | 'tax_name2'
  | 'tax_rate2'
  | 'tax_name3'
  | 'tax_rate3'
>;

export const TAX_FIELDS: Record<
  TaxSlot,
  {
    name: 'tax_name1' | 'tax_name2' | 'tax_name3';
    rate: 'tax_rate1' | 'tax_rate2' | 'tax_rate3';
  }
> = {
  1: { name: 'tax_name1', rate: 'tax_rate1' },
  2: { name: 'tax_name2', rate: 'tax_rate2' },
  3: { name: 'tax_name3', rate: 'tax_rate3' },
};

export const visibleTaxSlots = (item: InvoiceItem, enabled: number) => {
  const applied = TAX_SLOTS.filter(
    (slot) => slot <= enabled && Boolean(item[TAX_FIELDS[slot].name])
  );

  const free = TAX_SLOTS.find(
    (slot) => slot <= enabled && !item[TAX_FIELDS[slot].name]
  );

  return free ? [...applied, free] : applied;
};

export const resolveDefaultTaxSlot = (
  slot: TaxSlot,
  company: Company | undefined,
  client?: Client
): { name: string; rate: number } => {
  const field = TAX_FIELDS[slot];
  const sources = [
    client?.settings,
    client?.group_settings?.settings,
    company?.settings,
  ];

  for (const source of sources) {
    const name = source?.[field.name];

    if (name) {
      return {
        name: String(name),
        rate: Number(source?.[field.rate] ?? 0),
      };
    }
  }

  return { name: '', rate: 0 };
};

export const emptyTaxFields = (): InvoiceTaxFields => ({
  tax_name1: '',
  tax_rate1: 0,
  tax_name2: '',
  tax_rate2: 0,
  tax_name3: '',
  tax_rate3: 0,
});

export const defaultInvoiceTaxes = (
  company: Company | undefined,
  client?: Client
): InvoiceTaxFields => {
  const enabled =
    company && !client?.is_tax_exempt
      ? Number(company.enabled_tax_rates ?? 0)
      : 0;

  return TAX_SLOTS.reduce((acc, slot) => {
    const field = TAX_FIELDS[slot];
    const resolved =
      slot <= enabled
        ? resolveDefaultTaxSlot(slot, company, client)
        : { name: '', rate: 0 };

    return {
      ...acc,
      [field.name]: resolved.name,
      [field.rate]: resolved.rate,
    };
  }, {} as InvoiceTaxFields);
};

export const defaultItemTaxes = (
  company: Company | undefined,
  client?: Client
): InvoiceTaxFields => defaultLineItemTaxes(undefined, company, client);

export const resetLineItemTaxes = (
  items: InvoiceItem[],
  company: Company | undefined,
  client?: Client
): InvoiceItem[] => {
  const taxes = client ? defaultItemTaxes(company, client) : emptyTaxFields();

  return items.map((item) => ({
    ...item,
    ...taxes,
  }));
};

export const fillLineItemTaxes = (
  items: InvoiceItem[],
  company: Company | undefined,
  client?: Client
): InvoiceItem[] => {
  return items.map((item) => ({
    ...item,
    ...defaultLineItemTaxes(item, company, client),
  }));
};

export const defaultLineItemTaxes = (
  existing: Partial<InvoiceTaxFields> | undefined,
  company: Company | undefined,
  client?: Client
): InvoiceTaxFields => {
  const enabledItemRates = Number(company?.enabled_item_tax_rates ?? 0);

  if (!company || client?.is_tax_exempt || enabledItemRates <= 0) {
    return emptyTaxFields();
  }

  const applyDefaults = !Number(company.enabled_tax_rates ?? 0);

  return TAX_SLOTS.reduce((acc, slot) => {
    const field = TAX_FIELDS[slot];

    if (slot > enabledItemRates) {
      return {
        ...acc,
        [field.name]: '',
        [field.rate]: 0,
      };
    }

    let name = existing?.[field.name] || '';
    let rate = existing?.[field.rate] || 0;

    if (applyDefaults && !name && !Number(rate)) {
      const resolved = resolveDefaultTaxSlot(slot, company, client);

      if (resolved.name) {
        name = resolved.name;
        rate = resolved.rate;
      }
    }

    return {
      ...acc,
      [field.name]: name,
      [field.rate]: rate,
    };
  }, {} as InvoiceTaxFields);
};
