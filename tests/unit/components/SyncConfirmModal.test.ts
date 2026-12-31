import { getDefaultStore } from 'jotai';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activeSettingsAtom } from '$app/common/atoms/settings';
import { SyncConfirmModal } from '$app/pages/settings/common/components/SyncConfirmModal';
import { isCompanySettingsFormBusy } from '$app/pages/settings/common/hooks/useHandleCompanySave';

const mocks = vi.hoisted(() => ({
  isAdmin: true,
  isCompanySettingsActive: true,
  isGroupSettingsActive: false,
  isClientSettingsActive: false,
  currentCompany: {
    id: 'company-1',
    settings: {
      enable_reminder1: false,
      num_days_reminder1: 7,
      schedule_reminder1: 'after_due_date',
      email_subject_invoice: 'Subject',
      email_template_invoice: 'Body',
    } as Record<string, unknown>,
  },
  companyChanges: {
    id: 'company-1',
    settings: {
      enable_reminder1: false,
      num_days_reminder1: 7,
      schedule_reminder1: 'after_due_date',
      email_subject_invoice: 'Subject',
      email_template_invoice: 'Body',
    } as Record<string, unknown>,
  } as { id: string; settings: Record<string, unknown> } | undefined,
  handleSave: vi.fn(),
  onSaveClick: undefined as (() => void) | undefined,
  onModalClose: undefined as ((value: boolean) => void) | undefined,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => [
    (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
  ],
}));

vi.mock('$app/common/colors', () => ({
  useColorScheme: () => ({
    $1: '#fff',
    $3: '#000',
    $17: '#333',
    $20: '#eee',
    $22: '#666',
    $24: '#ddd',
    $25: '#f5f5f5',
  }),
}));

vi.mock('$app/common/guards/guards/free-plan', () => ({
  freePlan: () => false,
}));

vi.mock('$app/common/helpers', () => ({
  endpoint: (url: string) => url,
  isHosted: () => false,
  isSelfHosted: () => true,
}));

vi.mock('$app/common/helpers/emails/generate-email-preview', () => ({
  generateEmailPreview: () => '',
}));

vi.mock('$app/common/helpers/request', () => ({
  request: vi
    .fn()
    .mockResolvedValue({ data: { subject: '', body: '', wrapper: '' } }),
}));

vi.mock('$app/common/helpers/route', () => ({
  route: (url: string) => url,
}));

vi.mock('$app/common/hooks/permissions/useHasPermission', () => ({
  useAdmin: () => ({ isAdmin: mocks.isAdmin, isOwner: mocks.isAdmin }),
}));

vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => mocks.currentCompany,
}));

vi.mock('$app/common/hooks/useCurrentSettingsLevel', () => ({
  useCurrentSettingsLevel: () => ({
    isCompanySettingsActive: mocks.isCompanySettingsActive,
    isGroupSettingsActive: mocks.isGroupSettingsActive,
    isClientSettingsActive: mocks.isClientSettingsActive,
  }),
}));

vi.mock('$app/common/hooks/useDisableSettingsField', () => ({
  useDisableSettingsField: () => () => false,
}));

vi.mock('$app/common/hooks/useInjectCompanyChanges', () => ({
  useInjectCompanyChanges: () => mocks.companyChanges,
}));

vi.mock('$app/common/hooks/useShouldDisableAdvanceSettings', () => ({
  useShouldDisableAdvanceSettings: () => false,
}));

vi.mock('$app/common/hooks/useTitle', () => ({
  useTitle: () => ({ documentTitle: 'templates_and_reminders' }),
}));

vi.mock('$app/common/queries/statics', () => ({
  useStaticsQuery: () => ({ data: undefined }),
}));

vi.mock('$app/components/AdvancedSettingsPlanAlert', () => ({
  AdvancedSettingsPlanAlert: () => null,
}));

vi.mock('$app/components/cards', () => ({
  Card: ({ children }: any) => createElement('div', {}, children),
  Element: ({ leftSide, children }: any) =>
    createElement('div', { 'data-left-side': leftSide }, leftSide, children),
}));

vi.mock('$app/components/forms', () => ({
  Button: ({ children, ...props }: any) =>
    createElement('button', props, children),
  InputField: () => null,
  SelectField: () => null,
}));

vi.mock('$app/components/forms/MarkdownEditor', () => ({
  MarkdownEditor: () => null,
}));

vi.mock('$app/components/forms/NumberInputField', () => ({
  NumberInputField: () => null,
}));

vi.mock('$app/components/forms/Toggle', () => ({
  default: ({ checked, onChange }: any) =>
    createElement('input', {
      type: 'checkbox',
      checked: Boolean(checked),
      onChange: (value: boolean) => onChange?.(value),
    }),
}));

