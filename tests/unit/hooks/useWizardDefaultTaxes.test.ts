import { createStore, Provider } from 'jotai';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Client } from '$app/common/interfaces/client';
import type { Company } from '$app/common/interfaces/company.interface';
import type { Currency } from '$app/common/interfaces/currency';
import type { Invoice } from '$app/common/interfaces/invoice';
import type { Product } from '$app/common/interfaces/product';
import { invoiceAtom } from '$app/pages/invoices/common/atoms';

const mocks = vi.hoisted(() => ({
  company: {
    id: 'company-1',
    enabled_tax_rates: 1,
    enabled_item_tax_rates: 0,
    custom_fields: {},
    settings: {
      currency_id: '1',
      inclusive_taxes: false,
      tax_name1: 'GST',
      tax_rate1: 10,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    },
  } as unknown as Company,
  search: '',
  pathname: '/invoices/guided',
  navigate: vi.fn(),
  request: vi.fn(),
}));

vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => mocks.company,
}));

vi.mock('$app/common/hooks/useRefreshCompanyUsers', () => ({
  useRefreshCompanyUsers: () => vi.fn().mockResolvedValue(undefined),
}));

vi.mock('$app/common/hooks/useResolveCurrency', () => ({
  useResolveCurrency: () => () =>
    ({
      id: '1',
      name: 'US Dollar',
      code: 'USD',
      symbol: '$',
      precision: 2,
      thousand_separator: ',',
      decimal_separator: '.',
      swap_currency_symbol: false,
      exchange_rate: 1,
    }) as Currency,
}));

vi.mock('$app/common/helpers/request', () => ({
  request: (...args: unknown[]) => mocks.request(...args),
}));

vi.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: mocks.pathname }),
  useNavigate: () => mocks.navigate,
  useSearchParams: () => [new URLSearchParams(mocks.search)],
}));

import {
  loadWorkRows,
  productFields,
  productToItem,
} from '$app/pages/invoices/wizard/common/helpers/work-rows';
import {
  useWizard,
  type Wizard,
} from '$app/pages/invoices/wizard/common/hooks/useWizard';

const blankInvoice = (overrides: Partial<Invoice> = {}): Invoice =>
  ({
    id: '',
    client_id: '',
    date: '2026-12-17',
    due_date: '',
    uses_inclusive_taxes: false,
    tax_name1: '',
    tax_rate1: 0,
    tax_name2: '',
    tax_rate2: 0,
    tax_name3: '',
    tax_rate3: 0,
    line_items: [],
    invitations: [],
    discount: 0,
    is_amount_discount: false,
    custom_surcharge1: 0,
    custom_surcharge2: 0,
    custom_surcharge3: 0,
    custom_surcharge4: 0,
    custom_surcharge_tax1: false,
    custom_surcharge_tax2: false,
    custom_surcharge_tax3: false,
    custom_surcharge_tax4: false,
    ...overrides,
  }) as unknown as Invoice;

const makeClient = (overrides: Partial<Client> = {}): Client =>
  ({
    id: 'client-1',
    name: 'Acme Corp',
    display_name: 'Acme Corp',
    is_tax_exempt: false,
    settings: {},
    contacts: [
      { id: 'contact-1', email: 'billing@acme.test', send_email: true },
    ],
    ...overrides,
  }) as unknown as Client;

const makeProduct = (overrides: Partial<Product> = {}): Product =>
  ({
    id: 'prod-1',
    product_key: 'consulting',
    notes: 'Consulting',
    price: 100,
    cost: 0,
    quantity: 1,
    tax_id: '1',
    tax_name1: '',
    tax_rate1: 0,
    tax_name2: '',
    tax_rate2: 0,
    tax_name3: '',
    tax_rate3: 0,
    ...overrides,
  }) as unknown as Product;

let renderer: ReactTestRenderer | undefined;

async function mountWizard(seededAtom?: Invoice) {
  const store = createStore();

  if (seededAtom) {
    store.set(invoiceAtom, seededAtom);
  }

  let current!: Wizard;

  function Harness() {
    current = useWizard();
    return null;
  }

  await act(async () => {
    renderer = create(
      createElement(Provider, { store }, createElement(Harness))
    );
    await Promise.resolve();
    await Promise.resolve();
  });

  return { getWizard: () => current };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });
  mocks.search = '';
  mocks.pathname = '/invoices/guided';
  mocks.company = {
    id: 'company-1',
    enabled_tax_rates: 1,
    enabled_item_tax_rates: 0,
    custom_fields: {},
    settings: {
      currency_id: '1',
      inclusive_taxes: false,
      tax_name1: 'GST',
      tax_rate1: 10,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    },
  } as unknown as Company;
  mocks.request.mockResolvedValue({
    data: { data: blankInvoice() },
  });
});

