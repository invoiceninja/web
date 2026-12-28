import { createElement, forwardRef, useState } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useLegacyEditor: true,
  tinyMceProps: null as Record<string, any> | null,
  tipTapOptions: null as Record<string, any> | null,
  tipTapHtml: '<p></p>',
  tipTapText: '',
  tipTapFocused: false,
  tipTapSetContent: vi.fn(),
  tipTapDispatch: vi.fn(),
  tipTapEditor: null as Record<string, any> | null,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));

vi.mock('$app/common/colors', () => ({
  useColorScheme: () => ({
    $0: 'light',
    $1: '#fff',
    $2: '#f9f9f9',
    $3: '#000',
    $16: '#555',
    $17: '#666',
    $18: '#06f',
    $19: '#eee',
    $20: '#ddd',
    $21: '#ccc',
    $22: '#888',
    $23: '#fafafa',
    $24: '#ddd',
    $25: '#f0f0f0',
  }),
}));

vi.mock('$app/common/hooks/useReactSettings', () => ({
  useReactSettings: () => ({
    preferences: {
      use_legacy_editor: mocks.useLegacyEditor,
    },
  }),
}));

vi.mock('$app/components/forms/InputLabel', () => ({
  InputLabel: ({ children }: any) => createElement('label', {}, children),
}));

vi.mock('$app/components/forms', () => ({
  Button: ({ children, onClick }: any) =>
    createElement('button', { onClick }, children),
  InputField: (props: any) => createElement('input', props),
  InputLabel: ({ children }: any) => createElement('label', {}, children),
}));

vi.mock('$app/components/icons/Icon', () => ({
  Icon: () => null,
}));

vi.mock('$app/components/Modal', () => ({
  Modal: () => null,
}));

vi.mock('$app/common/helpers/image-compression', () => ({
  compressImageToMaxBytes: vi.fn(),
}));

vi.mock('$app/common/helpers/toast/toast', () => ({
  toast: { error: vi.fn() },
}));

vi.mock('react-use', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-use')>();
  return {
    ...actual,
    useClickAway: vi.fn(),
  };
});

vi.mock('@tinymce/tinymce-react', () => ({
  Editor: forwardRef((props: any, _ref: any) => {
    mocks.tinyMceProps = props;
    return createElement('div', { 'data-testid': 'tinymce-editor' });
  }),
}));

vi.mock('@tiptap/react', () => ({
  EditorContent: () => createElement('div', { 'data-testid': 'tiptap-content' }),
  useEditor: (options: any) => {
    mocks.tipTapOptions = options;
    if (!mocks.tipTapEditor) {
      mocks.tipTapEditor = {
        isDestroyed: false,
        get isFocused() {
          return mocks.tipTapFocused;
        },
        state: { tr: {}, selection: { $from: { marks: () => [] } } },
        view: { dispatch: mocks.tipTapDispatch },
        getHTML: () => mocks.tipTapHtml,
        getText: () => mocks.tipTapText,
        setEditable: vi.fn(),
        isActive: () => false,
        can: () => ({ undo: () => false, redo: () => false }),
        getAttributes: () => ({}),
        commands: { setContent: mocks.tipTapSetContent },
      };
    }
    return mocks.tipTapEditor;
  },
}));

