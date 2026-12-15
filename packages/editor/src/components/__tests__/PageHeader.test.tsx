import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { PageHeader } from '../PageHeader.js';

describe('PageHeader Component Tests', () => {
  it('renders title, metadata, and handles title change', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const onTitleChange = vi.fn();
    const onIconChange = vi.fn();
    const onCoverChange = vi.fn();

    await act(async () => {
      const root = createRoot(container);
      root.render(
        <PageHeader
          title="AFFiNE Title"
          onTitleChange={onTitleChange}
          onIconChange={onIconChange}
          onCoverChange={onCoverChange}
          wordCount={150}
          blocksCount={5}
          createdAt={1620000000000}
        />
      );
    });

    const input = container.querySelector('input[type="text"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('AFFiNE Title');

    // Trigger title change
    await act(async () => {
      input.value = 'New Title';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Check metadata text elements exist (Words, Read, Blocks, Created)
    const textContent = container.textContent || '';
    expect(textContent).toContain('Words');
    expect(textContent).toContain('150');
    expect(textContent).toContain('Read');
    expect(textContent).toContain('1 min');
    expect(textContent).toContain('Blocks');
    expect(textContent).toContain('5');
    expect(textContent).toContain('Created');

    document.body.removeChild(container);
  });

  it('toggles cover picker and icon picker when no icon/cover is provided', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    await act(async () => {
      const root = createRoot(container);
      root.render(
        <PageHeader
          title="Testing Pickers"
          onTitleChange={vi.fn()}
          onIconChange={vi.fn()}
          onCoverChange={vi.fn()}
        />
      );
    });

    // Find the Add icon and Add cover buttons
    const buttons = Array.from(container.querySelectorAll('button'));
    const addIconBtn = buttons.find(b => b.textContent?.includes('Add icon'));
    const addCoverBtn = buttons.find(b => b.textContent?.includes('Add cover'));

    expect(addIconBtn).toBeDefined();
    expect(addCoverBtn).toBeDefined();

    // Click Add Icon
    await act(async () => {
      addIconBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // Verify emoji picker dropdown appears
    const emojiDropdownHeader = document.body.textContent || '';
    expect(emojiDropdownHeader).toContain('Choose Icon or Emoji');

    // Click Add Cover
    await act(async () => {
      addCoverBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // Verify cover picker dropdown appears
    const coverDropdownHeader = document.body.textContent || '';
    expect(coverDropdownHeader).toContain('Page Cover Settings');

    document.body.removeChild(container);
  });

  it('supports collapsible page info block toggling', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const onInfoExpandedChange = vi.fn();

    let root: any;
    await act(async () => {
      root = createRoot(container);
      root.render(
        <PageHeader
          title="Collapsible Testing"
          onTitleChange={vi.fn()}
          onIconChange={vi.fn()}
          onCoverChange={vi.fn()}
          isInfoExpanded={true}
          onInfoExpandedChange={onInfoExpandedChange}
          wordCount={120}
          blocksCount={4}
          createdAt={1620000000000}
        />
      );
    });

    // Verify metadata block is visible
    let textContent = container.textContent || '';
    expect(textContent).toContain('Words');
    expect(textContent).toContain('120');

    // Find "Hide info" or "Page info" button
    const buttons = Array.from(container.querySelectorAll('button'));
    const toggleInfoBtn = buttons.find(b => b.textContent?.includes('Hide info') || b.textContent?.includes('Page info'));
    expect(toggleInfoBtn).toBeDefined();

    // Click toggle info button
    await act(async () => {
      toggleInfoBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // Verify the callback onInfoExpandedChange was called with false
    expect(onInfoExpandedChange).toHaveBeenCalledWith(false);

    // Re-render with isInfoExpanded={false} on same container using same root
    await act(async () => {
      root.render(
        <PageHeader
          title="Collapsible Testing"
          onTitleChange={vi.fn()}
          onIconChange={vi.fn()}
          onCoverChange={vi.fn()}
          isInfoExpanded={false}
          onInfoExpandedChange={onInfoExpandedChange}
          wordCount={120}
          blocksCount={4}
          createdAt={1620000000000}
        />
      );
    });

    // Verify metadata block is hidden
    textContent = container.textContent || '';
    expect(textContent).not.toContain('Words');
    expect(textContent).not.toContain('120');

    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('commits title changes on Enter or blur only and reverts on Escape', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onTitleChange = vi.fn();
    let root: ReturnType<typeof createRoot> | null = null;

    const setInputValue = (el: HTMLInputElement, value: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(el, value);
    };

    try {
      await act(async () => {
        root = createRoot(container);
        root.render(
          <PageHeader
            title="Initial Title"
            onTitleChange={onTitleChange}
            onIconChange={vi.fn()}
            onCoverChange={vi.fn()}
          />
        );
      });

      const input = container.querySelector('input[type="text"]') as HTMLInputElement;
      expect(input.value).toBe('Initial Title');

      // Typing does not immediately call onTitleChange
      await act(async () => {
        setInputValue(input, 'Drafting');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      expect(input.value).toBe('Drafting');
      expect(onTitleChange).not.toHaveBeenCalled();

      // Escape reverts to original title without committing
      await act(async () => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      });
      expect(input.value).toBe('Initial Title');
      expect(onTitleChange).not.toHaveBeenCalled();

      // Type again and commit on Enter
      await act(async () => {
        setInputValue(input, 'Committed Enter');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await act(async () => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      });
      expect(onTitleChange).toHaveBeenCalledTimes(1);
      expect(onTitleChange).toHaveBeenCalledWith('Committed Enter');

      // Type again and commit on blur
      await act(async () => {
        input.focus();
        setInputValue(input, 'Committed Blur');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      expect(onTitleChange).toHaveBeenCalledTimes(1);
      await act(async () => {
        input.blur();
      });
      expect(onTitleChange).toHaveBeenCalledTimes(2);
      expect(onTitleChange).toHaveBeenLastCalledWith('Committed Blur');
    } finally {
      await act(async () => {
        root?.unmount();
      });
      document.body.removeChild(container);
    }
  });

  it('renders cover picker outside overflow-hidden banner anchored right-0, keeps touch actions visible, and validates cover URL inline', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const onCoverChange = vi.fn();
    let root: ReturnType<typeof createRoot> | null = null;

    try {
      await act(async () => {
        root = createRoot(container);
        root.render(
          <PageHeader
            title="With Cover"
            coverUrl="https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe"
            onTitleChange={vi.fn()}
            onIconChange={vi.fn()}
            onCoverChange={onCoverChange}
          />
        );
      });

      const changeCoverBtn = container.querySelector('button[aria-label="Change cover image"]') as HTMLButtonElement | null;
      expect(changeCoverBtn).not.toBeNull();
      const overlayBar = changeCoverBtn?.parentElement;
      expect(overlayBar?.className).toContain('opacity-100');
      expect(overlayBar?.className).toContain('md:opacity-0');

      await act(async () => {
        changeCoverBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      const urlInput = container.querySelector('input[aria-label="Custom cover image URL"]') as HTMLInputElement | null;
      expect(urlInput).not.toBeNull();

      // Dropdown must NOT be inside an overflow-hidden ancestor, and must be anchored right-0
      const dropdown = urlInput?.closest('.right-0') as HTMLElement | null;
      expect(dropdown).not.toBeNull();
      expect(urlInput?.closest('.overflow-hidden')).toBeNull();

      // Invalid cover URL shows inline error instead of alert()
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      await act(async () => {
        if (urlInput) {
          setter?.call(urlInput, 'javascript:alert(1)');
          urlInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      const saveUrlBtn = container.querySelector('button[aria-label="Save custom cover URL"]') as HTMLButtonElement | null;
      await act(async () => {
        saveUrlBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(alertSpy).not.toHaveBeenCalled();
      expect(onCoverChange).not.toHaveBeenCalled();
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('Invalid URL format');
    } finally {
      alertSpy.mockRestore();
      await act(async () => {
        root?.unmount();
      });
      document.body.removeChild(container);
    }
  });
});
