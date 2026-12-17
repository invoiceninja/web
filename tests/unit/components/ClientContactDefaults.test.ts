import { createElement, type ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ClientContact } from '$app/common/interfaces/client-contact';

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  navigate: vi.fn(),
  outletContext: undefined as
    | {
        contacts: Partial<ClientContact>[];
        setContacts: (c: Partial<ClientContact>[]) => void;
      }
    | undefined,
  modalProps: undefined as
    | {
        visible?: boolean;
        onClose?: () => void;
      }
    | undefined,
  blankClient: {
    id: '',
    name: 'Acme',
    contacts: [],
    data: { id: '', name: 'Acme', contacts: [] },
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));

vi.mock('react-router-dom', () => ({
  Outlet: (props: { context: typeof mocks.outletContext }) => {
    mocks.outletContext = props.context;
    return null;
  },
  useNavigate: () => mocks.navigate,
  useSearchParams: () => [new URLSearchParams()],
}));

vi.mock('$app/common/colors', () => ({
  useColorScheme: () => ({
    $1: '#fff',
    $2: '#fff',
    $3: '#000',
    $20: '#eee',
    $24: '#ddd',
  }),
}));

vi.mock('$app/common/hooks/useAccentColor', () => ({
  useAccentColor: () => '#000',
}));

vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => ({
    id: 'company-1',
    settings: { enable_client_portal_password: false },
    custom_fields: {},
    enable_modules: 0,
  }),
}));

vi.mock('$app/common/hooks/useTitle', () => ({
  useTitle: (key: string) => ({ documentTitle: key }),
}));

vi.mock('$app/common/hooks/useRefetch', () => ({
  $refetch: vi.fn(),
}));

vi.mock('$app/common/helpers', () => ({
  endpoint: (path: string) => path,
}));

vi.mock('$app/common/helpers/route', () => ({
  route: (path: string) => path,
}));

vi.mock('$app/common/helpers/request', () => ({
  request: (...args: unknown[]) => mocks.request(...args),
}));

