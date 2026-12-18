import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Templates } from '$app/common/interfaces/statics';
import {
  formatTemplatePlaceholder,
  getDefaultTemplate,
} from '$app/pages/settings/templates-and-reminders/common/helpers/template-defaults';

const mocks = vi.hoisted(() => ({
  isCompanySettingsActive: true,
  company: {
    id: 'company-1',
    settings: {} as Record<string, unknown>,
  },
  statics: {
    templates: {
      invoice: {
        subject: 'New invoice $number from $company.name',
        body: '<p>$client<br><br>To view your invoice for $amount, click below.</p><div>$view_button</div>',
      },
      quote: {
        subject: 'New quote $number from $company.name',
        body: '<p>$client<br><br>To view your quote, click below.</p>',
      },
      reminder1: {
        subject: 'Reminder: Invoice $number',
        body: '<p>$client<br><br>Please remit payment.</p>',
      },
      payment_partial: {
        subject: 'Partial payment received',
        body: '<p>$client<br><br>Thank you for your partial payment.</p>',
      },
    } as unknown as Templates,
  },
  handleChange: vi.fn(),
  request: vi.fn(),
  propertyCheckboxProps: [] as Array<Record<string, unknown>>,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));

vi.mock('jotai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('jotai')>();
  return {
    ...actual,
    useAtomValue: () => false,
  };
});

