import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Combobox } from '$app/components/forms/Combobox';
import { ProductSelector } from '$app/components/products/ProductSelector';

const request = vi.hoisted(() => vi.fn());
vi.mock('$app/common/helpers/request', () => ({ request }));
vi.mock('$app/common/helpers', () => ({
  endpoint: (path: string) => new URL(path, 'https://example.test').href,
  useTrans: () => (key: string) => key,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));
vi.mock('$app/common/colors', () => ({ useColorScheme: () => ({}) }));
vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => ({}),
}));
vi.mock('$app/common/hooks/useReactSettings', () => ({
  useReactSettings: () => ({}),
}));
vi.mock('$app/common/hooks/permissions/useHasPermission', () => ({
  useHasPermission: () => () => false,
}));
vi.mock('$app/pages/invoices/common/components/ProductCreate', () => ({
  ProductCreate: () => null,
}));
vi.mock('$app/components/ErrorMessage', () => ({ ErrorMessage: () => null }));

const adapters = Array.from({ length: 4 }, (_, i) => `Adapter-${i}`);
const catalog = [
  ...adapters.map((product_key) => ({ product_key, notes: 'KIT/2048' })),
  { product_key: 'BOX CASE:2048', notes: '' },
  { product_key: 'KIT-STARTER', notes: '' },
  ...Array.from({ length: 244 }, (_, i) => ({
    product_key: `Z-${i}`,
    notes: '',
  })),
].map((product, i) => ({ ...product, id: `product-${i}` }));

