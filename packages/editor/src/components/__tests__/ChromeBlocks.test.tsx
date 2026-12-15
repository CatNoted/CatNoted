import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { CalloutBlock } from '../CalloutBlock.js';
import { ImageBlock } from '../ImageBlock.js';
import { BookmarkBlock } from '../BookmarkBlock.js';
import { WidgetBlockPlaceholder } from '../WidgetBlockPlaceholder.js';

const setInputValue = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
};

describe('CalloutBlock', () => {
  const variants = ['accent', 'emerald', 'amber', 'rose', 'sky', 'purple'] as const;

  it('renders distinct semantic tinted backgrounds for all 6 variants without bg-muted', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const bgClasses = new Set<string>();

    try {
      for (const variant of variants) {
        await act(async () => {
          root.render(
            <CalloutBlock
              id={`callout-${variant}`}
              content="Note"
              bg={variant}
              onChange={vi.fn()}
              onUpdateProps={vi.fn()}
              onEnter={vi.fn()}
              onBackspace={vi.fn()}
              onFocus={vi.fn()}
            />
          );
        });

        const wrapper = container.firstElementChild as HTMLElement | null;
        expect(wrapper).not.toBeNull();
        const cls = wrapper?.className || '';
        expect(cls).not.toContain('bg-muted');
        const bgToken = cls.split(/\s+/).find((c) => c.startsWith('bg-'));
        expect(bgToken).toBeDefined();
        if (bgToken) bgClasses.add(bgToken);
      }

      expect(bgClasses.size).toBe(6);
    } finally {
      await act(async () => {
        root.unmount();
      });
      document.body.removeChild(container);
    }
  });

  it('uses separate refs so icon picker and color picker close independently on outside click', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <CalloutBlock
            id="callout-1"
            content="Hello"
            onChange={vi.fn()}
            onUpdateProps={vi.fn()}
            onEnter={vi.fn()}
            onBackspace={vi.fn()}
            onFocus={vi.fn()}
          />
        );
      });

      const iconBtn = container.querySelector('button[aria-label="Change callout icon"]') as HTMLButtonElement;
      const colorBtn = container.querySelector('button[aria-label="Change highlight color"]') as HTMLButtonElement;

      // Open icon picker
      await act(async () => {
        iconBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(container.querySelector('[aria-label="Callout icons"]')).not.toBeNull();
      expect(container.querySelector('[aria-label="Callout colors"]')).toBeNull();

      // Click icon button again -> closes cleanly
      await act(async () => {
        iconBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        iconBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(container.querySelector('[aria-label="Callout icons"]')).toBeNull();

      // Open color picker
      await act(async () => {
        colorBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(container.querySelector('[aria-label="Callout colors"]')).not.toBeNull();

      // Click outside -> closes color picker
      await act(async () => {
        document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      });
      expect(container.querySelector('[aria-label="Callout colors"]')).toBeNull();
    } finally {
      await act(async () => {
        root.unmount();
      });
      document.body.removeChild(container);
    }
  });
});

describe('ImageBlock', () => {
  it('shows inline error instead of alert() for invalid URLs and allows re-editing URL after save', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const onUpdateProps = vi.fn();

    try {
      await act(async () => {
        root.render(
          <ImageBlock
            id="img-1"
            url=""
            onUpdateProps={onUpdateProps}
            onDelete={vi.fn()}
          />
        );
      });

      const input = container.querySelector('input[aria-label="Image URL"]') as HTMLInputElement;
      await act(async () => {
        setInputValue(input, 'javascript:alert(1)');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });

      const insertBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Insert Image')
      ) as HTMLButtonElement;
      await act(async () => {
        insertBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(alertSpy).not.toHaveBeenCalled();
      expect(onUpdateProps).not.toHaveBeenCalled();
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('Invalid URL format');

      // Render saved image and test Edit URL button
      await act(async () => {
        root.render(
          <ImageBlock
            id="img-1"
            url="https://example.com/cat.png"
            onUpdateProps={onUpdateProps}
            onDelete={vi.fn()}
          />
        );
      });

      expect(container.querySelector('img')?.getAttribute('src')).toBe('https://example.com/cat.png');
      const editBtn = container.querySelector('button[aria-label="Edit image URL"]') as HTMLButtonElement;
      expect(editBtn).not.toBeNull();

      await act(async () => {
        editBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      const editInput = container.querySelector('input[aria-label="Image URL"]') as HTMLInputElement;
      expect(editInput.value).toBe('https://example.com/cat.png');

      await act(async () => {
        setInputValue(editInput, 'https://example.com/new-cat.png');
        editInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.trim() === 'Save'
      ) as HTMLButtonElement;
      await act(async () => {
        saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(onUpdateProps).toHaveBeenCalledWith({ url: 'https://example.com/new-cat.png' });
    } finally {
      alertSpy.mockRestore();
      await act(async () => {
        root.unmount();
      });
      document.body.removeChild(container);
    }
  });
});

describe('BookmarkBlock', () => {
  it('shows inline error instead of alert(), avoids google.com/s2/favicons, renders Link icon, and allows re-editing URL', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const onUpdateProps = vi.fn();

    try {
      await act(async () => {
        root.render(
          <BookmarkBlock
            id="bm-1"
            bookmarkUrl=""
            onUpdateProps={onUpdateProps}
            onDelete={vi.fn()}
          />
        );
      });

      const input = container.querySelector('input[aria-label="Web link URL"]') as HTMLInputElement;
      await act(async () => {
        setInputValue(input, 'javascript:alert(1)');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const createBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Create Bookmark')
      ) as HTMLButtonElement;
      await act(async () => {
        createBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(alertSpy).not.toHaveBeenCalled();
      expect(onUpdateProps).not.toHaveBeenCalled();
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('Invalid URL format');

      // Save valid URL
      await act(async () => {
        setInputValue(input, 'github.com');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await act(async () => {
        createBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(onUpdateProps).toHaveBeenCalledTimes(1);
      const savedPayload = onUpdateProps.mock.calls[0][0];
      expect(savedPayload.bookmarkUrl).toBe('https://github.com');
      expect(savedPayload.bookmarkFavicon || '').not.toContain('google.com/s2/favicons');

      // Render saved bookmark (even if legacy bookmarkFavicon exists) -> must not render external google favicon img
      await act(async () => {
        root.render(
          <BookmarkBlock
            id="bm-1"
            bookmarkUrl="https://github.com"
            bookmarkTitle="github.com"
            bookmarkDescription="Web resource bookmark from github.com"
            bookmarkFavicon="https://www.google.com/s2/favicons?domain=github.com&sz=64"
            onUpdateProps={onUpdateProps}
            onDelete={vi.fn()}
          />
        );
      });

      expect(container.querySelector('img')).toBeNull();
      const editBtn = container.querySelector('button[aria-label="Edit bookmark URL"]') as HTMLButtonElement;
      expect(editBtn).not.toBeNull();

      await act(async () => {
        editBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      const editInput = container.querySelector('input[aria-label="Web link URL"]') as HTMLInputElement;
      expect(editInput.value).toBe('https://github.com');
    } finally {
      alertSpy.mockRestore();
      await act(async () => {
        root.unmount();
      });
      document.body.removeChild(container);
    }
  });
});

describe('WidgetBlockPlaceholder', () => {
  it('supports edit/configure UI with prompt and HTML srcDoc textareas and calls optional onUpdateProps', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onUpdateProps = vi.fn();

    try {
      await act(async () => {
        root.render(
          <WidgetBlockPlaceholder
            id="w-1"
            properties={{ widgetId: 'widget-abc' }}
            onDelete={vi.fn()}
            onUpdateProps={onUpdateProps}
          />
        );
      });

      const configBtn = container.querySelector('button[aria-label="Configure widget"]') as HTMLButtonElement;
      expect(configBtn).not.toBeNull();

      await act(async () => {
        configBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      const promptTextarea = container.querySelector('textarea[aria-label="Widget prompt"]') as HTMLTextAreaElement;
      const srcDocTextarea = container.querySelector('textarea[aria-label="Widget HTML srcDoc"]') as HTMLTextAreaElement;
      expect(promptTextarea).not.toBeNull();
      expect(srcDocTextarea).not.toBeNull();

      // Empty save shows inline error
      const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Save Widget')
      ) as HTMLButtonElement;
      await act(async () => {
        saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(container.querySelector('[role="alert"]')).not.toBeNull();
      expect(onUpdateProps).not.toHaveBeenCalled();

      // Fill prompt and srcDoc and save
      await act(async () => {
        setInputValue(promptTextarea, 'Build a counter');
        promptTextarea.dispatchEvent(new Event('input', { bubbles: true }));
        setInputValue(srcDocTextarea, '<div>Counter</div>');
        srcDocTextarea.dispatchEvent(new Event('input', { bubbles: true }));
      });

      await act(async () => {
        saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(onUpdateProps).toHaveBeenCalledWith({
        prompt: 'Build a counter',
        srcDoc: '<div>Counter</div>',
      });
    } finally {
      await act(async () => {
        root.unmount();
      });
      document.body.removeChild(container);
    }
  });

  it('works cleanly when optional onUpdateProps is omitted', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <WidgetBlockPlaceholder
            id="w-2"
            properties={{ widgetId: 'widget-xyz', prompt: 'Saved prompt' }}
            onDelete={vi.fn()}
          />
        );
      });

      expect(container.textContent).toContain('Saved prompt');
    } finally {
      await act(async () => {
        root.unmount();
      });
      document.body.removeChild(container);
    }
  });
});
