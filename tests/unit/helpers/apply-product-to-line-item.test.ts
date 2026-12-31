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
  InvoiceItem,
  InvoiceItemType,
} from '$app/common/interfaces/invoice-item';
import { Product } from '$app/common/interfaces/product';
import { applyProductToLineItem } from '$app/pages/invoices/common/helpers/apply-product-to-line-item';
import {
  applyProductToWizardItem,
  productToItem,
} from '$app/pages/invoices/wizard/common/helpers/work-rows';

const baseProduct: Product = {
  id: 'prod-1',
  user_id: 'user-1',
  assigned_user_id: '',
  product_key: 'pro_plan',
  notes: 'Pro subscription',
  cost: 40,
  price: 100,
  quantity: 3,
  tax_name1: 'VAT',
  tax_rate1: 20,
  tax_name2: 'State',
  tax_rate2: 5,
  tax_name3: 'City',
  tax_rate3: 2,
  tax_id: '3',
  custom_value1: 'cv1',
  custom_value2: 'cv2',
  custom_value3: 'cv3',
  custom_value4: 'cv4',
  income_account_id: 'acct-9',
  tags: [{ name: 'SaaS', color: '#000000', tag_id: 't-1' }],
} as unknown as Product;

const blankItem = (overrides: Partial<InvoiceItem> = {}): InvoiceItem =>
  ({
    _id: 'line-1',
    type_id: InvoiceItemType.Product,
    product_key: '',
    notes: '',
    cost: 0,
    product_cost: 0,
    quantity: 0,
    tax_name1: '',
    tax_rate1: 0,
    tax_name2: '',
    tax_rate2: 0,
    tax_name3: '',
    tax_rate3: 0,
    tax_id: '1',
    custom_value1: '',
    custom_value2: '',
    custom_value3: '',
    custom_value4: '',
    income_account_id: '',
    tags: '',
    ...overrides,
  }) as InvoiceItem;

const currencyRates: Record<string, { exchange_rate: number }> = {
  '1': { exchange_rate: 1 },
  '2': { exchange_rate: 0.9 },
  '3': { exchange_rate: 0 },
  '4': { exchange_rate: -0.5 },
  '5': { exchange_rate: Number.NaN },
};

