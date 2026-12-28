import { createElement, type ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const routerState = vi.hoisted(() => ({
  navigate: vi.fn(),
  pathname: '/settings/invoice_design',
}));

vi.mock('react-router-dom', () => ({
  Link: ({ to, children }: { to: string; children?: ReactNode }) =>
    createElement('a', { href: to }, children),
  useLocation: () => ({ pathname: routerState.pathname }),
  useNavigate: () => routerState.navigate,
  useParams: () => ({}),
  useSearchParams: () => [new URLSearchParams()],
}));

vi.mock('styled-components', () => ({
  default: (Component: unknown) => () => Component,
}));

vi.mock('$app/common/colors', () => ({
  useColorScheme: () => ({ $3: '#000', $17: '#666', $20: '#ccc' }),
}));

vi.mock('$app/components/forms', () => ({
  SelectField: () => null,
}));

import { type Tab, Tabs } from '$app/components/Tabs';

const tabs: Tab[] = [
  { name: 'General Settings', href: '/settings/invoice_design' },
  { name: 'Custom Designs', href: '/settings/invoice_design/custom_designs' },
];

describe('Tabs', () => {
  let renderer: ReactTestRenderer | undefined;

  beforeEach(() => {
    routerState.navigate.mockReset();
    routerState.pathname = '/settings/invoice_design';
  });

  afterEach(() => {
    act(() => {
      renderer?.unmount();
    });
    renderer = undefined;
  });

  test('does not redirect on mount when hidden on a non-tab path', () => {
    routerState.pathname = '/settings/invoice_design/custom_designs/create';

    act(() => {
      renderer = create(createElement(Tabs, { tabs, visible: false }));
    });

    expect(routerState.navigate).not.toHaveBeenCalled();
  });

  test('redirects to the first tab on mount when visible on a non-tab path', () => {
    routerState.pathname = '/settings/invoice_design/custom_designs/create';

    act(() => {
      renderer = create(createElement(Tabs, { tabs }));
    });

    expect(routerState.navigate).toHaveBeenCalledExactlyOnceWith(
      '/settings/invoice_design'
    );
  });

  test('does not redirect on mount when visible on a matching tab path', () => {
    routerState.pathname = '/settings/invoice_design/custom_designs';

    act(() => {
      renderer = create(createElement(Tabs, { tabs }));
    });

    expect(routerState.navigate).not.toHaveBeenCalled();
  });
});
