import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { buildSlashCommands, SlashCommand, SlashCommandMenu } from '../SlashCommandMenu.js';

describe('Blackbox Test: SlashCommandMenu Filtering & Trigger Specifications', () => {
  const onSetType = vi.fn();
  const onAddWidget = vi.fn();
  const onClose = vi.fn();

  const commands: SlashCommand[] = buildSlashCommands({
    onSetType,
    onAddWidget,
    onClose,
  });

  it('should include all standard block type commands in the default palette', () => {
    const ids = commands.map((c: SlashCommand) => c.id);
    expect(ids).toContain('text');
    expect(ids).toContain('heading1');
    expect(ids).toContain('heading2');
    expect(ids).toContain('heading3');
    expect(ids).toContain('bullet');
    expect(ids).toContain('ordered');
    expect(ids).toContain('todo');
    expect(ids).toContain('quote');
    expect(ids).toContain('code');
    expect(ids).toContain('divider');
    expect(ids).toContain('widget');
  });

  it('blackbox filter test: empty query should render all commands in SlashCommandMenu', async () => {
    // vitest environment is happy-dom
    const container = document.createElement('div');
    document.body.appendChild(container);

    await act(async () => {
      const root = createRoot(container);
      root.render(
        <SlashCommandMenu
          query=""
          position={{ top: 0, left: 0 }}
          onClose={vi.fn()}
          commands={commands}
        />
      );
    });

    const buttons = container.querySelectorAll('button');
    expect(buttons.length).toBe(commands.length);

    document.body.removeChild(container);
  });


  it('blackbox filter test: querying "h1" or "title" should match Heading 1 command', () => {
    const query = 'h1';
    const filtered = commands.filter((cmd: SlashCommand) => {
      const q = query.toLowerCase();
      return (
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.keywords.some((k: string) => k.toLowerCase().includes(q))
      );
    });

    expect(filtered.some((c: SlashCommand) => c.id === 'heading1')).toBe(true);
  });

  it('blackbox filter test: querying "agent" or "interactive" should match AI Widget command', () => {
    const query = 'interactive';
    const filtered = commands.filter((cmd: SlashCommand) => {
      const q = query.toLowerCase();
      return (
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.keywords.some((k: string) => k.toLowerCase().includes(q))
      );
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('widget');
  });

  it('blackbox action test: executing Heading 1 action calls onSetType with heading level 1 and closes menu', () => {
    onSetType.mockClear();
    onClose.mockClear();

    const h1Cmd = commands.find((c: SlashCommand) => c.id === 'heading1');
    expect(h1Cmd).toBeDefined();

    h1Cmd?.action();

    expect(onSetType).toHaveBeenCalledWith('heading', { level: 1 });
    expect(onClose).toHaveBeenCalled();
  });

  it('blackbox action test: executing AI Widget action triggers onAddWidget callback', () => {
    onAddWidget.mockClear();
    onClose.mockClear();

    const widgetCmd = commands.find((c: SlashCommand) => c.id === 'widget');
    expect(widgetCmd).toBeDefined();

    widgetCmd?.action();

    expect(onAddWidget).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('clamps menu position inside the viewport for out-of-bounds coordinates', async () => {
    const origWidth = window.innerWidth;
    const origHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 360, configurable: true });

    const container = document.createElement('div');
    document.body.appendChild(container);
    let root: ReturnType<typeof createRoot> | null = null;

    try {
      await act(async () => {
        root = createRoot(container);
        root.render(
          <SlashCommandMenu
            query=""
            position={{ top: 500, left: 450 }}
            onClose={vi.fn()}
            commands={commands}
          />
        );
      });

      const menu = container.querySelector('.fixed') as HTMLElement | null;
      expect(menu).not.toBeNull();
      const top = parseFloat(menu?.style.top || '0');
      const left = parseFloat(menu?.style.left || '0');
      expect(left).toBeLessThanOrEqual(400 - 288 - 8);
      expect(left).toBeGreaterThanOrEqual(8);
      expect(top).toBeGreaterThanOrEqual(8);
      expect(top).toBeLessThanOrEqual(360 - 8);

      await act(async () => {
        root?.render(
          <SlashCommandMenu
            query=""
            position={{ top: -40, left: -30 }}
            onClose={vi.fn()}
            commands={commands}
          />
        );
      });

      expect(parseFloat(menu?.style.top || '0')).toBeGreaterThanOrEqual(8);
      expect(parseFloat(menu?.style.left || '0')).toBeGreaterThanOrEqual(8);
    } finally {
      await act(async () => {
        root?.unmount();
      });
      document.body.removeChild(container);
      Object.defineProperty(window, 'innerWidth', { value: origWidth, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origHeight, configurable: true });
    }
  });

  it('fires command action only once when clicked (mousedown + click sequence)', async () => {
    const actionSpy = vi.fn();
    const localCommands: SlashCommand[] = [
      {
        id: 'text',
        label: 'Text',
        description: 'Plain paragraph',
        icon: <span>T</span>,
        keywords: ['text'],
        action: actionSpy,
      },
    ];

    const container = document.createElement('div');
    document.body.appendChild(container);
    let root: ReturnType<typeof createRoot> | null = null;

    try {
      await act(async () => {
        root = createRoot(container);
        root.render(
          <SlashCommandMenu
            query=""
            position={{ top: 20, left: 20 }}
            onClose={vi.fn()}
            commands={localCommands}
          />
        );
      });

      const itemBtn = container.querySelector('button[data-index="0"]') as HTMLButtonElement | null;
      expect(itemBtn).not.toBeNull();

      await act(async () => {
        itemBtn?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        itemBtn?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        itemBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      });

      expect(actionSpy).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        root?.unmount();
      });
      document.body.removeChild(container);
    }
  });
});
