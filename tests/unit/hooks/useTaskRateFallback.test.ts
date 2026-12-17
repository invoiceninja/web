import { createElement, type ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Client } from '$app/common/interfaces/client';
import type { Company } from '$app/common/interfaces/company.interface';
import type { GroupSettings } from '$app/common/interfaces/group-settings';
import type { Invoice } from '$app/common/interfaces/invoice';
import type { Project } from '$app/common/interfaces/project';
import type { Task } from '$app/common/interfaces/task';

const mocks = vi.hoisted(() => ({
  company: {
    id: 'company-1',
    enabled_tax_rates: 0,
    settings: {
      default_task_rate: 50,
    },
  } as unknown as Company,
  groupSettings: [] as GroupSettings[],
  blankInvoice: { line_items: [] } as unknown as Invoice,
  blankTask: {
    id: '',
    client_id: '',
    project_id: '',
    description: '',
    rate: 0,
    is_date_based: true,
    time_log: '[]',
  } as unknown as Task,
  setInvoice: vi.fn(),
  navigate: vi.fn(),
  request: vi.fn(),
  clientFind: vi.fn(),
  fetchQuery: vi.fn(),
}));

vi.mock('jotai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('jotai')>()),
  useSetAtom: () => mocks.setInvoice,
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({
    fetchQuery: (opts: { queryFn: () => Promise<unknown> }) =>
      mocks.fetchQuery(opts),
  }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));

vi.mock('$app/common/colors', () => ({
  useColorScheme: () => ({ $0: 'light', $1: '#fff', $3: '#000', $5: '#ccc' }),
}));