vi.mock('$app/components/layouts/Settings', () => ({
  Settings: ({ onSaveClick, children }: any) => {
    mocks.onSaveClick = onSaveClick;
    return createElement('div', { 'data-testid': 'settings' }, children);
  },
}));

vi.mock('$app/components/Modal', () => ({
  Modal: ({ visible, title, onClose, children }: any) => {
    mocks.onModalClose = onClose;
    return visible
      ? createElement('section', { 'data-title': title }, children)
      : null;
  },
}));

vi.mock('$app/components/PropertyCheckbox', () => ({
  PropertyCheckbox: () => null,
}));

vi.mock('$app/components/SettingsLabel', () => ({
  SettingsLabel: () => null,
}));

vi.mock('$app/components/Spinner', () => ({
  Spinner: () => null,
}));

vi.mock('$app/pages/settings/common/hooks/useDiscardChanges', () => ({
  useDiscardChanges: () => vi.fn(),
}));

vi.mock('$app/pages/settings/common/hooks/useHandleCompanySave', async () => {
  const { atom } = await import('jotai');
  return {
    isCompanySettingsFormBusy: atom(false),
    useHandleCompanySave: () => mocks.handleSave,
  };
});

vi.mock(
  '$app/pages/settings/common/hooks/useHandleCurrentCompanyChange',
  () => ({
    useHandleCurrentCompanyChangeProperty: () => vi.fn(),
  })
);

vi.mock(
  '$app/pages/settings/templates-and-reminders/common/components/Variable',
  () => ({
    Variable: () => null,
  })
);

let renderer: ReactTestRenderer | undefined;

beforeEach(() => {
  mocks.isAdmin = true;
  mocks.isCompanySettingsActive = true;
  mocks.isGroupSettingsActive = false;
  mocks.isClientSettingsActive = false;
  mocks.currentCompany = {
    id: 'company-1',
    settings: {
      enable_reminder1: false,
      num_days_reminder1: 7,
      schedule_reminder1: 'after_due_date',
      email_subject_invoice: 'Subject',
      email_template_invoice: 'Body',
    },
  };
  mocks.companyChanges = {
    id: 'company-1',
    settings: {
      enable_reminder1: false,
      num_days_reminder1: 7,
      schedule_reminder1: 'after_due_date',
      email_subject_invoice: 'Subject',
      email_template_invoice: 'Body',
    },
  };
  mocks.handleSave.mockReset();
  mocks.onSaveClick = undefined;
  mocks.onModalClose = undefined;
  getDefaultStore().set(activeSettingsAtom, undefined);
  getDefaultStore().set(isCompanySettingsFormBusy, false);
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
});

describe('SyncConfirmModal', () => {
  it('renders provided title, label, and helpText and defaults toggle to false', () => {
    const setVisible = vi.fn();
    const onConfirm = vi.fn();

    act(() => {
      renderer = create(
        createElement(SyncConfirmModal, {
          visible: true,
          setVisible,
          title: 'reminders',
          label: 'Update Existing Reminders',
          helpText: 'Recalculate reminder dates.',
          onConfirm,
        })
      );
    });

    const section = renderer!.root.findByType('section');
    expect(section.props['data-title']).toBe('reminders');
    expect(JSON.stringify(renderer!.toJSON())).toContain(
      'Update Existing Reminders'
    );
    expect(JSON.stringify(renderer!.toJSON())).toContain(
      'Recalculate reminder dates.'
    );

    const toggle = renderer!.root.findByType('input');
    expect(toggle.props.checked).toBe(false);

    act(() => renderer!.root.findByType('button').props.onClick());

    expect(onConfirm).toHaveBeenCalledWith(false);
    expect(setVisible).toHaveBeenCalledWith(false);
  });

  it('calls onConfirm(true) when toggled on and resets toggle on reopen', () => {
    const setVisible = vi.fn();
    const onConfirm = vi.fn();

    act(() => {
      renderer = create(
        createElement(SyncConfirmModal, {
          visible: true,
          setVisible,
          title: 'send_time',
          label: 'sync_send_time',
          helpText: 'sync_send_time_help',
          onConfirm,
        })
      );
    });

    act(() => renderer!.root.findByType('input').props.onChange(true));
    expect(renderer!.root.findByType('input').props.checked).toBe(true);

    act(() => renderer!.root.findByType('button').props.onClick());
    expect(onConfirm).toHaveBeenCalledWith(true);
    expect(setVisible).toHaveBeenCalledWith(false);

    act(() => {
      renderer!.update(
        createElement(SyncConfirmModal, {
          visible: true,
          setVisible,
          title: 'send_time',
          label: 'sync_send_time',
          helpText: 'sync_send_time_help',
          onConfirm,
        })
      );
    });
    expect(renderer!.root.findByType('input').props.checked).toBe(false);
  });

  it('does not call onConfirm and resets toggle when closed via Modal onClose', () => {
    const setVisible = vi.fn();
    const onConfirm = vi.fn();

    act(() => {
      renderer = create(
        createElement(SyncConfirmModal, {
          visible: true,
          setVisible,
          title: 'reminders',
          label: 'Update Existing Reminders',
          helpText: 'Recalculate reminder dates.',
          onConfirm,
        })
      );
    });

    act(() => renderer!.root.findByType('input').props.onChange(true));
    act(() => mocks.onModalClose?.(false));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(setVisible).toHaveBeenCalledWith(false);
    expect(renderer!.root.findByType('input').props.checked).toBe(false);
  });
});

