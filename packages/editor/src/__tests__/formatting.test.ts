import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyInlineFormat, isSafeLinkUrl, isValidCssColor } from '../formatting.js';
import { FloatingBubbleMenu } from '../components/FloatingBubbleMenu.js';
import { TextBlock } from '../components/TextBlock.js';
import { HeadingBlock } from '../components/HeadingBlock.js';

describe('applyInlineFormat', () => {
  it('applies bold, italic, underline, strikeThrough, and inline code formatting', () => {
    expect(applyInlineFormat('hello world', 0, 5, 'bold')).toEqual({
      content: '**hello** world',
      selStart: 2,
      selEnd: 7,
    });

    expect(applyInlineFormat('hello world', 6, 11, 'italic')).toEqual({
      content: 'hello *world*',
      selStart: 7,
      selEnd: 12,
    });

    expect(applyInlineFormat('hello world', 0, 5, 'underline')).toEqual({
      content: '<u>hello</u> world',
      selStart: 3,
      selEnd: 8,
    });

    expect(applyInlineFormat('hello world', 0, 5, 'strikeThrough')).toEqual({
      content: '~~hello~~ world',
      selStart: 2,
      selEnd: 7,
    });

    expect(applyInlineFormat('run test now', 4, 8, 'code')).toEqual({
      content: 'run `test` now',
      selStart: 5,
      selEnd: 9,
    });
  });

  it('supports nesting bold + italic without stripping bold markers, and toggles off cleanly', () => {
    const bolded = applyInlineFormat('hello', 0, 5, 'bold');
    expect(bolded).toEqual({ content: '**hello**', selStart: 2, selEnd: 7 });

    const boldItalic = applyInlineFormat(bolded.content, bolded.selStart, bolded.selEnd, 'italic');
    expect(boldItalic).toEqual({ content: '***hello***', selStart: 3, selEnd: 8 });

    const unItalic = applyInlineFormat(
      boldItalic.content,
      boldItalic.selStart,
      boldItalic.selEnd,
      'italic'
    );
    expect(unItalic).toEqual({ content: '**hello**', selStart: 2, selEnd: 7 });

    const unBold = applyInlineFormat(unItalic.content, unItalic.selStart, unItalic.selEnd, 'bold');
    expect(unBold).toEqual({ content: 'hello', selStart: 0, selEnd: 5 });
  });

  it('clamps out-of-bounds and reversed indices and ignores unknown format types', () => {
    expect(applyInlineFormat('abc', 10, -2, 'bold')).toEqual({
      content: '**abc**',
      selStart: 2,
      selEnd: 5,
    });

    expect(applyInlineFormat('abc', 1, 2, 'unknown')).toEqual({
      content: 'abc',
      selStart: 1,
      selEnd: 2,
    });
  });

  it('allows safe http/https/mailto/tel/relative links and rejects dangerous schemes', () => {
    expect(applyInlineFormat('visit site', 6, 10, 'createLink', 'https://catnoted.com')).toEqual({
      content: 'visit [site](https://catnoted.com)',
      selStart: 7,
      selEnd: 11,
    });

    expect(applyInlineFormat('docs', 0, 4, 'createLink', 'http://localhost:5173/notes')).toEqual({
      content: '[docs](http://localhost:5173/notes)',
      selStart: 1,
      selEnd: 5,
    });

    expect(applyInlineFormat('email', 0, 5, 'createLink', 'mailto:hi@catnoted.com')).toEqual({
      content: '[email](mailto:hi@catnoted.com)',
      selStart: 1,
      selEnd: 6,
    });

    expect(applyInlineFormat('call', 0, 4, 'createLink', 'tel:+1234567890')).toEqual({
      content: '[call](tel:+1234567890)',
      selStart: 1,
      selEnd: 5,
    });

    for (const rel of ['/page/1', './sub', '../up', '#section', '?q=test']) {
      expect(isSafeLinkUrl(rel)).toBe(true);
      expect(applyInlineFormat('link', 0, 4, 'createLink', rel).content).toBe(`[link](${rel})`);
    }

    const unsafeUrls = [
      '',
      '   ',
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java\nscript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'ftp://example.com/file',
      '//evil.com/phish',
      '/\\evil.com',
      'https://',
      'mailto:',
      'tel:',
      'not a url',
    ];
    for (const bad of unsafeUrls) {
      expect(isSafeLinkUrl(bad)).toBe(false);
      expect(applyInlineFormat('link', 0, 4, 'createLink', bad)).toEqual({
        content: 'link',
        selStart: 0,
        selEnd: 4,
      });
    }
  });

  it('accepts valid CSS colors for backColor and rejects Tailwind classes or invalid strings', () => {
    const validColors = [
      '#fde68a',
      '#fff',
      '#11223344',
      'rgb(255, 230, 138)',
      'rgba(255, 230, 138, 0.5)',
      'rgb(255 230 138 / 50%)',
      'hsl(45, 93%, 47%)',
      'hsla(45deg, 93%, 47%, 0.4)',
      'hsl(45 93% 47% / 0.4)',
      'yellow',
      'rebeccapurple',
    ];

    for (const color of validColors) {
      expect(isValidCssColor(color)).toBe(true);
      expect(applyInlineFormat('hi there', 0, 2, 'backColor', color)).toEqual({
        content: `<mark style="background:${color}">hi</mark> there`,
        selStart: `<mark style="background:${color}">`.length,
        selEnd: `<mark style="background:${color}">`.length + 2,
      });
    }

    const invalidColors = [
      '',
      '   ',
      'bg-warning/20',
      'bg-muted',
      'bg-destructive/20',
      'text-red-500',
      'notacolor',
      '#gggggg',
      '#12345',
      'rgb(300, 0, 0)',
      'hsl(45, 150%, 50%)',
      'yellow; background:url(x)',
      'red" onclick="alert(1)',
      'expression(alert(1))',
      'url(https://evil.com)',
    ];

    for (const bad of invalidColors) {
      expect(isValidCssColor(bad)).toBe(false);
      expect(applyInlineFormat('hi there', 0, 2, 'backColor', bad)).toEqual({
        content: 'hi there',
        selStart: 0,
        selEnd: 2,
      });
    }
  });
});