describe('applyProductToLineItem', () => {
  it('maps product_cost, custom fields, taxes, tax_id, income_account_id, and tags (#59)', () => {
    const result = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: false,
        convert_products: false,
        settings: { currency_id: '1' },
      },
      disableQuickbooksIntegration: false,
    });

    expect(result).toMatchObject({
      product_key: 'pro_plan',
      notes: 'Pro subscription',
      cost: 100,
      product_cost: 40,
      quantity: 3,
      tax_name1: 'VAT',
      tax_rate1: 20,
      tax_name2: 'State',
      tax_rate2: 5,
      tax_name3: 'City',
      tax_rate3: 2,
      tax_id: '3',
      custom_value1: 'cv1',
      custom_value2: 'cv2',
      custom_value3: 'cv3',
      custom_value4: 'cv4',
      income_account_id: 'acct-9',
    });
    expect(result.tags).toBe('SaaS');
  });

  it('respects fill_products = false without overwriting quantity, cost, or notes', () => {
    const result = applyProductToLineItem({
      lineItem: blankItem({
        quantity: 2,
        cost: 75,
        notes: 'Manual description',
      }),
      product: baseProduct,
      company: {
        fill_products: false,
        enable_product_quantity: true,
        default_quantity: false,
        convert_products: true,
        settings: { currency_id: '1' },
      },
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
      disableQuickbooksIntegration: false,
    });

    expect(result).toMatchObject({
      product_key: 'pro_plan',
      quantity: 2,
      cost: 75,
      notes: 'Manual description',
      product_cost: 40,
      tax_name1: 'VAT',
      tax_rate1: 20,
      custom_value1: 'cv1',
      income_account_id: 'acct-9',
    });
  });

  it('applies enable_product_quantity and default_quantity settings', () => {
    const disabled = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: false,
        default_quantity: false,
      },
    });
    const defaultOne = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: true,
      },
    });
    const fromProduct = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: false,
      },
    });

    expect(disabled.quantity).toBe(1);
    expect(defaultOne.quantity).toBe(1);
    expect(fromProduct.quantity).toBe(3);
  });

  it('converts product price only when convert_products is enabled and currencies differ', () => {
    const converted = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        convert_products: true,
        settings: { currency_id: '1' },
      },
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
    });
    const disabled = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        convert_products: false,
        settings: { currency_id: '1' },
      },
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
    });
    const sameCurrency = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        convert_products: true,
        settings: { currency_id: '1' },
      },
      clientCurrencyId: '1',
      resolveCurrency: (id) => currencyRates[String(id)],
    });
    const missingCurrency = applyProductToLineItem({
      lineItem: blankItem(),
      product: baseProduct,
      company: {
        fill_products: true,
        convert_products: true,
        settings: { currency_id: '3' },
      },
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
    });

    expect(converted.cost).toBe(90);
    expect(disabled.cost).toBe(100);
    expect(sameCurrency.cost).toBe(100);
    expect(missingCurrency.cost).toBe(100);
  });

  it('falls back to unconverted price when client exchange rate is zero, negative, or NaN', () => {
    for (const clientCurrencyId of ['3', '4', '5']) {
      const result = applyProductToLineItem({
        lineItem: blankItem(),
        product: baseProduct,
        company: {
          fill_products: true,
          convert_products: true,
          settings: { currency_id: '1' },
        },
        clientCurrencyId,
        resolveCurrency: (id) => currencyRates[String(id)],
      });

      expect(result.cost).toBe(100);
    }
  });

  it('handles fallbackNotesToProductKey option', () => {
    const productWithoutNotes = { ...baseProduct, notes: '' };
    const withFallback = applyProductToLineItem({
      lineItem: blankItem(),
      product: productWithoutNotes,
      company: { fill_products: true },
      fallbackNotesToProductKey: true,
    });
    const withoutFallback = applyProductToLineItem({
      lineItem: blankItem(),
      product: productWithoutNotes,
      company: { fill_products: true },
      fallbackNotesToProductKey: false,
    });

    expect(withFallback.notes).toBe('pro_plan');
    expect(withoutFallback.notes).toBe('');
  });

  it('is additive on task lines and preserves existing values', () => {
    const existingTags = 'Task';
    const result = applyProductToLineItem({
      lineItem: blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 4,
        cost: 125,
        notes: 'Logged work',
        tags: existingTags,
        tax_name1: 'GST',
        tax_rate1: 10,
        custom_value1: 'existing-cv',
        product_cost: 55,
      }),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: false,
      },
      type: 'task',
    });

    expect(result).toMatchObject({
      product_key: 'pro_plan',
      quantity: 4,
      cost: 125,
      notes: 'Logged work',
      tax_name1: 'GST',
      tax_rate1: 10,
      tax_name2: 'State',
      tax_rate2: 5,
      custom_value1: 'existing-cv',
      custom_value2: 'cv2',
      product_cost: 55,
    });
    expect(result.tags).toBe(existingTags);
  });

  it('preserves zero hours and zero rates on task lines', () => {
    const zeroHours = applyProductToLineItem({
      lineItem: blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 0,
        cost: 80,
      }),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: false,
      },
      type: 'task',
    });

    const zeroRate = applyProductToLineItem({
      lineItem: blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 3,
        cost: 0,
      }),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: false,
      },
      type: 'task',
    });

    const bothZero = applyProductToLineItem({
      lineItem: blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 0,
        cost: 0,
      }),
      product: baseProduct,
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: false,
      },
      type: 'task',
    });

    expect(zeroHours).toMatchObject({ quantity: 0, cost: 80 });
    expect(zeroRate).toMatchObject({ quantity: 3, cost: 0 });
    expect(bothZero).toMatchObject({ quantity: 0, cost: 0 });
  });

  it('fills cost on a blank manual task row unless preserveBilling is set or metadata exists', () => {
    const company = {
      fill_products: true,
      enable_product_quantity: true,
      default_quantity: false,
      convert_products: true,
      settings: { currency_id: '1' },
    };

    const blankTask = applyProductToLineItem({
      lineItem: blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 1,
        cost: 0,
      }),
      product: baseProduct,
      company,
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
      type: 'task',
    });

    expect(blankTask).toMatchObject({
      product_key: 'pro_plan',
      quantity: 1,
      cost: 90,
      notes: 'Pro subscription',
    });

    const preserved = applyProductToLineItem({
      lineItem: blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 1,
        cost: 0,
      }),
      product: baseProduct,
      company,
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
      type: 'task',
      preserveBilling: true,
    });

    expect(preserved).toMatchObject({ quantity: 1, cost: 0 });

    const withExistingMetadata = [
      blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 1,
        cost: 0,
        task_id: 't-1',
      }),
      blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 1,
        cost: 0,
        notes: 'Logged work',
      }),
      blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 1,
        cost: 0,
        product_key: 'old_key',
      }),
      blankItem({
        type_id: InvoiceItemType.Task,
        quantity: 1,
        cost: 0,
        tags: 'Task',
      }),
      blankItem({ type_id: InvoiceItemType.Task, quantity: 2, cost: 0 }),
    ];

    for (const item of withExistingMetadata) {
      const result = applyProductToLineItem({
        lineItem: item,
        product: baseProduct,
        company,
        clientCurrencyId: '2',
        resolveCurrency: (id) => currencyRates[String(id)],
        type: 'task',
      });

      expect(result.cost).toBe(0);
    }
  });
});