describe('TemplatesAndReminders save gating', () => {
  const renderPage = async () => {
    const { TemplatesAndReminders } = await import(
      '$app/pages/settings/templates-and-reminders/TemplatesAndReminders'
    );
    act(() => {
      renderer = create(createElement(TemplatesAndReminders));
    });
  };

  it('opens SyncConfirmModal with fallback English copy for admin on company reminder changes and passes chosen flag to handleSave', async () => {
    mocks.companyChanges!.settings.num_days_reminder1 = 14;
    await renderPage();

    act(() => mocks.onSaveClick?.());
    expect(mocks.handleSave).not.toHaveBeenCalled();

    const modal = renderer!.root.findByType('section');
    expect(modal.props['data-title']).toBe('reminders');
    const serialized = JSON.stringify(renderer!.toJSON());
    expect(serialized).toContain('Update Existing Reminders');
    expect(serialized).toContain(
      'Recalculate reminder dates for existing unpaid invoices using the updated schedule. Leave this off to only affect future invoices.'
    );

    act(() => modal.findByType('button').props.onClick());
    expect(mocks.handleSave).toHaveBeenCalledWith({ updateReminders: false });

    mocks.handleSave.mockClear();
    act(() => mocks.onSaveClick?.());
    const reopenedModal = renderer!.root.findByType('section');
    act(() => reopenedModal.findByType('input').props.onChange(true));
    act(() => reopenedModal.findByType('button').props.onClick());
    expect(mocks.handleSave).toHaveBeenCalledWith({ updateReminders: true });
  });

  it('calls handleSave directly without opening modal for group or client settings', async () => {
    mocks.isCompanySettingsActive = false;
    mocks.isGroupSettingsActive = true;
    getDefaultStore().set(activeSettingsAtom, {
      id: 'group-1',
      name: 'VIP Group',
      settings: { num_days_reminder1: 5 },
    } as any);
    mocks.companyChanges!.settings.num_days_reminder1 = 10;

    await renderPage();
    act(() => mocks.onSaveClick?.());
    expect(mocks.handleSave).toHaveBeenCalledTimes(1);
    expect(mocks.handleSave).toHaveBeenCalledWith();
    expect(renderer!.root.findAllByType('section')).toHaveLength(0);

    mocks.handleSave.mockClear();
    act(() => renderer!.unmount());

    mocks.isGroupSettingsActive = false;
    mocks.isClientSettingsActive = true;
    getDefaultStore().set(activeSettingsAtom, {
      id: 'client-1',
      display_name: 'Client A',
      settings: { schedule_reminder1: 'after_due_date' },
    } as any);
    mocks.companyChanges!.settings.schedule_reminder1 = 'before_due_date';

    await renderPage();
    act(() => mocks.onSaveClick?.());
    expect(mocks.handleSave).toHaveBeenCalledTimes(1);
    expect(mocks.handleSave).toHaveBeenCalledWith();
    expect(renderer!.root.findAllByType('section')).toHaveLength(0);
  });

  it('calls handleSave directly without opening modal for unrelated changes, non-admin, or undefined company changes', async () => {
    mocks.companyChanges!.settings.email_subject_invoice = 'Updated Subject';
    await renderPage();

    act(() => mocks.onSaveClick?.());
    expect(mocks.handleSave).toHaveBeenCalledTimes(1);
    expect(mocks.handleSave).toHaveBeenCalledWith();
    expect(renderer!.root.findAllByType('section')).toHaveLength(0);

    mocks.handleSave.mockClear();
    mocks.isAdmin = false;
    mocks.companyChanges!.settings.num_days_reminder1 = 21;
    act(() => renderer!.unmount());
    await renderPage();

    act(() => mocks.onSaveClick?.());
    expect(mocks.handleSave).toHaveBeenCalledTimes(1);
    expect(renderer!.root.findAllByType('section')).toHaveLength(0);

    mocks.handleSave.mockClear();
    mocks.isAdmin = true;
    mocks.companyChanges = undefined;
    act(() => renderer!.unmount());
    await renderPage();

    act(() => mocks.onSaveClick?.());
    expect(mocks.handleSave).toHaveBeenCalledTimes(1);
    expect(renderer!.root.findAllByType('section')).toHaveLength(0);
  });
});