describe('FloatingBubbleMenu with textarea selections', () => {
  const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

  const mount = async (node: React.ReactElement) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(node);
    });
    roots.push({ root, container });
    return container;
  };

  afterEach(async () => {
    vi.restoreAllMocks();
    while (roots.length > 0) {
      const entry = roots.pop()!;
      await act(async () => {
        entry.root.unmount();
      });
      entry.container.remove();
    }
  });

  it('opens on textarea selection, clamps inside viewport, omits trailing divider without onAskAI, and passes context without execCommand', async () => {
    const originalExecCommand = (document as unknown as Record<string, unknown>).execCommand;
    const execSpy = vi.fn();
    (document as unknown as Record<string, unknown>).execCommand = execSpy;

    const onFormat = vi.fn();
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });

    const container = await mount(
      React.createElement(
        'div',
        null,
        React.createElement(FloatingBubbleMenu, { onFormat }),
        React.createElement('textarea', {
          'data-block-id': 'block-42',
          defaultValue: 'Hello formatted world',
        })
      )
    );

    const textarea = container.querySelector('textarea')!;
    vi.spyOn(textarea, 'getBoundingClientRect').mockReturnValue({
      top: 120,
      bottom: 144,
      left: 350,
      right: 650,
      width: 300,
      height: 24,
      x: 350,
      y: 120,
      toJSON: () => ({}),
    });

    await act(async () => {
      textarea.focus();
      textarea.setSelectionRange(6, 15);
      document.dispatchEvent(new Event('mouseup', { bubbles: true }));
    });

    const toolbar = container.querySelector('[role="toolbar"]') as HTMLElement | null;
    expect(toolbar).not.toBeNull();
    // Viewport width 390 -> left must be clamped within viewport
    const leftPx = parseFloat(toolbar!.style.left);
    expect(leftPx).toBeGreaterThanOrEqual(8);
    expect(leftPx).toBeLessThanOrEqual(390 - 232);

    // No trailing divider and no Ask AI button when onAskAI is omitted
    expect(container.querySelector('[aria-label="Ask Space Agent AI"]')).toBeNull();
    expect(toolbar!.querySelectorAll('.w-px')).toHaveLength(0);

    const boldBtn = container.querySelector('[aria-label="Format bold text"]')!;
    await act(async () => {
      boldBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    expect(onFormat).toHaveBeenCalledWith('bold', undefined, {
      blockId: 'block-42',
      start: 6,
      end: 15,
    });
    expect(execSpy).not.toHaveBeenCalled();

    // Highlight color picker emits real CSS color, never Tailwind classes
    const highlighterBtn = container.querySelector('[aria-label="Choose highlight color"]')!;
    await act(async () => {
      highlighterBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    const yellowBtn = container.querySelector('[aria-label="Highlight with yellow color"]')!;
    await act(async () => {
      yellowBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    expect(onFormat).toHaveBeenCalledWith('backColor', '#fde68a', {
      blockId: 'block-42',
      start: 6,
      end: 15,
    });

    // Link prompt allowlist
    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('javascript:alert(1)');
    const linkBtn = container.querySelector('[aria-label="Insert link"]')!;
    await act(async () => {
      linkBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    expect(onFormat).toHaveBeenCalledTimes(2); // rejected unsafe link

    promptSpy.mockReturnValue('catnoted.com/docs');
    await act(async () => {
      linkBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    expect(onFormat).toHaveBeenCalledWith('createLink', 'https://catnoted.com/docs', {
      blockId: 'block-42',
      start: 6,
      end: 15,
    });

    // Collapse selection hides menu
    await act(async () => {
      textarea.setSelectionRange(0, 0);
      document.dispatchEvent(new Event('keyup', { bubbles: true }));
    });
    expect(container.querySelector('[role="toolbar"]')).toBeNull();

    (document as unknown as Record<string, unknown>).execCommand = originalExecCommand;
  });

  it('ignores textareas without data-block-id and shows Ask AI + divider when onAskAI provided', async () => {
    const onAskAI = vi.fn();
    const container = await mount(
      React.createElement(
        'div',
        null,
        React.createElement(FloatingBubbleMenu, { onAskAI }),
        React.createElement('textarea', {
          'data-testid': 'plain-ta',
          defaultValue: 'No block id',
        }),
        React.createElement('textarea', {
          'data-block-id': 'b-1',
          defaultValue: 'Editable block text',
        })
      )
    );

    const plainTa = container.querySelector('[data-testid="plain-ta"]') as HTMLTextAreaElement;
    await act(async () => {
      plainTa.focus();
      plainTa.setSelectionRange(0, 5);
      document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
    });
    expect(container.querySelector('[role="toolbar"]')).toBeNull();

    const blockTa = container.querySelector('[data-block-id="b-1"]') as HTMLTextAreaElement;
    await act(async () => {
      blockTa.focus();
      blockTa.setSelectionRange(9, 14);
      document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
    });

    const toolbar = container.querySelector('[role="toolbar"]')!;
    expect(toolbar).not.toBeNull();
    expect(toolbar.querySelectorAll('.w-px')).toHaveLength(1);

    const askBtn = container.querySelector('[aria-label="Ask Space Agent AI"]')!;
    await act(async () => {
      askBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    expect(onAskAI).toHaveBeenCalledWith('block');
  });
});

describe('TextBlock and HeadingBlock split, merge, data-block-id, and backspace cursor', () => {
  const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

  const mount = async (node: React.ReactElement) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(node);
    });
    roots.push({ root, container });
    return { root, container };
  };

  afterEach(async () => {
    while (roots.length > 0) {
      const entry = roots.pop()!;
      await act(async () => {
        entry.root.unmount();
      });
      entry.container.remove();
    }
  });

  it('TextBlock sets data-block-id, splits mid-text on Enter via onSplit, and calls onEnter at end', async () => {
    const onEnter = vi.fn();
    const onSplit = vi.fn();
    const { container } = await mount(
      React.createElement(TextBlock, {
        id: 'tb-1',
        content: 'Hello world',
        onChange: vi.fn(),
        onEnter,
        onSplit,
        onBackspace: vi.fn(),
        onSetType: vi.fn(),
        onAddWidget: vi.fn(),
      })
    );

    const textarea = container.querySelector('textarea')!;
    expect(textarea.getAttribute('data-block-id')).toBe('tb-1');

    await act(async () => {
      textarea.setSelectionRange(5, 5);
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(onSplit).toHaveBeenCalledWith('Hello', ' world');
    expect(onEnter).not.toHaveBeenCalled();

    await act(async () => {
      textarea.setSelectionRange(11, 11);
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it('TextBlock Backspace at offset 0 calls onBackspace or onMerge, and focusOnMount places cursor at end', async () => {
    const onBackspace = vi.fn();
    const onMerge = vi.fn();

    const { root, container } = await mount(
      React.createElement(TextBlock, {
        id: 'tb-2',
        content: 'Second line',
        onChange: vi.fn(),
        onEnter: vi.fn(),
        onBackspace,
        onSetType: vi.fn(),
        onAddWidget: vi.fn(),
        focusOnMount: false,
      })
    );

    const textarea = container.querySelector('textarea')!;
    // Mid-text backspace does not trigger block-level handlers
    await act(async () => {
      textarea.setSelectionRange(3, 3);
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
    });
    expect(onBackspace).not.toHaveBeenCalled();

    // Offset 0 without onMerge calls onBackspace even when non-empty
    await act(async () => {
      textarea.setSelectionRange(0, 0);
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
    });
    expect(onBackspace).toHaveBeenCalledTimes(1);

    // Re-render with onMerge and focusOnMount=true -> cursor placed at end
    await act(async () => {
      root.render(
        React.createElement(TextBlock, {
          id: 'tb-2',
          content: 'Second line',
          onChange: vi.fn(),
          onEnter: vi.fn(),
          onBackspace,
          onMerge,
          onSetType: vi.fn(),
          onAddWidget: vi.fn(),
          focusOnMount: true,
        })
      );
    });
    expect(textarea.selectionStart).toBe('Second line'.length);
    expect(textarea.selectionEnd).toBe('Second line'.length);

    await act(async () => {
      textarea.setSelectionRange(0, 0);
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
    });
    expect(onMerge).toHaveBeenCalledWith('Second line');
  });

  it('HeadingBlock sets data-block-id, supports onSplit, onMerge/onBackspace at offset 0, and end cursor on focus', async () => {
    const onEnter = vi.fn();
    const onSplit = vi.fn();
    const onBackspace = vi.fn();
    const onMerge = vi.fn();

    const { root, container } = await mount(
      React.createElement(HeadingBlock, {
        id: 'hb-1',
        level: 2,
        content: 'Title Rest',
        onChange: vi.fn(),
        onEnter,
        onSplit,
        onBackspace,
        onMerge,
        focusOnMount: false,
      })
    );

    const textarea = container.querySelector('textarea')!;
    expect(textarea.getAttribute('data-block-id')).toBe('hb-1');

    await act(async () => {
      textarea.setSelectionRange(5, 5);
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(onSplit).toHaveBeenCalledWith('Title', ' Rest');

    await act(async () => {
      textarea.setSelectionRange(0, 0);
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
    });
    expect(onMerge).toHaveBeenCalledWith('Title Rest');

    await act(async () => {
      root.render(
        React.createElement(HeadingBlock, {
          id: 'hb-1',
          level: 2,
          content: 'Title Rest',
          onChange: vi.fn(),
          onEnter,
          onSplit,
          onBackspace,
          focusOnMount: true,
        })
      );
    });
    expect(textarea.selectionStart).toBe('Title Rest'.length);
    expect(textarea.selectionEnd).toBe('Title Rest'.length);
  });

  it('FloatingBubbleMenu handles italic/underline/strikeThrough/code, single-fire mousedown+click, and top viewport clamping', async () => {
    const onFormat = vi.fn();
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 768, configurable: true });

    const { container } = await mount(
      React.createElement(
        'div',
        null,
        React.createElement(FloatingBubbleMenu, { onFormat }),
        React.createElement('textarea', {
          'data-block-id': 'b-top',
          defaultValue: 'Top edge text',
        })
      )
    );

    const textarea = container.querySelector('textarea')!;
    vi.spyOn(textarea, 'getBoundingClientRect').mockReturnValue({
      top: 4,
      bottom: 28,
      left: 100,
      right: 400,
      width: 300,
      height: 24,
      x: 100,
      y: 4,
      toJSON: () => ({}),
    });

    await act(async () => {
      textarea.focus();
      textarea.setSelectionRange(0, 3);
      document.dispatchEvent(new Event('mouseup', { bubbles: true }));
    });

    const toolbar = container.querySelector('[role="toolbar"]') as HTMLElement;
    expect(parseFloat(toolbar.style.top)).toBeGreaterThanOrEqual(8);

    const italicBtn = container.querySelector('[aria-label="Format italic text"]') as HTMLButtonElement;
    // Simulate real click sequence: mousedown followed immediately by click -> fires once
    await act(async () => {
      italicBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      italicBtn.click();
    });
    expect(onFormat).toHaveBeenCalledTimes(1);
    expect(onFormat).toHaveBeenLastCalledWith('italic', undefined, {
      blockId: 'b-top',
      start: 0,
      end: 3,
    });

    // Direct click without mousedown also fires once
    const codeBtn = container.querySelector('[aria-label="Format as inline code"]') as HTMLButtonElement;
    await act(async () => {
      codeBtn.click();
    });
    expect(onFormat).toHaveBeenCalledTimes(2);
    expect(onFormat).toHaveBeenLastCalledWith('code', undefined, {
      blockId: 'b-top',
      start: 0,
      end: 3,
    });

    const underlineBtn = container.querySelector('[aria-label="Format underline text"]') as HTMLButtonElement;
    await act(async () => {
      underlineBtn.click();
    });
    expect(onFormat).toHaveBeenLastCalledWith('underline', undefined, {
      blockId: 'b-top',
      start: 0,
      end: 3,
    });

    const strikeBtn = container.querySelector('[aria-label="Format strikethrough text"]') as HTMLButtonElement;
    await act(async () => {
      strikeBtn.click();
    });
    expect(onFormat).toHaveBeenLastCalledWith('strikeThrough', undefined, {
      blockId: 'b-top',
      start: 0,
      end: 3,
    });
  });

  it('TextBlock respects focusPosition start and numeric offsets', async () => {
    const { root, container } = await mount(
      React.createElement(TextBlock, {
        id: 'tb-pos',
        content: 'AlphaBeta',
        onChange: vi.fn(),
        onEnter: vi.fn(),
        onBackspace: vi.fn(),
        onSetType: vi.fn(),
        onAddWidget: vi.fn(),
        focusOnMount: true,
        focusPosition: 'start',
      })
    );
    const textarea = container.querySelector('textarea')!;
    expect(textarea.selectionStart).toBe(0);
    expect(textarea.selectionEnd).toBe(0);

    await act(async () => {
      root.render(
        React.createElement(TextBlock, {
          id: 'tb-pos',
          content: 'AlphaBeta',
          onChange: vi.fn(),
          onEnter: vi.fn(),
          onBackspace: vi.fn(),
          onSetType: vi.fn(),
          onAddWidget: vi.fn(),
          focusOnMount: true,
          focusPosition: 5,
        })
      );
    });
    expect(textarea.selectionStart).toBe(5);
    expect(textarea.selectionEnd).toBe(5);
  });

  it('opens SlashCommandMenu after leading whitespace and strips trigger cleanly in TextBlock and HeadingBlock', async () => {
    const setNativeValue = (el: HTMLTextAreaElement, value: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      if (setter) setter.call(el, value);
      else el.value = value;
    };

    const onTextSetType = vi.fn();
    const TextWrapper = () => {
      const [val, setVal] = React.useState('');
      return React.createElement(TextBlock, {
        id: 'tb-slash-ws',
        content: val,
        onChange: setVal,
        onEnter: vi.fn(),
        onBackspace: vi.fn(),
        onSetType: onTextSetType,
        onAddWidget: vi.fn(),
      });
    };

    const { container: textContainer } = await mount(React.createElement(TextWrapper));
    const textTa = textContainer.querySelector('textarea')!;
    await act(async () => {
      setNativeValue(textTa, '   /h1 hello');
      textTa.setSelectionRange(6, 6);
      textTa.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const textMenuBtn = document.body.querySelector('button[data-index="0"]');
    expect(textMenuBtn).not.toBeNull();
    await act(async () => {
      textMenuBtn?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(textTa.value).toBe('hello');
    expect(onTextSetType).toHaveBeenCalledWith('heading', { level: 1 });

    const onHeadingSetType = vi.fn();
    const HeadingWrapper = () => {
      const [val, setVal] = React.useState('');
      return React.createElement(HeadingBlock, {
        id: 'hb-slash-ws',
        level: 2,
        content: val,
        onChange: setVal,
        onEnter: vi.fn(),
        onBackspace: vi.fn(),
        onSetType: onHeadingSetType,
      });
    };

    const { container: headingContainer } = await mount(React.createElement(HeadingWrapper));
    const headingTa = headingContainer.querySelector('textarea')!;
    await act(async () => {
      setNativeValue(headingTa, '  /code snippet');
      headingTa.setSelectionRange(7, 7);
      headingTa.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const headingMenuBtn = document.body.querySelector('button[data-index="0"]');
    expect(headingMenuBtn).not.toBeNull();
    await act(async () => {
      headingMenuBtn?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(headingTa.value).toBe('snippet');
    expect(onHeadingSetType).toHaveBeenCalledWith('code', { language: 'javascript' });
  });
});