vi.mock('$app/common/helpers', () => ({
  endpoint: (path: string, params?: Record<string, string>) => {
    if (!params) return path;
    return Object.entries(params).reduce(
      (acc, [k, v]) => acc.replace(`:${k}`, v),
      path
    );
  },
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

vi.mock('$app/common/hooks/useRefetch', () => ({
  $refetch: vi.fn(),
}));

vi.mock('$app/common/hooks/useInvoiceEditor', () => ({
  useInvoiceEditorPaths: () => ({ create: '/invoices/create' }),
}));

vi.mock('$app/common/hooks/useCurrentCompany', () => ({
  useCurrentCompany: () => mocks.company,
}));

vi.mock('$app/common/hooks/useCompanyTimeFormat', () => ({
  useCompanyTimeFormat: () => ({ timeFormat: 'HH:mm' }),
}));

vi.mock('$app/common/hooks/useCurrentCompanyDateFormats', () => ({
  useCurrentCompanyDateFormats: () => ({ dateFormat: 'YYYY-MM-DD' }),
}));

vi.mock('$app/common/hooks/useGetCurrencySeparators', () => ({
  useGetCurrencySeparators: () => async () => ({}),
}));

vi.mock('$app/common/hooks/useNumericFormatter', () => ({
  useNumericFormatter: () => (value: string) => value,
}));

vi.mock('$app/common/hooks/useUserNumberPrecision', () => ({
  useUserNumberPrecision: () => 2,
}));

vi.mock(
  '$app/pages/clients/common/hooks/useResolveDateAndTimeClientFormat',
  () => ({
    useResolveDateAndTimeClientFormat: () => async () => ({}),
  })
);

vi.mock('$app/common/hooks/clients/useClientResolver', () => ({
  useClientResolver: () => ({
    find: (id: string) => mocks.clientFind(id),
  }),
}));

vi.mock('$app/common/queries/invoices', () => ({
  useBlankInvoiceQuery: () => ({ data: mocks.blankInvoice }),
}));

vi.mock('$app/common/queries/group-settings', () => ({
  useGroupSettingsQuery: () => ({ data: mocks.groupSettings }),
}));

vi.mock('$app/common/queries/tasks', () => ({
  useBlankTaskQuery: () => ({ data: mocks.blankTask }),
  useTasksQuery: () => ({ data: { data: [] } }),
}));

vi.mock('$app/pages/invoices/common/atoms', () => ({
  invoiceAtom: {},
}));

vi.mock('$app/components/Modal', () => ({
  Modal: ({ children }: { children?: ReactNode }) =>
    createElement('div', null, children),
}));

vi.mock('$app/components/clients/ClientSelector', () => ({
  ClientSelector: () => null,
}));

vi.mock('$app/components/projects/ProjectSelector', () => ({
  ProjectSelector: () => null,
}));

vi.mock('$app/components/forms', () => ({
  Button: ({
    onClick,
    children,
  }: {
    onClick?: () => void;
    children?: ReactNode;
  }) => createElement('button', { type: 'button', onClick }, children),
  Checkbox: () => null,
  InputField: ({
    label,
    onValueChange,
  }: {
    label?: string;
    onValueChange?: (v: string) => void;
  }) => createElement('input', { 'data-label': label, onValueChange }),
  InputLabel: () => null,
}));

import { QuickLogTimeModal } from '$app/pages/tasks/common/components/QuickLogTimeModal';
import { useAddTasksOnInvoice } from '$app/pages/tasks/common/hooks/useAddTasksOnInvoice';
import { useInvoiceTask } from '$app/pages/tasks/common/hooks/useInvoiceTask';

const makeTask = (overrides: Partial<Task> = {}): Task =>
  ({
    id: 'task-1',
    client_id: 'client-1',
    project_id: '',
    invoice_id: '',
    description: 'Billable work',
    time_log: JSON.stringify([[1700000000, 1700003600, '', true]]),
    rate: 0,
    custom_value1: '',
    custom_value2: '',
    custom_value3: '',
    custom_value4: '',
    ...overrides,
  }) as Task;

let renderer: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.company = {
    id: 'company-1',
    enabled_tax_rates: 0,
    settings: {
      default_task_rate: 50,
    },
  } as unknown as Company;
  mocks.groupSettings = [];
  mocks.blankInvoice = { line_items: [] } as unknown as Invoice;
  mocks.fetchQuery.mockImplementation((opts) => opts.queryFn());
  mocks.clientFind.mockResolvedValue({
    id: 'client-1',
    settings: {},
  });
  mocks.request.mockResolvedValue({ data: { data: { id: 'saved-1' } } });
});

afterEach(() => {
  if (renderer) {
    act(() => {
      renderer?.unmount();
    });
    renderer = undefined;
  }
});

describe('Task rate fallback when invoicing tasks (Issue #25)', () => {
  test('useInvoiceTask falls back through project -> client -> group -> company and keeps explicit task.rate', async () => {
    mocks.groupSettings = [
      {
        id: 'group-1',
        settings: { default_task_rate: 75 },
      } as unknown as GroupSettings,
    ];

    const projectRateTask = makeTask({
      id: 't-proj',
      rate: 0,
      project_id: 'proj-1',
      project: { id: 'proj-1', task_rate: 120 } as Project,
      client: {
        id: 'client-1',
        settings: { default_task_rate: 90 },
      } as unknown as Client,
    });
    const clientRateTask = makeTask({
      id: 't-client',
      rate: 0,
      client: {
        id: 'client-1',
        group_settings_id: 'group-1',
        settings: { default_task_rate: 90 },
      } as unknown as Client,
    });
    const groupRateTask = makeTask({
      id: 't-group',
      rate: 0,
      client: {
        id: 'client-1',
        group_settings_id: 'group-1',
        settings: {},
      } as Client,
    });
    const companyRateTask = makeTask({
      id: 't-company',
      rate: 0,
      client: { id: 'client-1', settings: {} } as Client,
    });
    const explicitRateTask = makeTask({
      id: 't-explicit',
      rate: 150,
      project: { id: 'proj-1', task_rate: 120 } as Project,
    });

    await useInvoiceTask()([
      projectRateTask,
      clientRateTask,
      groupRateTask,
      companyRateTask,
      explicitRateTask,
    ]);

    const invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(
      invoice.line_items.map((item) => ({
        task_id: item.task_id,
        cost: item.cost,
        line_total: item.line_total,
      }))
    ).toEqual([
      { task_id: 't-proj', cost: 120, line_total: 120 },
      { task_id: 't-client', cost: 90, line_total: 90 },
      { task_id: 't-group', cost: 75, line_total: 75 },
      { task_id: 't-company', cost: 50, line_total: 50 },
      { task_id: 't-explicit', cost: 150, line_total: 150 },
    ]);
  });

  test('useInvoiceTask fetches missing project/client once when task relations are absent', async () => {
    mocks.request.mockResolvedValue({
      data: { data: { id: 'proj-9', task_rate: 110 } },
    });

    const t1 = makeTask({ id: 't-1', rate: 0, project_id: 'proj-9' });
    const t2 = makeTask({ id: 't-2', rate: 0, project_id: 'proj-9' });

    await useInvoiceTask()([t1, t2]);

    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.request).toHaveBeenCalledWith(
      'GET',
      '/api/v1/projects/proj-9?include=client',
      {},
      { skipIntercept: true }
    );
    const invoice = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(invoice.line_items[0]).toMatchObject({ cost: 110, line_total: 110 });
    expect(invoice.line_items[1]).toMatchObject({ cost: 110, line_total: 110 });
  });

  test('useAddTasksOnInvoice resolves fallback rate when task.rate is 0', async () => {
    const taskWithCompanyFallback = makeTask({
      id: 't-add',
      rate: 0,
      client: { id: 'client-1', settings: {} } as Client,
    });

    const addTasks = useAddTasksOnInvoice({ tasks: [taskWithCompanyFallback] });
    await addTasks({ id: 'inv-1', line_items: [] } as unknown as Invoice);

    const updated = mocks.setInvoice.mock.lastCall![0] as Invoice;
    expect(updated.line_items[0]).toMatchObject({
      task_id: 't-add',
      cost: 50,
      line_total: 50,
    });
  });

  test('QuickLogTimeModal omits rate from POST /api/v1/tasks so server resolves default rate', () => {
    act(() => {
      renderer = create(
        createElement(QuickLogTimeModal, {
          visible: true,
          setVisible: vi.fn(),
          defaults: { clientId: 'client-1' },
        })
      );
    });

    const durationInput = renderer!.root
      .findAllByType('input')
      .find((node) => node.props['data-label'] === 'duration');
    expect(durationInput).toBeDefined();

    act(() => {
      durationInput!.props.onValueChange('1:00');
    });

    const saveButton = renderer!.root.findByType('button');
    act(() => {
      saveButton.props.onClick();
    });

    expect(mocks.request).toHaveBeenCalledTimes(1);
    const [method, url, payload] = mocks.request.mock.calls[0];
    expect(method).toBe('POST');
    expect(url).toBe('/api/v1/tasks');
    expect(payload).not.toHaveProperty('rate');
  });
});
