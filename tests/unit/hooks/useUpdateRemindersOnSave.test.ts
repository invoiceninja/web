import { getDefaultStore } from 'jotai';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activeSettingsAtom } from '$app/common/atoms/settings';
import {
  haveInvoiceReminderSettingsChanged,
  INVOICE_REMINDER_SETTING_KEYS,
} from '$app/pages/settings/common/helpers/invoice-reminders';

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
      name: 'Acme',
    } as Record<string, unknown>,
  },
  companyChanges: {
    id: 'company-1',
    settings: {
      enable_reminder1: false,
      num_days_reminder1: 7,
      schedule_reminder1: 'after_due_date',
      name: 'Acme',
    } as Record<string, unknown>,
    e_invoice: {},
  },
  dispatch: vi.fn(),
  request: vi.fn(),
  refetch: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({}),
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({
    invalidateQueries: mocks.invalidateQueries,
  }),
}));

vi.mock('$app/common/helpers', () => ({
  endpoint: (url: string, params?: Record<string, unknown>) =>
    params?.id ? url.replace(':id', String(params.id)) : url,
}));

vi.mock('$app/common/helpers/request', () => ({
  request: mocks.request,
}));

vi.mock('$app/common/helpers/toast/toast', () => ({
  toast: {
    processing: vi.fn(),
    dismiss: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('$app/common/hooks/permissions/useHasPermission', () => ({
  useAdmin: () => ({
    isAdmin: mocks.isAdmin,
    isOwner: mocks.isAdmin,
  }),
}));

vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => mocks.currentCompany,
  useShouldUpdateCompany: () => () => true,
}));

vi.mock('$app/common/hooks/useCompanyChanges', () => ({
  useCompanyChanges: () => mocks.companyChanges,
}));

vi.mock('$app/common/hooks/useInjectCompanyChanges', () => ({
  useInjectCompanyChanges: () => mocks.companyChanges,
}));

vi.mock('$app/common/hooks/useCurrentSettingsLevel', () => ({
  useCurrentSettingsLevel: () => ({
    isCompanySettingsActive: mocks.isCompanySettingsActive,
    isGroupSettingsActive: mocks.isGroupSettingsActive,
    isClientSettingsActive: mocks.isClientSettingsActive,
  }),
}));

vi.mock('$app/common/hooks/useRefetch', () => ({
  $refetch: mocks.refetch,
}));

vi.mock('$app/common/hooks/useSettingsConfigurationFallbackValues', () => ({
  useSettingsConfigurationFallbackValues: () => ({}),
}));

vi.mock('$app/common/stores/slices/company-users', () => ({
  resetChanges: (payload: unknown) => ({ type: 'resetChanges', payload }),
  updateRecord: (payload: unknown) => ({ type: 'updateRecord', payload }),
  updateChanges: (payload: unknown) => ({ type: 'updateChanges', payload }),
}));

vi.mock('$app/common/stores/slices/settings', () => ({
  setActiveSettings: (payload: unknown) => ({
    type: 'setActiveSettings',
    payload,
  }),
}));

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
      name: 'Acme',
    },
  };
  mocks.companyChanges = {
    id: 'company-1',
    settings: {
      enable_reminder1: false,
      num_days_reminder1: 7,
      schedule_reminder1: 'after_due_date',
      name: 'Acme',
    },
    e_invoice: {},
  };
  mocks.dispatch.mockReset();
  mocks.request.mockReset().mockResolvedValue({ data: { data: {} } });
  mocks.refetch.mockReset();
  mocks.invalidateQueries.mockReset();
  getDefaultStore().set(activeSettingsAtom, undefined);
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
});

