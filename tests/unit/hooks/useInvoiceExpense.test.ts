/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvoiceSum } from '$app/common/helpers/invoices/invoice-sum';
import type { Client } from '$app/common/interfaces/client';
import type { Expense } from '$app/common/interfaces/expense';
import type { Invoice } from '$app/common/interfaces/invoice';
import { useInvoiceExpense } from '$app/pages/expenses/common/useInvoiceExpense';
import currencies from '../../helpers/data/currencies';
import baseInvoice from '../../helpers/data/invoice';

const USD = currencies[0];

const mocks = vi.hoisted(() => ({
  blank: undefined as unknown as Invoice,
  companyCurrencyId: '1',
  setInvoice: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('jotai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('jotai')>()),
  useSetAtom: () => mocks.setInvoice,
}));
vi.mock('$app/common/hooks/useInvoiceEditor', () => ({
  useInvoiceEditorPaths: () => ({ create: '/invoices/create' }),
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('$app/pages/invoices/common/atoms', () => ({ invoiceAtom: {} }));
vi.mock('$app/common/queries/invoices', () => ({
  useBlankInvoiceQuery: () => ({ data: mocks.blank }),
}));
vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => ({
    settings: { currency_id: mocks.companyCurrencyId },
  }),
}));
vi.mock('$app/common/hooks/useResolveCurrency', () => ({
  useResolveCurrency: () => (currencyId?: string) =>
    currencyId ? { ...USD, id: currencyId, precision: 2 } : undefined,
}));

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    id: 'client-1',
    settings: { currency_id: '1' },
    ...overrides,
  } as Client;
}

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
    foreign_amount: 90.4,
    exchange_rate: 0.8,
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

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    ...structuredClone(baseInvoice),
    client_id: 'client-1',
    client: undefined,
    uses_inclusive_taxes: false,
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
    line_items: [],
    ...overrides,
  };
}

function applyLatestUpdate(initial: Invoice): Invoice {
  const updater = mocks.setInvoice.mock.lastCall![0] as (
    current: Invoice | undefined
  ) => Invoice;

  return updater(initial);
}

describe('useInvoiceExpense currency handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.blank = makeInvoice();
    mocks.companyCurrencyId = '1';
  });

  it('uses the selected client passed from classic new invoice instead of foreign_amount', () => {
    const expense = makeExpense();
    const { create } = useInvoiceExpense({
      onlyAddToInvoice: true,
      client: makeClient({ id: 'client-1', settings: { currency_id: '1' } }),
    });

    create([expense]);

    const updated = applyLatestUpdate(makeInvoice({ client: undefined }));

    expect(updated.line_items[0].cost).toBe(100);
    expect(new InvoiceSum(updated, USD).build().getTotal()).toBe(113);
  });

  it('matches existing invoice behavior when current.client is populated', () => {
    const expense = makeExpense();
    const { create } = useInvoiceExpense({ onlyAddToInvoice: true });

    create([expense]);

    const updated = applyLatestUpdate(
      makeInvoice({
        client: makeClient({ id: 'client-1', settings: { currency_id: '1' } }),
      })
    );

    expect(updated.line_items[0].cost).toBe(100);
    expect(new InvoiceSum(updated, USD).build().getTotal()).toBe(113);
  });

  it('falls back to company currency when client has no explicit currency_id', () => {
    const expense = makeExpense();
    const { create } = useInvoiceExpense({
      onlyAddToInvoice: true,
      client: makeClient({ id: 'client-1', settings: { currency_id: '' } }),
    });

    create([expense]);

    const updated = applyLatestUpdate(makeInvoice({ client: undefined }));

    expect(updated.line_items[0].cost).toBe(100);
    expect(new InvoiceSum(updated, USD).build().getTotal()).toBe(113);
  });

  it('uses group_settings currency when client settings currency_id is empty', () => {
    const expense = makeExpense();
    const { create } = useInvoiceExpense({
      onlyAddToInvoice: true,
      client: makeClient({
        id: 'client-1',
        settings: { currency_id: '' },
        group_settings: { settings: { currency_id: '3' } } as any,
      }),
    });

    create([expense]);

    const updated = applyLatestUpdate(makeInvoice({ client: undefined }));

    expect(updated.line_items[0].cost).toBe(80);
    expect(new InvoiceSum(updated, USD).build().getTotal()).toBe(90.4);
  });

  it('ignores a stale client param whose id does not match current.client_id', () => {
    const expense = makeExpense({ client_id: 'client-2' });
    const { create } = useInvoiceExpense({
      onlyAddToInvoice: true,
      client: makeClient({ id: 'client-1', settings: { currency_id: '3' } }),
    });

    create([expense]);

    const updated = applyLatestUpdate(
      makeInvoice({
        client_id: 'client-2',
        client: makeClient({ id: 'client-2', settings: { currency_id: '1' } }),
      })
    );

    expect(updated.line_items[0].cost).toBe(100);
    expect(new InvoiceSum(updated, USD).build().getTotal()).toBe(113);
  });

  it('selects foreign_amount when invoice client currency differs from expense currency', () => {
    const expense = makeExpense();
    const { create } = useInvoiceExpense({
      onlyAddToInvoice: true,
      client: makeClient({ id: 'client-1', settings: { currency_id: '3' } }),
    });

    create([expense]);

    const updated = applyLatestUpdate(makeInvoice({ client: undefined }));

    expect(updated.line_items[0].cost).toBe(80);
    expect(new InvoiceSum(updated, USD).build().getTotal()).toBe(90.4);
  });

  it('uses expense.client currency for Invoice Expense and preserves foreign_amount when clientless', () => {
    const { create } = useInvoiceExpense();

    create([
      makeExpense({
        client: makeClient({ id: 'client-1', settings: { currency_id: '1' } }),
      }),
    ]);

    const withClient = mocks.setInvoice.mock.lastCall![0] as Invoice;

    expect(withClient.line_items[0].cost).toBe(113);

    create([makeExpense({ client_id: '', client: undefined })]);

    const withoutClient = mocks.setInvoice.mock.lastCall![0] as Invoice;

    expect(withoutClient.line_items[0].cost).toBe(90.4);
  });
});
