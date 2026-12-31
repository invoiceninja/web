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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Invoice } from '$app/common/interfaces/invoice';

const mocks = vi.hoisted(() => ({
  bulk: vi.fn(),
  verifactuEnabled: false,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));

vi.mock('$app/common/queries/invoices', () => ({
  useBulk: () => mocks.bulk,
}));

vi.mock('$app/common/hooks/useCompanyVerifactu', () => ({
  useCompanyVerifactu: () => mocks.verifactuEnabled,
}));

vi.mock('$app/components/Modal', () => ({
  Modal: 'modal',
}));

vi.mock('$app/components/forms/Button', () => ({
  Button: 'button',
}));

vi.mock('$app/components/forms/InputField', () => ({
  InputField: 'input-field',
}));

vi.mock('$app/components/icons/Icon', () => ({
  Icon: 'icon',
}));

vi.mock('$app/components/dropdown/DropdownElement', () => ({
  DropdownElement: 'dropdown-element',
}));

import { CancelInvoiceBulkAction } from '$app/pages/invoices/common/components/CancelInvoiceBulkAction';
import { CancelInvoiceModal } from '$app/pages/invoices/edit/components/CancelInvoiceModal';
import { useCancelInvoiceModal } from '$app/pages/invoices/edit/hooks/useCancelInvoiceModal';

const MODAL = 'modal' as React.ElementType;
const INPUT_FIELD = 'input-field' as React.ElementType;
const DROPDOWN_ELEMENT = 'dropdown-element' as React.ElementType;

let renderer: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.verifactuEnabled = false;
});

afterEach(() => {
  if (renderer) {
    act(() => renderer!.unmount());
    renderer = undefined;
  }
});

describe('CancelInvoiceModal', () => {
  it('renders confirmation without reason input when requireReason is false', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    act(() => {
      renderer = create(
        React.createElement(CancelInvoiceModal, {
          visible: true,
          onClose,
          onConfirm,
        })
      );
    });

    const modal = renderer!.root.findByType(MODAL);
    expect(modal.props.title).toBe('are_you_sure');
    expect(renderer!.root.findByType('span').children).toEqual(['no_undo']);
    expect(renderer!.root.findAllByType(INPUT_FIELD)).toHaveLength(0);

    const buttons = renderer!.root.findAllByType('button');
    const [cancelButton, confirmButton] = buttons;

    expect(cancelButton.props.behavior).toBe('button');
    expect(confirmButton.props.behavior).toBe('button');
    expect(confirmButton.props.disabled).toBe(false);

    act(() => cancelButton.props.onClick());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    act(() => confirmButton.props.onClick());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith(undefined);
  });

  it('requires a non-blank reason when requireReason is true and resets it on confirm or close', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    act(() => {
      renderer = create(
        React.createElement(CancelInvoiceModal, {
          visible: true,
          onClose,
          onConfirm,
          requireReason: true,
        })
      );
    });

    const modal = renderer!.root.findByType(MODAL);
    expect(modal.props.title).toBe('cancel');

    const getInput = () => renderer!.root.findByType(INPUT_FIELD);
    const getButtons = () => renderer!.root.findAllByType('button');

    expect(getButtons()[1].props.disabled).toBe(true);

    act(() => getInput().props.onValueChange('   '));
    expect(getButtons()[1].props.disabled).toBe(true);
    act(() => getButtons()[1].props.onClick());
    expect(onConfirm).not.toHaveBeenCalled();

    act(() => getInput().props.onValueChange('Duplicate invoice'));
    expect(getButtons()[1].props.disabled).toBe(false);

    act(() => getButtons()[1].props.onClick());
    expect(onConfirm).toHaveBeenCalledWith('Duplicate invoice');
    expect(getInput().props.value).toBe('');

    act(() => getInput().props.onValueChange('Will cancel'));
    act(() => getButtons()[0].props.onClick());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(getInput().props.value).toBe('');
  });
});