describe('haveInvoiceReminderSettingsChanged', () => {
  it('returns false when both settings are undefined or identical', () => {
    expect(haveInvoiceReminderSettingsChanged(undefined, undefined)).toBe(
      false
    );
    expect(
      haveInvoiceReminderSettingsChanged(
        { enable_reminder1: true, num_days_reminder1: 5 },
        { enable_reminder1: true, num_days_reminder1: 5 }
      )
    ).toBe(false);
  });

  it('ignores non-reminder and quote/late-fee settings', () => {
    expect(
      haveInvoiceReminderSettingsChanged(
        {
          email_subject_invoice: 'A',
          late_fee_amount1: 10,
          quote_num_days_reminder1: 3,
        } as any,
        {
          email_subject_invoice: 'B',
          late_fee_amount1: 20,
          quote_num_days_reminder1: 9,
        } as any
      )
    ).toBe(false);
  });

  it('detects changes across every invoice reminder key including override add/remove', () => {
    for (const key of INVOICE_REMINDER_SETTING_KEYS) {
      const nextValue = key.startsWith('enable_')
        ? true
        : key.startsWith('num_days_')
          ? 14
          : 'after_due_date';

      expect(
        haveInvoiceReminderSettingsChanged({}, { [key]: nextValue })
      ).toBe(true);
      expect(
        haveInvoiceReminderSettingsChanged({ [key]: nextValue }, {})
      ).toBe(true);
    }
  });
});

describe('useHandleCompanySave', () => {
  const renderCompanySave = async () => {
    const { useHandleCompanySave } = await import(
      '$app/pages/settings/common/hooks/useHandleCompanySave'
    );
    let saveFn!: ReturnType<typeof useHandleCompanySave>;

    function Harness() {
      saveFn = useHandleCompanySave();
      return null;
    }

    act(() => {
      renderer = create(createElement(Harness));
    });

    return () => saveFn();
  };

  it('calls POST /api/v1/invoices/update_reminders after admin saves changed reminder settings', async () => {
    mocks.companyChanges.settings.num_days_reminder1 = 14;
    mocks.request.mockResolvedValue({
      data: { data: mocks.companyChanges },
    });

    const save = await renderCompanySave();
    let result: unknown;
    await act(async () => {
      result = await save();
    });

    expect(result).toBe(true);
    expect(mocks.request).toHaveBeenNthCalledWith(
      1,
      'PUT',
      '/api/v1/companies/company-1',
      mocks.companyChanges
    );
    expect(mocks.request).toHaveBeenNthCalledWith(
      2,
      'POST',
      '/api/v1/invoices/update_reminders'
    );
  });

  it('does not call update_reminders when unrelated company settings change', async () => {
    mocks.companyChanges.settings.name = 'Updated Acme';
    mocks.request.mockResolvedValue({
      data: { data: mocks.companyChanges },
    });

    const save = await renderCompanySave();
    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.request).toHaveBeenCalledWith(
      'PUT',
      '/api/v1/companies/company-1',
      mocks.companyChanges
    );
  });

  it('does not call update_reminders when PUT fails with 422', async () => {
    mocks.companyChanges.settings.enable_reminder1 = true;
    mocks.request.mockRejectedValueOnce({
      response: { status: 422, data: { errors: {} } },
    });

    const save = await renderCompanySave();
    let result: unknown;
    await act(async () => {
      result = await save();
    });

    expect(result).toBe(false);
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });

  it('still resolves true when update_reminders rejects', async () => {
    mocks.companyChanges.settings.enable_reminder_endless = true;
    mocks.request
      .mockResolvedValueOnce({ data: { data: mocks.companyChanges } })
      .mockRejectedValueOnce(new Error('network error'));

    const save = await renderCompanySave();
    let result: unknown;
    await act(async () => {
      result = await save();
      await Promise.resolve();
    });

    expect(result).toBe(true);
    expect(mocks.request).toHaveBeenCalledTimes(2);
  });
});