vi.mock('$app/common/colors', () => ({
  useColorScheme: () => ({
    $1: '#fff',
    $3: '#000',
    $17: '#666',
    $20: '#eee',
    $22: '#888',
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
  generateEmailPreview: (body: string) => body,
}));

vi.mock('$app/common/helpers/request', () => ({
  request: mocks.request,
}));

vi.mock('$app/common/helpers/route', () => ({
  route: vi.fn(),
}));

vi.mock('$app/common/hooks/useCurrentSettingsLevel', () => ({
  useCurrentSettingsLevel: () => ({
    isCompanySettingsActive: mocks.isCompanySettingsActive,
    isGroupSettingsActive: !mocks.isCompanySettingsActive,
    isClientSettingsActive: false,
  }),
}));

vi.mock('$app/common/hooks/useDisableSettingsField', () => ({
  useDisableSettingsField: () => (propertyKey: string) =>
    !mocks.isCompanySettingsActive &&
    typeof mocks.company.settings[propertyKey] === 'undefined',
}));

vi.mock('$app/common/hooks/useInjectCompanyChanges', () => ({
  useInjectCompanyChanges: () => mocks.company,
}));

vi.mock('$app/common/hooks/useShouldDisableAdvanceSettings', () => ({
  useShouldDisableAdvanceSettings: () => false,
}));

vi.mock('$app/common/hooks/useTitle', () => ({
  useTitle: vi.fn(),
}));

vi.mock('$app/common/queries/statics', () => ({
  useStaticsQuery: () => ({ data: mocks.statics }),
}));

vi.mock(
  '$app/pages/settings/common/hooks/useDiscardChanges',
  () => ({
    useDiscardChanges: () => vi.fn(),
  })
);

vi.mock('$app/pages/settings/common/hooks/useHandleCompanySave', () => ({
  isCompanySettingsFormBusy: {},
  useHandleCompanySave: () => vi.fn(),
}));

vi.mock(
  '$app/pages/settings/common/hooks/useHandleCurrentCompanyChange',
  () => ({
    useHandleCurrentCompanyChangeProperty: () => mocks.handleChange,
  })
);

vi.mock('$app/components/AdvancedSettingsPlanAlert', () => ({
  AdvancedSettingsPlanAlert: () => null,
}));

vi.mock('$app/components/layouts/Settings', () => ({
  Settings: ({ children }: any) => createElement('main', {}, children),
}));

vi.mock('$app/components/cards', () => ({
  Card: ({ children }: any) => createElement('section', {}, children),
  Element: ({ leftSide, children }: any) =>
    createElement('div', { 'data-label': leftSide }, children),
}));

vi.mock('$app/components/forms', () => ({
  Button: ({ children, onClick }: any) =>
    createElement('button', { onClick }, children),
  InputField: (props: any) => createElement('input', props),
  SelectField: ({ children, ...props }: any) =>
    createElement('select', props, children),
}));

vi.mock('$app/components/forms/MarkdownEditor', () => ({
  MarkdownEditor: (props: any) => createElement('textarea', props),
}));

vi.mock('$app/components/forms/NumberInputField', () => ({
  NumberInputField: (props: any) => createElement('input', { ...props, 'data-kind': 'number' }),
}));

vi.mock('$app/components/forms/Toggle', () => ({
  default: (props: any) => createElement('input', { type: 'checkbox', ...props }),
}));

vi.mock('$app/components/PropertyCheckbox', () => ({
  PropertyCheckbox: (props: any) => {
    mocks.propertyCheckboxProps.push(props);
    return createElement('input', {
      type: 'checkbox',
      'data-property-checkbox': props.propertyKey,
      checked: props.checked,
      onChange: (e: any) => props.onCheckboxChange?.(Boolean(e?.target?.checked)),
    });
  },
}));

vi.mock('$app/components/SettingsLabel', () => ({
  SettingsLabel: ({ label }: any) => createElement('span', {}, label),
}));

vi.mock('$app/components/Spinner', () => ({
  Spinner: () => null,
}));

vi.mock(
  '$app/pages/settings/templates-and-reminders/common/components/Variable',
  () => ({
    Variable: ({ children }: any) => createElement('span', {}, children),
  })
);

let renderer: ReactTestRenderer | undefined;

const renderPage = async () => {
  const { TemplatesAndReminders } = await import(
    '$app/pages/settings/templates-and-reminders/TemplatesAndReminders'
  );

  await act(async () => {
    renderer = create(createElement(TemplatesAndReminders));
    await Promise.resolve();
  });
};

const findTabButton = (label: string) =>
  renderer!.root
    .findAllByType('button')
    .find((node) => node.children.includes(label));

const findSubjectInput = () =>
  renderer!.root.findByProps({ id: 'subject' });

const findBodyEditor = () =>
  renderer!.root.findByType('textarea');

beforeEach(() => {
  mocks.isCompanySettingsActive = true;
  mocks.company = {
    id: 'company-1',
    settings: {},
  };
  mocks.handleChange.mockReset();
  mocks.request.mockReset().mockResolvedValue({
    data: {
      subject: 'Preview subject',
      body: '<p>Preview body</p>',
      wrapper: '<div>$body</div>',
    },
  });
  mocks.propertyCheckboxProps = [];
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
});

describe('template defaults helpers', () => {
  it('resolves known templates, partial_payment fallback, and unknown templates', () => {
    expect(getDefaultTemplate(mocks.statics.templates, 'invoice')).toEqual(
      mocks.statics.templates.invoice
    );
    expect(
      getDefaultTemplate(mocks.statics.templates, 'partial_payment')
    ).toEqual(mocks.statics.templates.payment_partial);
    expect(getDefaultTemplate(mocks.statics.templates, 'credit')).toEqual({
      subject: '',
      body: '',
    });
    expect(getDefaultTemplate(mocks.statics.templates, 'custom1')).toEqual({
      subject: '',
      body: '',
    });
    expect(getDefaultTemplate(undefined, 'invoice')).toEqual({
      subject: '',
      body: '',
    });
  });

  it('converts HTML template body into plain-text placeholder', () => {
    expect(formatTemplatePlaceholder(undefined)).toBe('');
    expect(
      formatTemplatePlaceholder(
        '<p>$client<br><br>To view your invoice for $amount, click below.</p><div>$view_button</div>'
      )
    ).toBe(
      '$client\n\nTo view your invoice for $amount, click below.\n$view_button'
    );
    expect(
      formatTemplatePlaceholder('<p>Line 1</p><br/><br/><br/><p>Line 2</p>')
    ).toBe('Line 1\n\nLine 2');
  });
});

describe('TemplatesAndReminders', () => {
  it('does not write default templates on initial mount, shows placeholders, and requests preview with defaults', async () => {
    await renderPage();

    expect(mocks.handleChange).not.toHaveBeenCalled();

    const subject = findSubjectInput();
    expect(subject.props.value).toBe('');
    expect(subject.props.placeholder).toBe(
      mocks.statics.templates.invoice.subject
    );

    const body = findBodyEditor();
    expect(body.props.value).toBe('');
    expect(body.props.placeholder).toBe(
      '$client\n\nTo view your invoice for $amount, click below.\n$view_button'
    );
    expect(body.props.handleChangeOnlyOnUserInput).toBe(true);

    expect(mocks.request).toHaveBeenCalledWith('POST', '/api/v1/templates', {
      body: mocks.statics.templates.invoice.body,
      subject: mocks.statics.templates.invoice.subject,
      entity: '',
      entity_id: '',
      template: 'email_template_invoice',
    });
  });

  it('does not write settings when switching tabs across quote, reminder1, and credit', async () => {
    await renderPage();
    mocks.handleChange.mockClear();

    await act(async () => {
      findTabButton('quote')!.props.onClick();
      await Promise.resolve();
    });
    expect(findSubjectInput().props.placeholder).toBe(
      mocks.statics.templates.quote.subject
    );

    await act(async () => {
      findTabButton('reminders')!.props.onClick();
      await Promise.resolve();
    });
    expect(findSubjectInput().props.placeholder).toBe(
      mocks.statics.templates.reminder1.subject
    );

    await act(async () => {
      findTabButton('credit')!.props.onClick();
      await Promise.resolve();
    });
    expect(findSubjectInput().props.placeholder).toBe('');

    expect(mocks.handleChange).not.toHaveBeenCalled();
  });

  it('edits reminder settings without writing email_subject_* or email_template_*', async () => {
    await renderPage();
    mocks.handleChange.mockClear();

    await act(async () => {
      findTabButton('reminders')!.props.onClick();
      await Promise.resolve();
    });

    const daysInput = renderer!.root.findAllByProps({ 'data-kind': 'number' })[0];
    await act(async () => {
      daysInput.props.onValueChange('7');
    });

    expect(mocks.handleChange).toHaveBeenCalledTimes(1);
    expect(mocks.handleChange).toHaveBeenCalledWith(
      'settings.num_days_reminder1',
      7
    );
  });

  it('writes only the field edited by the user for Subject and Body', async () => {
    await renderPage();
    mocks.handleChange.mockClear();

    await act(async () => {
      findSubjectInput().props.onValueChange('Custom Subject');
    });

    expect(mocks.handleChange).toHaveBeenCalledTimes(1);
    expect(mocks.handleChange).toHaveBeenCalledWith(
      'settings.email_subject_invoice',
      'Custom Subject'
    );

    mocks.handleChange.mockClear();

    await act(async () => {
      findBodyEditor().props.onChange('<p>Custom Body</p>');
    });

    expect(mocks.handleChange).toHaveBeenCalledTimes(1);
    expect(mocks.handleChange).toHaveBeenCalledWith(
      'settings.email_template_invoice',
      '<p>Custom Body</p>'
    );
  });

  it('ignores unchanged empty values from onValueChange and onChange', async () => {
    await renderPage();
    mocks.handleChange.mockClear();

    await act(async () => {
      findSubjectInput().props.onValueChange('');
      findBodyEditor().props.onChange('');
    });

    expect(mocks.handleChange).not.toHaveBeenCalled();
  });

  it('renders existing custom subject/body values and allows clearing back to empty string', async () => {
    mocks.company.settings = {
      email_subject_invoice: 'My Custom Subject',
      email_template_invoice: '<p>My Custom Body</p>',
    };

    await renderPage();

    expect(findSubjectInput().props.value).toBe('My Custom Subject');
    expect(findBodyEditor().props.value).toBe('<p>My Custom Body</p>');
    expect(mocks.handleChange).not.toHaveBeenCalled();

    await act(async () => {
      findSubjectInput().props.onValueChange('');
      findBodyEditor().props.onChange('');
    });

    expect(mocks.handleChange).toHaveBeenCalledWith(
      'settings.email_subject_invoice',
      ''
    );
    expect(mocks.handleChange).toHaveBeenCalledWith(
      'settings.email_template_invoice',
      ''
    );
  });

  it('in group/client settings, passes defaultValue="" to PropertyCheckbox and enabling does not persist default template text', async () => {
    mocks.isCompanySettingsActive = false;

    await renderPage();
    mocks.handleChange.mockClear();

    const latestCheckboxProps =
      mocks.propertyCheckboxProps[mocks.propertyCheckboxProps.length - 1];
    expect(latestCheckboxProps.defaultValue).toBe('');

    const checkbox = renderer!.root.findByProps({
      'data-property-checkbox': 'email_template_invoice',
    });

    await act(async () => {
      checkbox.props.onChange({ target: { checked: true } });
      await Promise.resolve();
    });

    expect(mocks.handleChange).not.toHaveBeenCalled();
  });
});