afterEach(() => {
  if (renderer) {
    act(() => {
      renderer?.unmount();
    });
    renderer = undefined;
  }
  vi.unstubAllGlobals();
});

describe('useWizard default taxes (Issue #1)', () => {
  test('applies company default invoice tax on attachClient and includes it in wizard totals', async () => {
    const { getWizard } = await mountWizard();

    act(() => {
      getWizard().attachClient(makeClient());
      getWizard().setLineItems([
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Service',
          cost: 100,
          quantity: 1,
          tax_name1: '',
          tax_rate1: 0,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ]);
    });

    const wizard = getWizard();
    expect(wizard.invoice?.tax_name1).toBe('GST');
    expect(wizard.invoice?.tax_rate1).toBe(10);
    expect(wizard.totals.subtotal).toBe(100);
    expect(wizard.totals.total).toBe(110);
    expect(wizard.totals.taxRows).toEqual([{ name: 'GST 10 %', total: 10 }]);
  });

  test('resolves invoice taxes in client > group > company priority when multiple rates are enabled', async () => {
    mocks.company.enabled_tax_rates = 2;
    mocks.company.settings.tax_name1 = 'CompanyTax1';
    mocks.company.settings.tax_rate1 = 5;
    mocks.company.settings.tax_name2 = 'CompanyTax2';
    mocks.company.settings.tax_rate2 = 8;

    const { getWizard } = await mountWizard();

    const client = makeClient({
      settings: { tax_name1: 'ClientTax1', tax_rate1: 12 },
      group_settings: {
        settings: {
          tax_name1: 'GroupTax1',
          tax_rate1: 7,
          tax_name2: 'GroupTax2',
          tax_rate2: 15,
        },
      } as unknown as Client['group_settings'],
    });

    act(() => {
      getWizard().attachClient(client);
    });

    const wizard = getWizard();
    expect(wizard.invoice?.tax_name1).toBe('ClientTax1');
    expect(wizard.invoice?.tax_rate1).toBe(12);
    expect(wizard.invoice?.tax_name2).toBe('GroupTax2');
    expect(wizard.invoice?.tax_rate2).toBe(15);
  });

  test('does not apply default invoice taxes for tax-exempt client and clears previously applied defaults', async () => {
    const { getWizard } = await mountWizard();

    act(() => {
      getWizard().attachClient(makeClient({ id: 'taxable-client' }));
    });
    expect(getWizard().invoice?.tax_name1).toBe('GST');
    expect(getWizard().invoice?.tax_rate1).toBe(10);

    act(() => {
      getWizard().attachClient(
        makeClient({ id: 'exempt-client', is_tax_exempt: true })
      );
    });

    expect(getWizard().invoice?.tax_name1).toBe('');
    expect(getWizard().invoice?.tax_rate1).toBe(0);
  });

  test('applies default invoice taxes on non-clone handoff (?action=invoice_expense)', async () => {
    mocks.search = 'action=invoice_expense';
    const handedOff = blankInvoice({
      client_id: 'client-1',
    });
    mocks.request.mockResolvedValue({
      data: {
        data: makeClient({ id: 'client-1' }),
      },
    });

    const { getWizard } = await mountWizard(handedOff);

    expect(mocks.request).toHaveBeenCalledWith(
      'GET',
      expect.stringContaining(
        '/api/v1/clients/client-1?include=group_settings'
      ),
      {},
      { skipIntercept: true }
    );
    expect(getWizard().invoice?.tax_name1).toBe('GST');
    expect(getWizard().invoice?.tax_rate1).toBe(10);
  });

  test('preserves existing invoice taxes during clone handoff (?action=clone)', async () => {
    mocks.search = 'action=clone';
    const cloned = blankInvoice({
      client_id: 'client-1',
      tax_name1: 'LegacyTax',
      tax_rate1: 21,
      line_items: [
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Cloned line',
          cost: 100,
          quantity: 1,
          tax_name1: 'LegacyLine',
          tax_rate1: 14,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ],
    });
    mocks.request.mockResolvedValue({
      data: {
        data: makeClient({ id: 'client-1' }),
      },
    });

    const { getWizard } = await mountWizard(cloned);

    expect(getWizard().invoice?.tax_name1).toBe('LegacyTax');
    expect(getWizard().invoice?.tax_rate1).toBe(21);
    expect(getWizard().invoice?.line_items[0].tax_name1).toBe('LegacyLine');
    expect(getWizard().invoice?.line_items[0].tax_rate1).toBe(14);

    act(() => {
      getWizard().attachClient(
        makeClient({
          id: 'client-2',
          settings: { tax_name1: 'Client2Tax', tax_rate1: 8 },
        })
      );
    });

    expect(getWizard().invoice?.tax_name1).toBe('Client2Tax');
    expect(getWizard().invoice?.tax_rate1).toBe(8);
    expect(getWizard().invoice?.line_items[0].tax_name1).toBe('');
    expect(getWizard().invoice?.line_items[0].tax_rate1).toBe(0);
  });

  test('resets line-item taxes across all slots when switching clients directly or via detachClient', async () => {
    mocks.company.enabled_tax_rates = 0;
    mocks.company.enabled_item_tax_rates = 3;
    mocks.company.settings.tax_name1 = 'Company1';
    mocks.company.settings.tax_rate1 = 5;
    mocks.company.settings.tax_name2 = 'Company2';
    mocks.company.settings.tax_rate2 = 2;
    mocks.company.settings.tax_name3 = 'Company3';
    mocks.company.settings.tax_rate3 = 1;

    const { getWizard } = await mountWizard();

    act(() => {
      getWizard().attachClient(
        makeClient({
          id: 'client-a',
          settings: { tax_name1: 'ClientA1', tax_rate1: 12 },
        })
      );
      getWizard().setLineItems([
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Item 1',
          cost: 100,
          quantity: 1,
          tax_name1: 'Custom1',
          tax_rate1: 9,
          tax_name2: 'Custom2',
          tax_rate2: 4,
          tax_name3: 'Custom3',
          tax_rate3: 3,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ]);
    });

    act(() => {
      getWizard().attachClient(
        makeClient({
          id: 'client-b',
          settings: { tax_name1: 'ClientB1', tax_rate1: 7 },
          group_settings: {
            settings: {
              tax_name2: 'GroupB2',
              tax_rate2: 6,
            },
          } as unknown as Client['group_settings'],
        })
      );
    });

    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: 'ClientB1',
      tax_rate1: 7,
      tax_name2: 'GroupB2',
      tax_rate2: 6,
      tax_name3: 'Company3',
      tax_rate3: 1,
    });

    act(() => {
      getWizard().detachClient();
    });

    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });

    act(() => {
      getWizard().attachClient(
        makeClient({
          id: 'client-c',
          settings: { tax_name1: 'ClientC1', tax_rate1: 15 },
        })
      );
    });

    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: 'ClientC1',
      tax_rate1: 15,
      tax_name2: 'Company2',
      tax_rate2: 2,
      tax_name3: 'Company3',
      tax_rate3: 1,
    });
  });

  test('clears both invoice-level and multi-slot line-item taxes when switching to a tax-exempt client', async () => {
    mocks.company.enabled_tax_rates = 2;
    mocks.company.enabled_item_tax_rates = 0;
    mocks.company.settings.tax_name1 = 'GST';
    mocks.company.settings.tax_rate1 = 10;
    mocks.company.settings.tax_name2 = 'PST';
    mocks.company.settings.tax_rate2 = 5;

    const { getWizard } = await mountWizard();

    act(() => {
      getWizard().attachClient(makeClient({ id: 'taxable-client' }));
      getWizard().setLineItems([
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Item 1',
          cost: 100,
          quantity: 1,
          tax_name1: 'ManualLine1',
          tax_rate1: 8,
          tax_name2: 'ManualLine2',
          tax_rate2: 3,
          tax_name3: 'ManualLine3',
          tax_rate3: 2,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ]);
    });

    act(() => {
      getWizard().attachClient(
        makeClient({ id: 'exempt-client', is_tax_exempt: true })
      );
    });

    const wizard = getWizard();
    expect(wizard.invoice).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
    expect(wizard.invoice?.line_items[0]).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
    expect(wizard.totals.taxRows).toEqual([]);
    expect(wizard.totals.total).toBe(100);
  });

  test('resets invoice-level taxes and clears manual line-item taxes when switching clients with invoice taxes enabled', async () => {
    mocks.company.enabled_tax_rates = 1;
    mocks.company.enabled_item_tax_rates = 0;

    const { getWizard } = await mountWizard();

    act(() => {
      getWizard().attachClient(makeClient({ id: 'client-1' }));
      getWizard().setLineItems([
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Item 1',
          cost: 100,
          quantity: 1,
          tax_name1: 'ManualLine',
          tax_rate1: 20,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ]);
    });

    act(() => {
      getWizard().attachClient(
        makeClient({
          id: 'client-2',
          settings: { tax_name1: 'VAT', tax_rate1: 19 },
        })
      );
    });

    expect(getWizard().invoice?.tax_name1).toBe('VAT');
    expect(getWizard().invoice?.tax_rate1).toBe(19);
    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
  });

  test('detachClient clears both invoice-level and line-item taxes', async () => {
    const { getWizard } = await mountWizard();

    act(() => {
      getWizard().attachClient(makeClient({ id: 'client-1' }));
      getWizard().setLineItems([
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Item 1',
          cost: 100,
          quantity: 1,
          tax_name1: 'LineTax',
          tax_rate1: 8,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ]);
    });

    act(() => {
      getWizard().detachClient();
    });

    expect(getWizard().invoice).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
  });

  test('re-attaching the same client preserves manual invoice-level and line-item taxes', async () => {
    const { getWizard } = await mountWizard();

    act(() => {
      getWizard().attachClient(makeClient({ id: 'client-1' }));
      getWizard().patch({ tax_name1: 'EditedInv', tax_rate1: 11 });
      getWizard().setLineItems([
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Item 1',
          cost: 100,
          quantity: 1,
          tax_name1: 'EditedLine',
          tax_rate1: 4,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ]);
    });

    act(() => {
      getWizard().attachClient(
        makeClient({
          id: 'client-1',
          contacts: [
            { id: 'contact-2', email: 'new@acme.test', send_email: true },
          ] as unknown as Client['contacts'],
        })
      );
    });

    expect(getWizard().invoice?.tax_name1).toBe('EditedInv');
    expect(getWizard().invoice?.tax_rate1).toBe(11);
    expect(getWizard().invoice?.line_items[0].tax_name1).toBe('EditedLine');
    expect(getWizard().invoice?.line_items[0].tax_rate1).toBe(4);
  });

  test('non-clone handoff preserves handed-off line-item taxes while applying invoice defaults', async () => {
    mocks.search = 'action=invoice_expense';
    const handedOff = blankInvoice({
      client_id: 'client-1',
      line_items: [
        {
          _id: 'row-1',
          product_key: '',
          notes: 'Expense item',
          cost: 50,
          quantity: 1,
          tax_name1: 'ExpenseTax',
          tax_rate1: 13,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ],
    });
    mocks.request.mockResolvedValue({
      data: {
        data: makeClient({ id: 'client-1' }),
      },
    });

    const { getWizard } = await mountWizard(handedOff);

    expect(getWizard().invoice?.tax_name1).toBe('GST');
    expect(getWizard().invoice?.tax_rate1).toBe(10);
    expect(getWizard().invoice?.line_items[0].tax_name1).toBe('ExpenseTax');
    expect(getWizard().invoice?.line_items[0].tax_rate1).toBe(13);
  });

  test('preserves explicit product taxes on first client selection from Products and resets when switching clients', async () => {
    mocks.company = {
      ...mocks.company,
      fill_products: true,
      enabled_tax_rates: 0,
      enabled_item_tax_rates: 1,
      settings: {
        ...mocks.company.settings,
        inclusive_taxes: false,
        tax_name1: 'GST',
        tax_rate1: 10,
      },
    } as unknown as Company;
    mocks.search = 'action=invoice_product';

    const handedOff = blankInvoice({
      client_id: '',
      uses_inclusive_taxes: false,
      line_items: [
        {
          _id: 'row-1',
          product_key: 'prod-5',
          notes: 'Taxed product',
          cost: 100,
          quantity: 1,
          discount: 0,
          tax_name1: 'ProductTax',
          tax_rate1: 5,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ],
    });

    const { getWizard } = await mountWizard(handedOff);

    act(() => {
      getWizard().attachClient(makeClient({ id: 'client-1' }));
    });

    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: 'ProductTax',
      tax_rate1: 5,
    });
    expect(getWizard().totals.subtotal).toBe(100);
    expect(getWizard().totals.total).toBe(105);

    act(() => {
      getWizard().attachClient(makeClient({ id: 'client-2' }));
    });

    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: 'GST',
      tax_rate1: 10,
    });
    expect(getWizard().totals.total).toBe(110);
  });

  test('fills missing line-item tax slots on first client selection and clears product taxes for a tax-exempt first client', async () => {
    mocks.company = {
      ...mocks.company,
      fill_products: true,
      enabled_tax_rates: 0,
      enabled_item_tax_rates: 2,
      settings: {
        ...mocks.company.settings,
        inclusive_taxes: false,
        tax_name1: 'GST',
        tax_rate1: 10,
        tax_name2: 'PST',
        tax_rate2: 2,
      },
    } as unknown as Company;
    mocks.search = 'action=invoice_product';

    const handedOff = blankInvoice({
      client_id: '',
      uses_inclusive_taxes: false,
      line_items: [
        {
          _id: 'row-1',
          product_key: 'prod-partial',
          notes: 'Partial tax product',
          cost: 100,
          quantity: 1,
          discount: 0,
          tax_name1: 'ProductTax',
          tax_rate1: 5,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
        {
          _id: 'row-2',
          product_key: 'prod-none',
          notes: 'Untaxed product',
          cost: 50,
          quantity: 1,
          discount: 0,
          tax_name1: '',
          tax_rate1: 0,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ],
    });

    const { getWizard } = await mountWizard(handedOff);

    act(() => {
      getWizard().attachClient(makeClient({ id: 'client-1' }));
    });

    expect(getWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: 'ProductTax',
      tax_rate1: 5,
      tax_name2: 'PST',
      tax_rate2: 2,
    });
    expect(getWizard().invoice?.line_items[1]).toMatchObject({
      tax_name1: 'GST',
      tax_rate1: 10,
      tax_name2: 'PST',
      tax_rate2: 2,
    });

    const exemptHandoff = blankInvoice({
      client_id: '',
      uses_inclusive_taxes: false,
      line_items: [
        {
          _id: 'row-1',
          product_key: 'prod-5',
          notes: 'Taxed product',
          cost: 100,
          quantity: 1,
          discount: 0,
          tax_name1: 'ProductTax',
          tax_rate1: 5,
          tax_name2: '',
          tax_rate2: 0,
          tax_name3: '',
          tax_rate3: 0,
          tax_id: '1',
        } as unknown as Invoice['line_items'][number],
      ],
    });

    const { getWizard: getExemptWizard } = await mountWizard(exemptHandoff);

    act(() => {
      getExemptWizard().attachClient(
        makeClient({ id: 'exempt-client', is_tax_exempt: true })
      );
    });

    expect(getExemptWizard().invoice?.line_items[0]).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
    expect(getExemptWizard().totals.total).toBe(100);
  });
});