describe('product search in Add Item and invoice lines', () => {
  let client: QueryClient;
  let renderer: ReactTestRenderer;
  const pending = new Map<string, () => void>();
  const onChange = vi.fn();
  const onInputValueChange = vi.fn();

  const input = () => renderer.root.findByType('input');
  const options = () => renderer.root.findAllByType('li');
  const keys = () =>
    options().map((row) => row.findAllByType('p')[0].children[0]);
  const type = (value: string) => {
    act(() => input().props.onChange({ target: { value } }));
  };
  const press = (key: string) => {
    act(() => input().props.onKeyDown({ key, preventDefault: vi.fn() }));
  };

  async function advance(ms: number) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }

  async function search(value: string) {
    type(value);
    await advance(600);
  }

  async function respond(filter: string) {
    const resolve = pending.get(filter);
    expect(resolve, `Missing request for filter="${filter}"`).toBeDefined();
    pending.delete(filter);
    await act(async () => {
      resolve!();
      // Flush React Query's scheduled notification without advancing the debounce.
      await vi.advanceTimersByTimeAsync(1);
    });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { querySelector: () => null });
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    request.mockImplementation((_method: string, url: string) => {
      const filter = new URL(url).searchParams.get('filter') ?? '';
      const data = catalog
        .filter(
          ({ product_key, notes }) =>
            product_key.includes(filter) || notes.includes(filter)
        )
        // A price change makes a stale selection observable even for the same key.
        .map((product) => ({ ...product, price: filter ? 12 : 10 }));
      return new Promise((resolve) => {
        pending.set(filter, () => resolve({ data: { data } }));
      });
    });
  });

  function selector(defaultValue?: string, exclude?: string[]) {
    return createElement(
      QueryClientProvider,
      { client },
      createElement(ProductSelector, {
        defaultValue,
        exclude,
        nullable: defaultValue !== undefined,
        clearInputAfterSelection: defaultValue === undefined,
        onChange,
        onInputValueChange,
      })
    );
  }

  function mount(defaultValue?: string) {
    act(() => {
      renderer = create(selector(defaultValue));
    });
    act(() => input().props.onFocus());
  }

  afterEach(() => {
    act(() => renderer.unmount());
    client.clear();
    pending.clear();
    request.mockReset();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('cannot commit the previous price while a one-row lookup is in flight', async () => {
    mount();
    await respond('');
    expect(keys()).toHaveLength(250);

    // One local hit allows the old <= 3 fallback to run. Hold the response.
    await search('BOX');
    expect(pending.has('BOX')).toBe(true);
    expect(client.isFetching()).toBe(1);
    expect.soft(keys()).toHaveLength(0);
    press('ArrowDown');
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();

    act(() => input().props.onFocus());
    await respond('BOX');
    expect(keys()).toEqual(['BOX CASE:2048']);
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].resource).toMatchObject({
      product_key: 'BOX CASE:2048',
      price: 12,
    });
  });

  it('hides previous rows immediately, before the debounced request starts', async () => {
    mount();
    await respond('');
    expect(keys()).toHaveLength(250);
    type('BOX');
    expect(pending.size).toBe(0);
    expect(keys()).toEqual([]);
  });

  it('preserves the original key when the server matches different spacing', async () => {
    const product = { ...catalog[0], product_key: 'WS-PART  123', price: 12 };
    mount();
    await respond('');
    request.mockResolvedValueOnce({ data: { data: [product] } });
    await search('WS-PART 123');
    await advance(1);
    expect(keys()).toEqual([product.product_key]);
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ label: product.product_key, resource: product })
    );
  });

  it.each([
    ['KIT', 'KIT-STARTER'],
    ['2048', 'BOX CASE:2048'],
  ])('searches beyond four previous notes matches for %s', async (term, match) => {
    mount();
    // Type before the unfiltered page arrives so even the old selector queries Adapter.
    await search('Adapter');
    await respond('Adapter');
    await respond('');
    expect(keys()).toEqual(adapters);

    await search(term);
    await respond(term);
    expect(keys()).toEqual([...adapters, match]);

    await search(`${term} `);
    expect(keys()).toEqual([...adapters, match]);
    await search(term);
    expect(keys()).toEqual([...adapters, match]);
    expect(pending.size).toBe(0);

    await search('');
    // Leaving the first unfiltered query aborted it. Wait for the replacement.
    await respond('');
    expect(keys()).toHaveLength(250);
  });

  it('keeps the current results when an older search finishes last', async () => {
    mount();
    await respond('');
    await search('BOX');
    await search('KIT-STARTER');
    await respond('KIT-STARTER');
    expect(keys()).toEqual(['KIT-STARTER']);
    await respond('BOX');
    expect(keys()).toEqual(['KIT-STARTER']);
  });

  // The transport deliberately ignores abort. Every possible completion order
  // must leave only the last search selectable, even with navigation pending.
  it.each([
    ['Adapter', 'KIT', 'BOX'],
    ['Adapter', 'BOX', 'KIT'],
    ['KIT', 'Adapter', 'BOX'],
    ['KIT', 'BOX', 'Adapter'],
    ['BOX', 'Adapter', 'KIT'],
    ['BOX', 'KIT', 'Adapter'],
  ])('selects only BOX when responses arrive in order %s, %s, %s', async (...order) => {
    mount('');
    await respond('');
    for (const term of ['Adapter', 'KIT', 'BOX']) await search(term);
    press('ArrowDown');
    let ready = false;
    for (const term of order) {
      await respond(term);
      ready ||= term === 'BOX';
      expect(input().props['aria-busy']).toBe(!ready);
      expect(keys()).toEqual(ready ? ['BOX CASE:2048'] : []);
      if (!ready) press('Enter');
      expect(onChange).not.toHaveBeenCalled();
    }
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        resource: expect.objectContaining({ id: catalog[4].id, price: 12 }),
      })
    );
  });

  it('ignores the first response after backspacing to the same in-flight term', async () => {
    mount();
    await respond('');
    await search('BOX');
    const abandoned = pending.get('BOX')!;
    pending.delete('BOX');
    await search('BOX C');
    const latest = { ...catalog[4], price: 71, notes: 'Current price' };
    request.mockResolvedValueOnce({ data: { data: [latest] } });
    await search('BOX');
    await advance(1);
    press('ArrowDown');
    await respond('BOX C');
    await act(async () => {
      abandoned();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(filters()).toEqual(['', 'BOX', 'BOX C', 'BOX']);
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ resource: latest })
    );
  });

  it('debounces a burst and sends special characters as one literal filter', async () => {
    mount();
    await respond('');
    const term = 'Ø  A+B & 50%/#?';
    const product = { ...catalog[0], product_key: term, price: 16 };
    for (const partial of ['Ø', 'Ø  A', 'Ø  A+B']) {
      type(partial);
      await advance(200);
    }
    type(`  ${term}  `);
    await advance(599);
    expect(filters()).toEqual(['']);
    request.mockResolvedValueOnce({ data: { data: [product] } });
    await advance(1);
    expect(filters()).toEqual(['', term]);
    const url = new URL(request.mock.calls[1][1]);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      filter: term,
      per_page: '800',
      sort: 'product_key|asc',
      status: 'active',
    });
    expect(url.hash).toBe('');
    await advance(1);
    expect(keys()).toEqual([term]);
    act(() => options()[0].props.onClick());
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ resource: product })
    );
  });

  it('finds a product beyond a full first page even with many local notes matches', async () => {
    const firstPage = Array.from({ length: 800 }, (_, i) => ({
      id: String(i),
      product_key: `A-${i}`,
      notes: i < 5 ? 'Fits ZX' : '',
    }));
    const target = {
      id: '800',
      product_key: 'ZX',
      notes: 'Outside first page',
      price: 72,
      cost: 41,
    };
    request.mockResolvedValueOnce({ data: { data: firstPage } });
    mount();
    await advance(1);
    expect(keys()).toHaveLength(800);
    request.mockResolvedValueOnce({
      data: { data: [...firstPage.slice(0, 5), target] },
    });
    await search('ZX');
    await advance(1);
    expect(keys()).toEqual(['A-0', 'A-1', 'A-2', 'A-3', 'A-4', 'ZX']);
    act(() => options()[5].props.onClick());
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ value: target.id, resource: target })
    );
  });

  it('distinguishes identical product keys by ID during keyboard selection', async () => {
    const first = { id: 'a', product_key: 'PART', price: 10, notes: 'Each' };
    const second = { id: 'b', product_key: 'PART', price: 90, notes: 'Box' };
    request.mockResolvedValueOnce({ data: { data: [first, second] } });
    mount();
    await advance(1);
    expect(keys()).toEqual(['PART', 'PART']);
    press('ArrowDown');
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ value: second.id, resource: second })
    );
  });

  it('waits for opening, moves back up the list and ignores repeated confirmation after closing', async () => {
    act(() => {
      renderer = create(selector());
    });
    await advance(1000);
    expect(request).not.toHaveBeenCalled();
    press('ArrowDown');
    await respond('');
    press('ArrowDown');
    press('ArrowDown');
    press('ArrowUp');
    press('Enter');
    press('Enter');
    press('Tab');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ value: catalog[1].id, label: adapters[1] })
    );
    expect(input().props.value).toBe('');
    expect(options()).toHaveLength(0);
  });

  it('keeps exclusions local and blocks a highlight excluded by another row', async () => {
    mount();
    await respond('');
    await search('Adapter');
    await respond('Adapter');
    press('ArrowDown');
    act(() => renderer.update(selector(undefined, [catalog[0].id])));
    expect(keys()).toEqual(adapters.slice(1));
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ value: catalog[1].id })
    );
    act(() => renderer.update(selector()));
    act(() => input().props.onFocus());
    await search('Adapter');
    expect(keys()).toEqual(adapters);
    expect(filters()).toEqual(['', 'Adapter']);
  });

  it.each([
    599, 601,
  ])('unmounting at %i ms leaves no live lookup or delayed selection', async (ms) => {
    mount('');
    await respond('');
    type('BOX');
    press('ArrowDown');
    await advance(ms);
    act(() => renderer.unmount());
    await advance(1000);
    expect(client.isFetching()).toBe(0);
    if (ms < 600) {
      expect(filters()).toEqual(['']);
    } else {
      expect(request.mock.calls[1][3].signal.aborted).toBe(true);
      await respond('BOX');
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(onInputValueChange).not.toHaveBeenCalled();
  });

  it('starts a lookup even when the invoice keeps rendering', async () => {
    mount();
    await respond('');
    type('BOX');
    for (let i = 0; i < 4; i++) {
      await advance(200);
      act(() => renderer.update(selector()));
    }
    await respond('BOX');
    expect(keys()).toEqual(['BOX CASE:2048']);
  });

  it.each([
    0, 610,
  ])('preserves a populated line on Enter at %i ms', async (ms) => {
    mount(adapters[0]);
    await respond(adapters[0]);
    await advance(ms);
    expect(pending.has(adapters[0])).toBe(false);
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores an early ArrowDown followed by Enter during the request', async () => {
    mount();
    await respond('');
    type('BOX');
    press('ArrowDown');
    await advance(610);
    expect(pending.has('BOX')).toBe(true);
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('accepts free text when the previous product also matches the new text', async () => {
    mount(adapters[0]);
    await respond(adapters[0]);
    await search('Adapter');
    if (pending.has('Adapter')) await respond('Adapter');
    expect(keys()).toEqual(adapters);
    press('Enter');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Adapter', resource: null })
    );
  });

  it('preserves raw free text while an invoice line search is pending', async () => {
    mount('');
    await respond('');
    await search('Custom labour ');
    expect(client.isFetching()).toBe(1);
    press('Enter');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Custom labour ', resource: null })
    );
  });

  it('allows replacing an existing product after the new results arrive', async () => {
    mount(adapters[0]);
    await respond(adapters[0]);
    await search('BOX');
    await respond('BOX');
    expect(keys()).toEqual(['BOX CASE:2048']);
    press('ArrowDown');
    press('Enter');
    expect(onChange.mock.calls[0][0].resource.product_key).toBe(
      'BOX CASE:2048'
    );
  });

  it('disallows selecting a stale product during a same-filter refresh', async () => {
    mount();
    await respond('');
    await search('BOX');
    await respond('BOX');
    expect(keys()).toEqual(['BOX CASE:2048']);

    act(() => {
      void client.invalidateQueries({ queryKey: ['/api/v1/products'] });
    });
    await advance(1);
    expect(pending.has('BOX')).toBe(true);
    expect(client.isFetching()).toBe(1);
    expect(options()).toHaveLength(0);
    press('ArrowDown');
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();

    await respond('BOX');
    expect(onChange).not.toHaveBeenCalled();
    press('Enter');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].resource.product_key).toBe(
      'BOX CASE:2048'
    );
  });

  it('keeps the cached price unselectable when a refresh fails and recovers on the next search', async () => {
    mount('');
    await respond('');
    await search('BOX');
    await respond('BOX');
    expect(keys()).toEqual(['BOX CASE:2048']);
    press('ArrowDown');
    request.mockRejectedValueOnce(new Error('Failed price refresh'));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['/api/v1/products'] });
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(renderer.root.findAllByProps({ role: 'alert' })).toHaveLength(1);
    expect(keys()).toEqual([]);
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
    const current = { ...catalog[4], price: 65 };
    request.mockResolvedValueOnce({ data: { data: [current] } });
    await search('BOX C');
    await advance(1);
    expect(renderer.root.findAllByProps({ role: 'alert' })).toHaveLength(0);
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ resource: current })
    );
  });

  it('cancels a scheduled retry when the user switches to a different product', async () => {
    client.setDefaultOptions({ queries: { retry: 1, retryDelay: 1500 } });
    mount();
    await respond('');
    request.mockRejectedValueOnce(new Error('503'));
    await search('Adapter');
    await advance(1);
    expect(input().props['aria-busy']).toBe(true);
    await search('BOX');
    await respond('BOX');
    await advance(1600);
    expect(filters()).toEqual(['', 'Adapter', 'BOX']);
    expect(keys()).toEqual(['BOX CASE:2048']);
    expect(renderer.root.findAllByProps({ role: 'alert' })).toHaveLength(0);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not commit a different product when a refresh reorders the list', async () => {
    mount();
    await respond('');
    expect(keys()[0]).toBe(adapters[0]);
    press('ArrowDown');

    // The API returns the same products in a different order on refresh.
    request.mockResolvedValueOnce({
      data: { data: [catalog[1], { ...catalog[0], price: 42 }] },
    });
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['/api/v1/products'] });
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(keys()).toEqual([adapters[1], adapters[0]]);
    press('Enter');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].resource).toMatchObject({
      product_key: adapters[0],
      price: 42,
    });
  });

  it.each([
    '',
    adapters[0],
  ])('waits for explicit confirmation when replacing "%s" during debounce', async (previous) => {
    mount(previous);
    await respond(previous);
    type('BOX');
    press('ArrowDown');
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
    expect(input().props['aria-busy']).toBe(true);
    await advance(601);
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
    await respond('BOX');
    expect(onChange).not.toHaveBeenCalled();
    press('Enter');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].resource).toMatchObject({
      product_key: 'BOX CASE:2048',
      price: 12,
    });
  });

  it.each([
    'Escape',
    'Tab',
  ])('cancels an unconfirmed lookup on %s without a delayed query', async (key) => {
    mount(adapters[0]);
    await respond(adapters[0]);
    type('BOX');
    press('ArrowDown');
    press(key);
    await advance(650);
    expect(pending.size).toBe(0);
    expect(onChange).not.toHaveBeenCalled();
    expect(input().props.value ?? input().props.defaultValue).toBe(adapters[0]);
    act(() => {
      void client.invalidateQueries({ queryKey: ['/api/v1/products'] });
    });
    await advance(1);
    expect(client.isFetching()).toBe(0);
    type('  custom ');
    press('Tab');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ label: '  custom ', resource: null })
    );
  });

  it('discards pending navigation when typing another key', async () => {
    mount('');
    await respond('');
    type('BOX');
    press('ArrowDown');
    type('Custom labour');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ label: 'Custom labour', resource: null })
    );
  });

  it('prevents Enter from choosing another row when the highlight was removed', async () => {
    mount('');
    await respond('');
    press('ArrowDown');
    request.mockResolvedValueOnce({ data: { data: [catalog[1]] } });
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['/api/v1/products'] });
      await vi.advanceTimersByTimeAsync(1);
    });
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
    press('ArrowDown');
    press('Enter');
    expect(onChange.mock.calls[0][0].resource.product_key).toBe(adapters[1]);
  });

  it('distinguishes an error from no matches and recovers as the user types', async () => {
    mount();
    await respond('');
    request.mockRejectedValueOnce(new Error('offline'));
    await search('BOX');
    await advance(1);
    expect(keys()).toEqual([]);
    const alert = renderer.root.findByProps({ role: 'alert' });
    expect(alert.findAllByType('button')).toHaveLength(0);
    await search('BOX C');
    await respond('BOX C');
    expect(keys()).toEqual(['BOX CASE:2048']);
    await search('no match');
    await respond('no match');
    expect(renderer.root.findByProps({ role: 'status' }).children).toEqual([
      'no_records_found',
    ]);
  });

  it('keeps the local selector fallback and keyboard selection for signatories', async () => {
    const lookup = vi.fn();
    const entries = adapters.map((label, i) => ({
      label,
      id: i,
      value: 'user|' + i,
      searchable: label,
      resource: null,
      eventType: 'internal' as const,
    }));
    act(() => {
      renderer = create(
        createElement(Combobox, {
          inputOptions: { value: null },
          entries,
          entryOptions: { id: 'id', label: 'label', value: 'value' },
          onEmptyValues: lookup,
          onChange,
          clearInputAfterSelection: true,
        })
      );
    });
    type('Adapter');
    await advance(601);
    expect(lookup).not.toHaveBeenCalled();
    expect(options()).toHaveLength(4);
    type('Adapter-1');
    await advance(601);
    expect(lookup).toHaveBeenCalledWith('Adapter-1');
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(entries[1]);
  });

  it('restores the committed invoice key on Escape without arrow navigation', async () => {
    mount(adapters[0]);
    await respond(adapters[0]);
    type('BOX');
    press('Escape');
    expect
      .soft(input().props.value ?? input().props.defaultValue)
      .toBe(adapters[0]);
    press('Tab');
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    'failure',
    'empty',
  ])('blocks a partial product selection after a settled %s', async (result) => {
    mount(adapters[0]);
    await respond(adapters[0]);
    if (result === 'failure') {
      request.mockRejectedValueOnce(new Error('Synthetic error'));
    } else {
      request.mockResolvedValueOnce({ data: { data: [] } });
    }
    await search('BOX');
    await advance(2);
    expect(options()).toHaveLength(0);
    expect(input().props['aria-busy']).toBe(false);
    press('ArrowDown');
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not return a superseded product price after closing during a refresh', async () => {
    mount();
    await respond('');
    await search('BOX');
    await respond('BOX');
    const invalidate = () =>
      act(() => {
        void client.invalidateQueries({ queryKey: ['/api/v1/products'] });
      });
    invalidate();
    await advance(1);
    const oldResponse = pending.get('BOX')!;
    pending.delete('BOX');
    press('Escape');
    // Reopening first restores the empty filter. Only the BOX response is a filtered product.
    request.mockImplementation((_method: string, url: string) => {
      const filter = new URL(url).searchParams.get('filter');
      return Promise.resolve({
        data: {
          data: filter === 'BOX' ? [{ ...catalog[4], price: 99 }] : catalog,
        },
      });
    });
    invalidate();
    await advance(1);
    // The first refresh finishes after a second price update.
    await act(async () => {
      oldResponse();
      await vi.advanceTimersByTimeAsync(2);
    });
    act(() => input().props.onFocus());
    await advance(2);
    expect(keys()).toHaveLength(250);
    await search('BOX');
    await advance(2);
    expect(keys()).toEqual(['BOX CASE:2048']);
    press('ArrowDown');
    press('Enter');
    expect(onChange.mock.calls[0]?.[0].resource?.price).toBe(99);
  });

  it('only aborts a shared lookup when its last selector closes', async () => {
    let second!: ReactTestRenderer;
    mount();
    act(() => {
      second = create(selector());
    });
    try {
      const other = second.root.findByType('input');
      act(() => other.props.onFocus());
      expect(request).toHaveBeenCalledTimes(1);
      const signal = request.mock.calls[0][3].signal;
      press('Escape');
      expect(signal.aborted).toBe(false);
      await respond('');
      expect(second.root.findAllByType('li')).toHaveLength(250);
      act(() => other.props.onChange({ target: { value: 'BOX' } }));
      await advance(601);
      const lastSignal = request.mock.calls.at(-1)![3].signal;
      expect(lastSignal.aborted).toBe(false);
      act(() => other.props.onKeyDown({ key: 'Escape' }));
      expect(lastSignal.aborted).toBe(true);
    } finally {
      act(() => second.unmount());
    }
  });

  it('shows a connection message while the retry is paused and resumes on reconnect', async () => {
    client.setDefaultOptions({
      queries: { networkMode: 'offlineFirst', retry: 1, retryDelay: 0 },
    });
    mount();
    await respond('');
    try {
      onlineManager.setOnline(false);
      request.mockRejectedValueOnce(new Error('Offline'));
      await search('BOX');
      await advance(5);
      expect(renderer.root.findByProps({ role: 'status' }).children).toEqual([
        'server_not_reachable',
      ]);
      expect(options()).toHaveLength(0);
      press('ArrowDown');
      press('Enter');
      expect(onChange).not.toHaveBeenCalled();
      onlineManager.setOnline(true);
      await advance(5);
      await respond('BOX');
      expect(keys()).toEqual(['BOX CASE:2048']);
      expect(onChange).not.toHaveBeenCalled();
      press('Enter');
      expect(onChange.mock.calls[0][0].resource.price).toBe(12);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  function mountWithClickAway() {
    let clickAway!: () => void;
    vi.stubGlobal('document', {
      addEventListener: (name: string, listener: (event: object) => void) => {
        if (name === 'mousedown') clickAway = () => listener({ target: {} });
      },
      removeEventListener: vi.fn(),
    });
    act(() => {
      renderer = create(selector(adapters[0]), {
        createNodeMock: (element) =>
          element.type === 'div' ? { contains: () => false } : null,
      });
    });
    return () => act(() => clickAway());
  }

  it.each([
    'Tab',
    'click-away',
  ])('commits free text once on %s after a failed lookup without arrow navigation', async (action) => {
    const clickAway = mountWithClickAway();
    act(() => input().props.onFocus());
    await respond(adapters[0]);
    request.mockRejectedValueOnce(new Error('503'));
    await search('Custom labour');
    await advance(1);
    expect(renderer.root.findAllByProps({ role: 'alert' })).toHaveLength(1);

    if (action === 'Tab') press('Tab');
    else clickAway();

    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ label: 'Custom labour', resource: null })
    );
    expect(onInputValueChange).not.toHaveBeenCalled();
  });

  it('commits edits once on click-away, and uses the field callback only for clearing', async () => {
    const clickAway = mountWithClickAway();
    type('Raw description ');
    clickAway();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ label: 'Raw description ', resource: null })
    );
    expect(onInputValueChange).not.toHaveBeenCalled();
    type('');
    clickAway();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onInputValueChange).toHaveBeenCalledExactlyOnceWith('');
  });

  const filters = () =>
    request.mock.calls.map((call) =>
      new URL(call[1]).searchParams.get('filter')
    );

  it('automatically retries once and searches again only for a new normalized term', async () => {
    client.setDefaultOptions({
      queries: { retry: 1, networkMode: 'offlineFirst' },
    });
    mount();
    await respond('');
    request
      .mockRejectedValueOnce(new Error('503'))
      .mockRejectedValueOnce(new Error('503'));
    await search('BO');
    await advance(1100);
    expect(filters()).toEqual(['', 'BO', 'BO']);
    expect(renderer.root.findAllByProps({ role: 'alert' })).toHaveLength(1);
    await search('BO ');
    expect(filters()).toEqual(['', 'BO', 'BO']);
    type('BOX');
    await advance(599);
    expect(filters()).toEqual(['', 'BO', 'BO']);
    await advance(1);
    await respond('BOX');
    expect(keys()).toEqual(['BOX CASE:2048']);
    expect(filters()).toEqual(['', 'BO', 'BO', 'BOX']);
  });

  it('reuses all cached products immediately after Add Item clears the field', async () => {
    mount();
    await respond('');
    await search('BOX');
    await respond('BOX');
    act(() => options()[0].props.onClick());
    expect(input().props.value).toBe('');
    await advance(1000);
    const before = filters();
    act(() => input().props.onFocus());
    expect.soft(options()).toHaveLength(250);
    expect.soft(input().props['aria-busy']).toBe(false);
    await advance(600);
    expect(options()).toHaveLength(250);
    expect(filters()).toEqual(before);
  });

  it('does not fetch the discarded term after Escape on a populated line', async () => {
    mount(adapters[0]);
    await respond(adapters[0]);
    await search('BOX');
    press('Escape');
    await advance(1000);
    const before = filters();
    act(() => input().props.onFocus());
    expect.soft(keys()).toEqual([adapters[0]]);
    await advance(610);
    expect(filters()).toEqual(before);
  });

  it('refetches an unchanged uncached failure on same-term reopen', async () => {
    client.setDefaultOptions({
      queries: { retry: 1, networkMode: 'offlineFirst' },
    });
    mount();
    await respond('');
    request
      .mockRejectedValueOnce(new Error('503'))
      .mockRejectedValueOnce(new Error('503'));
    await search('BO');
    await advance(1100);
    press('Tab');
    expect(input().props.value).toBe('BO');
    act(() => input().props.onFocus());
    await advance(2);
    await respond('BO');
    expect(keys()).toEqual(['BOX CASE:2048']);
  });
});