let renderer: ReactTestRenderer | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.useLegacyEditor = true;
  mocks.tinyMceProps = null;
  mocks.tipTapOptions = null;
  mocks.tipTapHtml = '<p></p>';
  mocks.tipTapText = '';
  mocks.tipTapFocused = false;
  mocks.tipTapSetContent.mockReset();
  mocks.tipTapDispatch.mockReset();
  mocks.tipTapEditor = null;
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('MarkdownEditor (legacy TinyMCE)', () => {
  it('forwards placeholder into TinyMCE init', async () => {
    const { MarkdownEditor } = await import(
      '$app/components/forms/MarkdownEditor'
    );
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '',
          placeholder: 'Default template text',
          onChange: vi.fn(),
        })
      );
    });

    expect(mocks.tinyMceProps?.init?.placeholder).toBe('Default template text');
  });

  it('calls the latest onChange closure so clearing a just-typed body saves empty string', async () => {
    const { MarkdownEditor } = await import(
      '$app/components/forms/MarkdownEditor'
    );
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const savedValues: string[] = [];

    function Harness() {
      const [savedBody, setSavedBody] = useState('');

      return createElement(MarkdownEditor, {
        value: savedBody,
        handleChangeOnlyOnUserInput: true,
        onChange: (nextValue: string) => {
          if (nextValue !== savedBody) {
            savedValues.push(nextValue);
            setSavedBody(nextValue);
          }
        },
      });
    }

    await act(async () => {
      renderer = create(createElement(Harness));
    });

    await act(async () => {
      mocks.tinyMceProps?.onEditorChange('<p>Hello</p>');
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(savedValues).toEqual(['<p>Hello</p>']);

    await act(async () => {
      mocks.tinyMceProps?.onEditorChange('');
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(savedValues).toEqual(['<p>Hello</p>', '']);
  });

  it('flushes pending edits on unmount without firing when untouched', async () => {
    const { MarkdownEditor } = await import(
      '$app/components/forms/MarkdownEditor'
    );
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const onChangeUntouched = vi.fn();
    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '',
          onChange: onChangeUntouched,
        })
      );
    });

    await act(async () => {
      renderer?.unmount();
      renderer = undefined;
    });

    expect(onChangeUntouched).not.toHaveBeenCalled();

    const onChangeEdited = vi.fn();
    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '',
          onChange: onChangeEdited,
        })
      );
    });

    await act(async () => {
      mocks.tinyMceProps?.onEditorChange('<p>Typed right before switch</p>');
    });

    expect(onChangeEdited).not.toHaveBeenCalled();

    await act(async () => {
      renderer?.unmount();
      renderer = undefined;
    });

    expect(onChangeEdited).toHaveBeenCalledTimes(1);
    expect(onChangeEdited).toHaveBeenCalledWith(
      '<p>Typed right before switch</p>'
    );
  });

  it.each([
    {
      label: 'existing HTML',
      initialValue: '<p>Original</p>',
      editedValue: '<p>OriginalX</p>',
      expectedValue: '<p>Original</p>',
    },
    {
      label: 'empty string',
      initialValue: '',
      editedValue: '<p>X</p>',
      expectedValue: '',
    },
    {
      label: 'undefined',
      initialValue: undefined,
      editedValue: '<p>X</p>',
      expectedValue: '',
    },
  ])(
    'cancels pending debounced update when reverting back to $label initial value',
    async ({ initialValue, editedValue, expectedValue }) => {
      const { MarkdownEditor } = await import(
        '$app/components/forms/MarkdownEditor'
      );
      vi.stubGlobal('document', {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      });

      const onChange = vi.fn();
      await act(async () => {
        renderer = create(
          createElement(MarkdownEditor, {
            value: initialValue,
            handleChangeOnlyOnUserInput: true,
            onChange,
          })
        );
      });

      await act(async () => {
        mocks.tinyMceProps?.onEditorChange(editedValue);
        await vi.advanceTimersByTimeAsync(100);
        mocks.tinyMceProps?.onEditorChange(expectedValue);
      });

      expect(mocks.tinyMceProps?.value).toBe(expectedValue);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(onChange).not.toHaveBeenCalled();
    }
  );

  it('does not flush stale edit on unmount after reverting back to the original value', async () => {
    const { MarkdownEditor } = await import(
      '$app/components/forms/MarkdownEditor'
    );
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const onChange = vi.fn();
    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '<p>Original</p>',
          handleChangeOnlyOnUserInput: true,
          onChange,
        })
      );
    });

    await act(async () => {
      mocks.tinyMceProps?.onEditorChange('<p>OriginalX</p>');
      mocks.tinyMceProps?.onEditorChange('<p>Original</p>');
    });

    await act(async () => {
      renderer?.unmount();
      renderer = undefined;
    });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('cancels pending debounced update when value prop changes externally', async () => {
    const { MarkdownEditor } = await import(
      '$app/components/forms/MarkdownEditor'
    );
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const onChange = vi.fn();
    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '<p>Original</p>',
          handleChangeOnlyOnUserInput: true,
          onChange,
        })
      );
    });

    await act(async () => {
      mocks.tinyMceProps?.onEditorChange('<p>OriginalX</p>');
      renderer?.update(
        createElement(MarkdownEditor, {
          value: '<p>Reset</p>',
          handleChangeOnlyOnUserInput: true,
          onChange,
        })
      );
    });

    expect(mocks.tinyMceProps?.value).toBe('<p>Reset</p>');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('MarkdownEditor / TipTapEditor', () => {
  it('defaults placeholder to empty string when omitted and forwards custom placeholder', async () => {
    mocks.useLegacyEditor = false;

    const { MarkdownEditor } = await import(
      '$app/components/forms/MarkdownEditor'
    );
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '',
          onChange: vi.fn(),
        })
      );
    });

    const placeholderExt = mocks.tipTapOptions?.extensions?.find(
      (ext: any) => ext?.name === 'placeholder'
    );
    expect(placeholderExt?.options?.placeholder()).toBe('');

    await act(async () => {
      renderer?.update(
        createElement(MarkdownEditor, {
          value: '',
          placeholder: 'Invoice default body',
          onChange: vi.fn(),
        })
      );
    });

    expect(placeholderExt?.options?.placeholder()).toBe('Invoice default body');
  });

  it('flushes pending TipTap edits on unmount, but skips untouched or already-debounced editors', async () => {
    mocks.useLegacyEditor = false;

    const { MarkdownEditor } = await import(
      '$app/components/forms/MarkdownEditor'
    );
    vi.stubGlobal('document', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const onUntouched = vi.fn();
    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '',
          onChange: onUntouched,
        })
      );
    });

    await act(async () => {
      renderer?.unmount();
      renderer = undefined;
    });

    expect(onUntouched).not.toHaveBeenCalled();

    const onPending = vi.fn();
    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '',
          onChange: onPending,
        })
      );
    });

    await act(async () => {
      mocks.tipTapHtml = '<p>Unsaved edit</p>';
      mocks.tipTapText = 'Unsaved edit';
      mocks.tipTapOptions?.onUpdate({
        editor: {
          getHTML: () => mocks.tipTapHtml,
          getText: () => mocks.tipTapText,
        },
      });
    });

    expect(onPending).not.toHaveBeenCalled();

    await act(async () => {
      renderer?.unmount();
      renderer = undefined;
    });

    expect(onPending).toHaveBeenCalledTimes(1);
    expect(onPending).toHaveBeenCalledWith('<p>Unsaved edit</p>');

    const onDebounced = vi.fn();
    await act(async () => {
      renderer = create(
        createElement(MarkdownEditor, {
          value: '',
          onChange: onDebounced,
        })
      );
    });

    await act(async () => {
      mocks.tipTapHtml = '<p>Debounced edit</p>';
      mocks.tipTapText = 'Debounced edit';
      mocks.tipTapOptions?.onUpdate({
        editor: {
          getHTML: () => mocks.tipTapHtml,
          getText: () => mocks.tipTapText,
        },
      });
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(onDebounced).toHaveBeenCalledTimes(1);

    await act(async () => {
      renderer?.unmount();
      renderer = undefined;
    });

    expect(onDebounced).toHaveBeenCalledTimes(1);
  });
});