vi.mock('$app/common/helpers/toast/toast', () => ({
  toast: {
    processing: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('$app/common/queries/clients', () => ({
  useBlankClientQuery: () => ({ data: mocks.blankClient }),
}));

vi.mock('$app/common/queries/payment-terms', () => ({
  usePaymentTermsQuery: () => ({ data: undefined }),
}));

vi.mock('$app/pages/settings/common/hooks/useHandleCompanySave', () => ({
  useHandleCompanySave: () => vi.fn().mockResolvedValue(undefined),
}));

vi.mock('$app/pages/clients/create/ common/hooks/useTabs', () => ({
  useTabs: () => [],
}));

vi.mock('$app/components/layouts/Default', () => ({
  Default: ({ children }: { children?: ReactNode }) =>
    createElement('div', null, children),
}));

vi.mock('$app/components/Tabs', () => ({
  Tabs: () => null,
}));

vi.mock('$app/components/TabGroup', () => ({
  TabGroup: ({ children }: { children?: ReactNode }) =>
    createElement('div', null, children),
}));

vi.mock('$app/components/Modal', () => ({
  Modal: (props: {
    visible?: boolean;
    onClose?: () => void;
    children?: ReactNode;
  }) => {
    mocks.modalProps = { visible: props.visible, onClose: props.onClose };
    return createElement('div', null, props.children);
  },
}));

vi.mock('$app/components/ValidationAlert', () => ({
  ValidationAlert: () => null,
}));

vi.mock('$app/components/Spinner', () => ({
  Spinner: () => null,
}));

vi.mock('$app/components/CustomField', () => ({
  CustomField: () => null,
}));

vi.mock('$app/components/CountrySelector', () => ({
  CountrySelector: () => null,
}));

vi.mock('$app/components/CurrencySelector', () => ({
  CurrencySelector: () => null,
}));

vi.mock('$app/components/GroupSettingsSelector', () => ({
  GroupSettingsSelector: () => null,
}));

vi.mock('$app/components/LanguageSelector', () => ({
  LanguageSelector: () => null,
}));

vi.mock('$app/components/icons/Plus', () => ({
  Plus: () => null,
}));

vi.mock('$app/components/icons/Trash', () => ({
  Trash: () => null,
}));

vi.mock('$app/pages/clients/common/components/UserUnsubscribedTooltip', () => ({
  UserUnsubscribedTooltip: () => null,
}));

vi.mock('$app/components/cards', () => ({
  Card: ({
    topRight,
    children,
  }: {
    topRight?: ReactNode;
    children?: ReactNode;
  }) => createElement('div', null, topRight, children),
  Element: ({ children }: { children?: ReactNode }) =>
    createElement('div', null, children),
}));

vi.mock('$app/components/forms', () => ({
  Button: ({
    onClick,
    children,
  }: {
    onClick?: () => void;
    children?: ReactNode;
  }) => createElement('button', { type: 'button', onClick }, children),
  InputField: () => null,
  SelectField: () => null,
}));

vi.mock('$app/components/forms/NumberInputField', () => ({
  NumberInputField: () => null,
}));

vi.mock('$app/components/forms/Toggle', () => ({
  default: () => null,
}));

import Create from '$app/pages/clients/create/Create';
import { Contacts } from '$app/pages/clients/edit/components/Contacts';
import { ClientCreate } from '$app/pages/invoices/common/components/ClientCreate';

let renderer: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.outletContext = undefined;
  mocks.modalProps = undefined;
  mocks.request.mockResolvedValue({ data: { data: { id: 'client-1' } } });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  if (renderer) {
    act(() => {
      renderer?.unmount();
    });
    renderer = undefined;
  }
});

describe('New client contact default send_email (Issue #103)', () => {
  test('Contacts.create() defaults send_email to true for added contacts', () => {
    const setContacts = vi.fn();
    const existing: Partial<ClientContact> = {
      contact_key: 'existing-1',
      first_name: 'Alice',
      send_email: true,
      cc_only: false,
    };

    act(() => {
      renderer = create(
        createElement(Contacts, {
          contacts: [existing],
          setContacts,
          setErrors: vi.fn(),
          errors: undefined,
        })
      );
    });

    const addButton = renderer!.root.findAllByType('button')[0];
    act(() => {
      addButton.props.onClick();
    });

    expect(setContacts).toHaveBeenCalledTimes(1);
    const updated = setContacts.mock.calls[0][0] as Partial<ClientContact>[];
    expect(updated).toHaveLength(2);
    expect(updated[1]).toEqual(
      expect.objectContaining({
        send_email: true,
        cc_only: false,
      })
    );
  });

  test('clients/create/Create initializes primary contact with send_email true', () => {
    act(() => {
      renderer = create(createElement(Create));
    });

    expect(mocks.outletContext?.contacts).toHaveLength(1);
    expect(mocks.outletContext?.contacts[0]).toEqual(
      expect.objectContaining({
        send_email: true,
        cc_only: false,
      })
    );
  });

  test('invoices ClientCreate modal defaults send_email to true initially and after close reset', () => {
    act(() => {
      renderer = create(
        createElement(ClientCreate, {
          isModalOpen: true,
          setIsModalOpen: vi.fn(),
        })
      );
    });

    const saveButton = renderer!.root.findByType('button');
    act(() => {
      saveButton.props.onClick();
    });

    expect(mocks.request).toHaveBeenCalledWith(
      'POST',
      '/api/v1/clients',
      expect.objectContaining({
        contacts: [
          expect.objectContaining({
            send_email: true,
            cc_only: false,
          }),
        ],
      })
    );

    mocks.request.mockClear();

    act(() => {
      mocks.modalProps?.onClose?.();
      renderer!.update(
        createElement(ClientCreate, {
          isModalOpen: false,
          setIsModalOpen: vi.fn(),
        })
      );
    });

    act(() => {
      renderer!.update(
        createElement(ClientCreate, {
          isModalOpen: true,
          setIsModalOpen: vi.fn(),
        })
      );
    });

    const saveAfterReset = renderer!.root.findByType('button');
    act(() => {
      saveAfterReset.props.onClick();
    });

    expect(mocks.request).toHaveBeenCalledWith(
      'POST',
      '/api/v1/clients',
      expect.objectContaining({
        contacts: [
          expect.objectContaining({
            send_email: true,
            cc_only: false,
          }),
        ],
      })
    );
  });
});