describe('wizard productFields / productToItem default line taxes (Issue #1)', () => {
  test('applies company default line tax when enabled_item_tax_rates is 1 and invoice taxes are disabled', () => {
    const company = {
      ...mocks.company,
      enabled_tax_rates: 0,
      enabled_item_tax_rates: 1,
    } as Company;

    const item = productToItem(makeProduct(), company, makeClient());

    expect(item.tax_name1).toBe('GST');
    expect(item.tax_rate1).toBe(10);
  });

  test('fills both slots 1 and 2 when enabled_item_tax_rates is 2 and invoice taxes are disabled', () => {
    const company = {
      ...mocks.company,
      enabled_tax_rates: 0,
      enabled_item_tax_rates: 2,
      settings: {
        ...mocks.company.settings,
        tax_name1: 'StateTax',
        tax_rate1: 6,
        tax_name2: 'CityTax',
        tax_rate2: 2,
      },
    } as Company;

    const fields = productFields(makeProduct(), company, makeClient());

    expect(fields.tax_name1).toBe('StateTax');
    expect(fields.tax_rate1).toBe(6);
    expect(fields.tax_name2).toBe('CityTax');
    expect(fields.tax_rate2).toBe(2);
  });

  test('preserves product taxes and skips default line taxes when enabled_tax_rates > 0 or client is tax-exempt', () => {
    const companyLine = {
      ...mocks.company,
      enabled_tax_rates: 0,
      enabled_item_tax_rates: 1,
    } as Company;

    const customProduct = productFields(
      makeProduct({ tax_name1: 'VAT', tax_rate1: 20 }),
      companyLine,
      makeClient()
    );
    expect(customProduct.tax_name1).toBe('VAT');
    expect(customProduct.tax_rate1).toBe(20);

    const companyWithInvoiceTax = {
      ...mocks.company,
      enabled_tax_rates: 1,
      enabled_item_tax_rates: 1,
    } as Company;
    const withInvoiceTax = productFields(
      makeProduct(),
      companyWithInvoiceTax,
      makeClient()
    );
    expect(withInvoiceTax.tax_name1).toBe('');
    expect(withInvoiceTax.tax_rate1).toBe(0);

    const exemptClient = productFields(
      makeProduct(),
      companyLine,
      makeClient({ is_tax_exempt: true })
    );
    expect(exemptClient.tax_name1).toBe('');
    expect(exemptClient.tax_rate1).toBe(0);
  });

  test('strips taxed product taxes for tax-exempt clients, invoice-tax-only companies, and slots above enabled_item_tax_rates', () => {
    const taxedProduct = makeProduct({
      tax_name1: 'VAT',
      tax_rate1: 20,
      tax_name2: 'City',
      tax_rate2: 5,
      tax_name3: 'State',
      tax_rate3: 3,
    });

    const companyOneItemSlot = {
      ...mocks.company,
      enabled_tax_rates: 0,
      enabled_item_tax_rates: 1,
    } as Company;

    const exempt = productFields(
      taxedProduct,
      companyOneItemSlot,
      makeClient({ is_tax_exempt: true })
    );
    expect(exempt).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });

    const invoiceTaxOnly = productFields(
      taxedProduct,
      {
        ...mocks.company,
        enabled_tax_rates: 1,
        enabled_item_tax_rates: 0,
      } as Company,
      makeClient()
    );
    expect(invoiceTaxOnly).toMatchObject({
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });

    const cappedSlots = productFields(
      taxedProduct,
      companyOneItemSlot,
      makeClient()
    );
    expect(cappedSlots).toMatchObject({
      tax_name1: 'VAT',
      tax_rate1: 20,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
  });

  test('loadWorkRows applies default line taxes to unbilled tasks and clears expense taxes for tax-exempt clients', async () => {
    mocks.request.mockImplementation((_method: string, url: string) => {
      if (url.includes('/api/v1/tasks')) {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'task-1',
                number: '0001',
                description: 'Design work',
                rate: 100,
                time_log: '[[0,3600]]',
                invoice_id: '',
              },
            ],
          },
        });
      }

      if (url.includes('/api/v1/expenses')) {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'expense-1',
                number: '0001',
                public_notes: 'Flight',
                date: '2026-12-17',
                amount: 200,
                foreign_amount: 0,
                invoice_id: '',
                should_be_invoiced: true,
                calculate_tax_by_amount: false,
                uses_inclusive_taxes: false,
                tax_name1: 'VAT',
                tax_rate1: 19,
                tax_amount1: 38,
                tax_name2: '',
                tax_rate2: 0,
                tax_amount2: 0,
                tax_name3: '',
                tax_rate3: 0,
                tax_amount3: 0,
              },
            ],
          },
        });
      }

      return Promise.resolve({ data: { data: [] } });
    });

    const companyLine = {
      ...mocks.company,
      enabled_tax_rates: 0,
      enabled_item_tax_rates: 1,
    } as Company;

    const taxableRows = await loadWorkRows(
      'work',
      '',
      'client-1',
      companyLine,
      makeClient()
    );
    expect(taxableRows[0].build()).toMatchObject({
      task_id: 'task-1',
      tax_name1: 'GST',
      tax_rate1: 10,
    });
    expect(taxableRows[1].build()).toMatchObject({
      expense_id: 'expense-1',
      tax_name1: 'VAT',
      tax_rate1: 19,
    });

    const exemptRows = await loadWorkRows(
      'work',
      '',
      'client-1',
      companyLine,
      makeClient({ is_tax_exempt: true })
    );
    expect(exemptRows[0].build()).toMatchObject({
      task_id: 'task-1',
      tax_name1: '',
      tax_rate1: 0,
    });
    expect(exemptRows[1].build()).toMatchObject({
      expense_id: 'expense-1',
      tax_name1: '',
      tax_rate1: 0,
      tax_name2: '',
      tax_rate2: 0,
      tax_name3: '',
      tax_rate3: 0,
    });
  });
});
