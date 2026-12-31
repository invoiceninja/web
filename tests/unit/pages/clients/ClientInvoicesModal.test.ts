/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  action: vi.fn(),
}));

vi.mock('jotai', () => ({
  useSetAtom: () => vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ id: 'client-1' }),
}));

vi.mock('$app/common/hooks/useInvoiceEditor', () => ({
  useInvoiceEditorPaths: () => ({
    create: '/invoices/create',
    edit: '/invoices/:id/edit',
  }),
}));

vi.mock('$app/common/guards/guards/permission', () => ({
  permission: vi.fn(() => 'perm'),
}));

vi.mock('$app/common/helpers/route', () => ({
  route: (path: string) => path,
}));

vi.mock('$app/common/hooks/permissions/useHasPermission', () => ({
  useHasPermission: () => () => true,
}));

vi.mock('$app/common/hooks/useCompanyVerifactu', () => ({
  useCompanyVerifactu: () => false,
}));

vi.mock('$app/common/hooks/useShouldIncludeLocation', () => ({
  useShouldIncludeLocation: () => false,
}));

vi.mock('$app/components/DataTable', () => ({
  DataTable: 'data-table',
}));

vi.mock(
  '$app/pages/invoices/common/components/DeleteInvoicesConfirmationModal',
  () => ({
    DeleteInvoicesConfirmationModal: 'delete-invoices-modal',
  })
);

vi.mock('$app/pages/invoices/common/hooks/useCustomBulkActions', () => ({
  useCustomBulkActions: () => [],
}));

vi.mock('$app/pages/invoices/common/hooks/useFooterColumns', () => ({
  useFooterColumns: () => ({ footerColumns: [] }),
}));

vi.mock('$app/pages/invoices/common/hooks/useInvoiceColumns', () => ({
  useInvoiceColumns: () => [],
}));

vi.mock('$app/pages/invoices/common/hooks/useInvoiceFilters', () => ({
  useInvoiceFilters: () => [],
}));

vi.mock(
  '$app/pages/recurring-invoices/common/components/ConfirmActionModal',
  () => ({
    confirmActionModalAtom: {},
  })
);

vi.mock('$app/pages/invoices/edit/components/Actions', () => ({
  useActions: () => ({
    actions: [mocks.action],
    modal: React.createElement('invoice-actions-modal', {
      'data-testid': 'invoice-actions-modal',
    }),
  }),
}));

import Invoices from '$app/pages/clients/show/pages/Invoices';

const DATA_TABLE = 'data-table' as React.ElementType;
const INVOICE_ACTIONS_MODAL = 'invoice-actions-modal' as React.ElementType;

let renderer: ReactTestRenderer | undefined;

afterEach(() => {
  if (renderer) {
    act(() => renderer!.unmount());
    renderer = undefined;
  }
});

describe('Client Invoices tab', () => {
  it('passes invoice actions to DataTable and mounts the actions modal', () => {
    act(() => {
      renderer = create(React.createElement(Invoices));
    });

    const dataTable = renderer!.root.findByType(DATA_TABLE);
    expect(dataTable.props.customActions).toEqual([mocks.action]);

    const modal = renderer!.root.findByType(INVOICE_ACTIONS_MODAL);
    expect(modal.props['data-testid']).toBe('invoice-actions-modal');
  });
});