describe('applyProductToWizardItem (guided invoice editor)', () => {
  it('clears search text on task rows and preserves zero hours, zero rate, and tags', () => {
    const zeroHours = applyProductToWizardItem(
      blankItem({
        type_id: InvoiceItemType.Task,
        notes: 'con',
        quantity: 0,
        cost: 80,
        tags: 'TaskTag',
      }),
      baseProduct,
      {
        company: {
          fill_products: true,
          enable_product_quantity: true,
          default_quantity: false,
        },
      }
    );

    const zeroRate = applyProductToWizardItem(
      blankItem({
        type_id: InvoiceItemType.Task,
        notes: 'con',
        quantity: 3,
        cost: 0,
        tags: '',
      }),
      { ...baseProduct, notes: '' },
      {
        company: {
          fill_products: false,
          enable_product_quantity: true,
          default_quantity: false,
        },
      }
    );

    expect(zeroHours).toMatchObject({
      type_id: InvoiceItemType.Task,
      product_key: 'pro_plan',
      notes: 'Pro subscription',
      quantity: 0,
      cost: 80,
      tags: 'TaskTag',
    });

    expect(zeroRate).toMatchObject({
      type_id: InvoiceItemType.Task,
      product_key: 'pro_plan',
      notes: 'pro_plan',
      quantity: 3,
      cost: 0,
      tags: '',
    });
  });

  it('preserves zero rate on a guided task row with quantity 1 and no task_id', () => {
    const result = applyProductToWizardItem(
      blankItem({
        type_id: InvoiceItemType.Task,
        notes: 'con',
        quantity: 1,
        cost: 0,
      }),
      baseProduct,
      {
        company: {
          fill_products: true,
          enable_product_quantity: true,
          default_quantity: false,
        },
      }
    );

    expect(result).toMatchObject({
      type_id: InvoiceItemType.Task,
      product_key: 'pro_plan',
      notes: 'Pro subscription',
      quantity: 1,
      cost: 0,
    });
  });

  it('clears search text on product rows when fill_products is disabled', () => {
    const result = applyProductToWizardItem(
      blankItem({
        notes: 'con',
        quantity: 2,
        cost: 50,
      }),
      baseProduct,
      {
        company: {
          fill_products: false,
          enable_product_quantity: true,
          default_quantity: false,
        },
      }
    );

    expect(result).toMatchObject({
      type_id: InvoiceItemType.Product,
      product_key: 'pro_plan',
      notes: '',
      quantity: 2,
      cost: 50,
      product_cost: 40,
      custom_value1: 'cv1',
      custom_value2: 'cv2',
      custom_value3: 'cv3',
      custom_value4: 'cv4',
      tax_name1: 'VAT',
      tax_rate1: 20,
    });
  });

  it('replaces search text with product notes and fills price/quantity when fill_products is enabled', () => {
    const result = applyProductToWizardItem(
      blankItem({
        notes: 'con',
        quantity: 1,
        cost: 0,
      }),
      baseProduct,
      {
        company: {
          fill_products: true,
          enable_product_quantity: true,
          default_quantity: false,
        },
      }
    );

    expect(result).toMatchObject({
      type_id: InvoiceItemType.Product,
      product_key: 'pro_plan',
      notes: 'Pro subscription',
      quantity: 3,
      cost: 100,
    });
  });
});

describe('productToItem (guided invoice editor)', () => {
  it('applies company auto-fill, conversion, product_cost, and custom fields', () => {
    const converted = productToItem(baseProduct, {
      company: {
        fill_products: true,
        enable_product_quantity: true,
        default_quantity: false,
        convert_products: true,
        settings: { currency_id: '1' },
      },
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
    });

    expect(converted).toMatchObject({
      type_id: InvoiceItemType.Product,
      product_key: 'pro_plan',
      cost: 90,
      product_cost: 40,
      quantity: 3,
      custom_value1: 'cv1',
      custom_value4: 'cv4',
    });

    const noAutoFill = productToItem(baseProduct, {
      company: {
        fill_products: false,
        enable_product_quantity: true,
        default_quantity: false,
        convert_products: true,
        settings: { currency_id: '1' },
      },
      clientCurrencyId: '2',
      resolveCurrency: (id) => currencyRates[String(id)],
    });

    expect(noAutoFill).toMatchObject({
      product_key: 'pro_plan',
      cost: 0,
      quantity: 1,
      notes: '',
      product_cost: 40,
      custom_value1: 'cv1',
    });
  });
});