describe('useHandleUpdate (group settings)', () => {
  const renderGroupSave = async () => {
    const { useHandleUpdate } = await import(
      '$app/pages/settings/group-settings/common/hooks/useHandleUpdate'
    );
    let saveFn!: ReturnType<typeof useHandleUpdate>;

    function Harness() {
      saveFn = useHandleUpdate({});
      return null;
    }

    act(() => {
      renderer = create(createElement(Harness));
    });

    return () => saveFn();
  };

  it('triggers update_reminders on changed group reminder settings, updates activeSettingsAtom, and skips unrelated follow-up saves', async () => {
    mocks.isCompanySettingsActive = false;
    mocks.isGroupSettingsActive = true;

    getDefaultStore().set(activeSettingsAtom, {
      id: 'group-1',
      name: 'VIP Group',
      settings: { num_days_reminder1: 5 },
    } as any);

    mocks.companyChanges.settings = {
      num_days_reminder1: 10,
      company_logo: 'logo.png',
    };

    const updatedGroup = {
      id: 'group-1',
      name: 'VIP Group',
      settings: { num_days_reminder1: 10, company_logo: 'logo.png' },
    };
    mocks.request.mockResolvedValue({ data: { data: updatedGroup } });

    const save = await renderGroupSave();
    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenCalledWith(
      'POST',
      '/api/v1/invoices/update_reminders'
    );
    expect(getDefaultStore().get(activeSettingsAtom)).toEqual(updatedGroup);

    mocks.request.mockClear();
    mocks.companyChanges.settings = {
      num_days_reminder1: 10,
      company_logo: 'new-logo.png',
    };

    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.request).not.toHaveBeenCalledWith(
      'POST',
      '/api/v1/invoices/update_reminders'
    );
  });

  it('does not trigger update_reminders for non-admins or when group settings level is inactive', async () => {
    mocks.isCompanySettingsActive = false;
    mocks.isGroupSettingsActive = true;
    mocks.isAdmin = false;

    getDefaultStore().set(activeSettingsAtom, {
      id: 'group-1',
      name: 'VIP Group',
      settings: {},
    } as any);
    mocks.companyChanges.settings = { enable_reminder1: true };

    const save = await renderGroupSave();
    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);

    mocks.request.mockClear();
    mocks.isAdmin = true;
    mocks.isGroupSettingsActive = false;

    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});

describe('useUpdateClientSettings (client settings)', () => {
  const renderClientSave = async () => {
    const { useUpdateClientSettings } = await import(
      '$app/pages/clients/common/hooks/useUpdateClientSettings'
    );
    let saveFn!: ReturnType<typeof useUpdateClientSettings>;

    function Harness() {
      saveFn = useUpdateClientSettings();
      return null;
    }

    act(() => {
      renderer = create(createElement(Harness));
    });

    return () => saveFn();
  };

  it('triggers update_reminders on changed client reminder settings and updates activeSettingsAtom', async () => {
    mocks.isCompanySettingsActive = false;
    mocks.isClientSettingsActive = true;

    getDefaultStore().set(activeSettingsAtom, {
      id: 'client-1',
      display_name: 'Client A',
      settings: { schedule_reminder1: 'after_due_date' },
    } as any);
    mocks.companyChanges.settings = { schedule_reminder1: 'before_due_date' };

    const updatedClient = {
      id: 'client-1',
      display_name: 'Client A',
      settings: { schedule_reminder1: 'before_due_date' },
    };
    mocks.request.mockResolvedValue({ data: { data: updatedClient } });

    const save = await renderClientSave();
    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenNthCalledWith(
      1,
      'PUT',
      '/api/v1/clients/client-1',
      expect.objectContaining({
        settings: { schedule_reminder1: 'before_due_date' },
      })
    );
    expect(mocks.request).toHaveBeenNthCalledWith(
      2,
      'POST',
      '/api/v1/invoices/update_reminders'
    );
    expect(getDefaultStore().get(activeSettingsAtom)).toEqual(updatedClient);
  });

  it('does not trigger update_reminders for non-admins or unrelated client settings', async () => {
    mocks.isCompanySettingsActive = false;
    mocks.isClientSettingsActive = true;
    mocks.isAdmin = false;

    getDefaultStore().set(activeSettingsAtom, {
      id: 'client-1',
      display_name: 'Client A',
      settings: {},
    } as any);
    mocks.companyChanges.settings = { enable_reminder2: true };

    const save = await renderClientSave();
    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);

    mocks.request.mockClear();
    mocks.isAdmin = true;
    mocks.companyChanges.settings = { email_subject_invoice: 'Custom' };

    await act(async () => {
      await save();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});