describe('useCancelInvoiceModal', () => {
  it('omits reason for non-Verifactu cancel, passes trimmed reason for Verifactu, and skips bulk on close', () => {
    let hookResult!: ReturnType<typeof useCancelInvoiceModal>;

    function Harness() {
      hookResult = useCancelInvoiceModal();
      return null;
    }

    act(() => {
      renderer = create(React.createElement(Harness));
    });

    act(() => hookResult.openModal('inv-1'));
    expect(hookResult.isCancelModalOpen).toBe(true);

    act(() => hookResult.closeModal());
    expect(hookResult.isCancelModalOpen).toBe(false);
    expect(mocks.bulk).not.toHaveBeenCalled();

    act(() => hookResult.openModal('inv-1'));
    act(() => hookResult.confirmCancel());
    expect(mocks.bulk).toHaveBeenLastCalledWith(
      ['inv-1'],
      'cancel',
      undefined,
      undefined
    );
    expect(hookResult.isCancelModalOpen).toBe(false);

    act(() => hookResult.openModal('inv-1'));
    act(() => hookResult.confirmCancel('  Duplicate  '));
    expect(mocks.bulk).toHaveBeenLastCalledWith(
      ['inv-1'],
      'cancel',
      undefined,
      {
        reason: 'Duplicate',
      }
    );
    expect(hookResult.isCancelModalOpen).toBe(false);
  });
});

describe('CancelInvoiceBulkAction', () => {
  it('opens confirmation modal before cancelling when Verifactu is disabled', () => {
    const setSelected = vi.fn();

    act(() => {
      renderer = create(
        React.createElement(CancelInvoiceBulkAction, {
          selectedIds: ['inv-1', 'inv-2'],
          selectedResources: [] as Invoice[],
          setSelected,
        })
      );
    });

    const getModal = () => renderer!.root.findByType(MODAL);
    expect(getModal().props.visible).toBe(false);
    expect(renderer!.root.findAllByType(INPUT_FIELD)).toHaveLength(0);

    act(() => renderer!.root.findByType(DROPDOWN_ELEMENT).props.onClick());
    expect(getModal().props.visible).toBe(true);
    expect(mocks.bulk).not.toHaveBeenCalled();
    expect(setSelected).not.toHaveBeenCalled();

    act(() => renderer!.root.findAllByType('button')[0].props.onClick());
    expect(getModal().props.visible).toBe(false);
    expect(mocks.bulk).not.toHaveBeenCalled();
    expect(setSelected).not.toHaveBeenCalled();

    act(() => renderer!.root.findByType(DROPDOWN_ELEMENT).props.onClick());
    act(() => renderer!.root.findAllByType('button')[1].props.onClick());
    expect(mocks.bulk).toHaveBeenCalledWith(
      ['inv-1', 'inv-2'],
      'cancel',
      undefined,
      undefined
    );
    expect(setSelected).toHaveBeenCalledWith([]);
    expect(getModal().props.visible).toBe(false);
  });

  it('requires a reason and sends it when Verifactu is enabled', () => {
    mocks.verifactuEnabled = true;
    const setSelected = vi.fn();

    act(() => {
      renderer = create(
        React.createElement(CancelInvoiceBulkAction, {
          selectedIds: ['inv-3'],
          selectedResources: [] as Invoice[],
          setSelected,
        })
      );
    });

    act(() => renderer!.root.findByType(DROPDOWN_ELEMENT).props.onClick());
    expect(renderer!.root.findByType(MODAL).props.visible).toBe(true);
    expect(renderer!.root.findAllByType(INPUT_FIELD)).toHaveLength(1);

    act(() =>
      renderer!.root.findByType(INPUT_FIELD).props.onValueChange(' Wrong ')
    );
    act(() => renderer!.root.findAllByType('button')[1].props.onClick());

    expect(mocks.bulk).toHaveBeenCalledWith(['inv-3'], 'cancel', undefined, {
      reason: 'Wrong',
    });
    expect(setSelected).toHaveBeenCalledWith([]);
    expect(renderer!.root.findByType(MODAL).props.visible).toBe(false);
  });
});
