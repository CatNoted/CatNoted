import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react';
import { BlockNode } from '@catnoted/shared';
import { DocumentEditor } from '../DocumentEditor.js';
import { BlockRow } from '../BlockRow.js';
import { ydoc, yblocks, ypages, undoManager, useDocumentStore } from '../../store.js';

const setTextareaValueAndRange = (
  el: HTMLTextAreaElement,
  value: string,
  selStart: number,
  selEnd: number = selStart
) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  setter?.call(el, value);
  el.setSelectionRange(selStart, selEnd);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

const setInputValue = (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('DocumentEditor and BlockRow Integration Tests', () => {
  beforeEach(() => {
    ydoc.transact(() => {
      yblocks.delete(0, yblocks.length);
      ypages.clear();
    });
    undoManager.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders all 19 slash-command block types, emits id={block.id}, and passes theme to SandboxFrame', async () => {
    const allTypeBlocks: BlockNode[] = [
      { id: 'b-h1', type: 'heading', content: 'H1 Title', properties: { level: 1 }, parentId: 'page-all' },
      { id: 'b-h2', type: 'heading', content: 'H2 Sub', properties: { level: 2 }, parentId: 'page-all' },
      { id: 'b-h3', type: 'heading', content: 'H3 Sub', properties: { level: 3 }, parentId: 'page-all' },
      { id: 'b-text', type: 'text', content: 'Paragraph block', parentId: 'page-all' },
      { id: 'b-callout', type: 'callout', content: 'Heads up', properties: { calloutIcon: '⚠️', calloutBg: 'amber' }, parentId: 'page-all' },
      { id: 'b-toggle', type: 'toggle', content: 'Toggle title', properties: { expanded: true, childItems: ['Nested child A'] }, parentId: 'page-all' },
      { id: 'b-bullet', type: 'bullet', content: 'Bullet item', parentId: 'page-all' },
      { id: 'b-ord-1', type: 'ordered', content: 'Ordered one', parentId: 'page-all' },
      { id: 'b-todo', type: 'todo', content: 'Task item', properties: { checked: false }, parentId: 'page-all' },
      { id: 'b-quote', type: 'quote', content: 'Quoted line', parentId: 'page-all' },
      { id: 'b-code', type: 'code', content: 'const x = 1;', properties: { language: 'typescript' }, parentId: 'page-all' },
      { id: 'b-math', type: 'math', content: '\\frac{1}{2}', parentId: 'page-all' },
      { id: 'b-table', type: 'table', content: '', properties: { rows: [['Col A', 'Col B'], ['Val 1', 'Val 2']] }, parentId: 'page-all' },
      { id: 'b-kanban', type: 'kanban', content: 'Sprint', properties: { kanbanTitle: 'Sprint', columns: [{ id: 'c1', title: 'Todo', cards: [{ id: 'k1', title: 'Ship' }] }] }, parentId: 'page-all' },
      { id: 'b-bookmark', type: 'bookmark', content: '', properties: { bookmarkUrl: 'https://catnoted.com', bookmarkTitle: 'CatNoted' }, parentId: 'page-all' },
      { id: 'b-embed', type: 'embed', content: '', properties: { refPageId: 'page-ref' }, parentId: 'page-all' },
      { id: 'b-image', type: 'image', content: '', properties: { url: 'https://example.com/cat.png', caption: 'Cat photo' }, parentId: 'page-all' },
      { id: 'b-divider', type: 'divider', content: '', parentId: 'page-all' },
      { id: 'b-widget-standby', type: 'widget', content: '', properties: { widgetId: 'w-standby' }, parentId: 'page-all' },
      { id: 'b-widget-live', type: 'widget', content: '', properties: { widgetId: 'w-live', srcDoc: '<div>Live Widget</div>' }, parentId: 'page-all' },
    ];

    ydoc.transact(() => {
      ypages.set('page-all', { id: 'page-all', title: 'All Blocks', createdAt: Date.now() });
      ypages.set('page-ref', { id: 'page-ref', title: 'Referenced Page', createdAt: Date.now() });
      yblocks.insert(0, [
        ...allTypeBlocks,
        { id: 'ref-b1', type: 'text', content: 'Embedded body text', parentId: 'page-ref' },
      ]);
    });

    const { container, rerender } = render(
      <DocumentEditor activePage="page-all" theme="light" />
    );

    // Every BlockRow wrapper has id={block.id}
    for (const blk of allTypeBlocks) {
      const row = document.getElementById(blk.id);
      expect(row).not.toBeNull();
    }

    // Spot-check all rich components rendered
    expect(screen.getByDisplayValue('Heads up')).toBeTruthy(); // CalloutBlock
    expect(screen.getByDisplayValue('Nested child A')).toBeTruthy(); // ToggleBlock childItems
    expect(screen.getByDisplayValue('const x = 1;')).toBeTruthy(); // CodeBlock
    expect(container.querySelector('.katex-display')).not.toBeNull(); // MathBlock KaTeX
    expect(screen.getByDisplayValue('Col A')).toBeTruthy(); // TableBlock
    expect(screen.getByDisplayValue('Sprint')).toBeTruthy(); // KanbanBlock
    expect(screen.getByText('CatNoted')).toBeTruthy(); // BookmarkBlock
    expect(screen.getByText('Embedded body text')).toBeTruthy(); // EmbedBlock
    expect(container.querySelector('img[src="https://example.com/cat.png"]')).not.toBeNull(); // ImageBlock
    expect(container.querySelector('hr')).not.toBeNull(); // Divider
    expect(screen.getByText('Widget Sandbox Standby')).toBeTruthy(); // WidgetBlockPlaceholder

    // SandboxFrame receives explicit theme="light"
    const iframeLight = container.querySelector('iframe');
    expect(iframeLight).not.toBeNull();
    expect(iframeLight?.getAttribute('srcDoc')).toContain('<html class="light">');

    // Re-render with theme="dark" -> SandboxFrame updates to dark
    rerender(<DocumentEditor activePage="page-all" theme="dark" />);
    const iframeDark = container.querySelector('iframe');
    expect(iframeDark?.getAttribute('srcDoc')).toContain('<html class="dark">');

    // WidgetBlockPlaceholder onUpdateProps persists configuration to Yjs
    fireEvent.click(screen.getByRole('button', { name: 'Configure widget' }));
    const promptArea = screen.getByLabelText('Widget prompt') as HTMLTextAreaElement;
    await act(async () => {
      setTextareaValueAndRange(promptArea, 'Timer widget', 12);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Widget' }));

    const savedStandby = yblocks.toArray().find((b) => b.id === 'b-widget-standby');
    expect(savedStandby?.properties?.prompt).toBe('Timer widget');
  });

  it('computes contiguous ordered-list numbering resetting across non-ordered blocks', () => {
    ydoc.transact(() => {
      ypages.set('page-lists', { id: 'page-lists', title: 'Lists', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'l-h1', type: 'heading', content: 'Lists', properties: { level: 1 }, parentId: 'page-lists' },
        { id: 'l-t1', type: 'text', content: 'Intro', parentId: 'page-lists' },
        { id: 'l-o1', type: 'ordered', content: 'First', parentId: 'page-lists' },
        { id: 'l-o2', type: 'ordered', content: 'Second', parentId: 'page-lists' },
        { id: 'l-t2', type: 'text', content: 'Separator', parentId: 'page-lists' },
        { id: 'l-o3', type: 'ordered', content: 'Restarted', parentId: 'page-lists' },
        { id: 'l-o4', type: 'ordered', content: 'Next', parentId: 'page-lists' },
      ]);
    });

    render(<DocumentEditor activePage="page-lists" />);

    expect(document.getElementById('l-o1')?.textContent).toContain('1.');
    expect(document.getElementById('l-o2')?.textContent).toContain('2.');
    expect(document.getElementById('l-o3')?.textContent).toContain('1.');
    expect(document.getElementById('l-o4')?.textContent).toContain('2.');
    expect(document.getElementById('l-o1')?.textContent).not.toContain('3.');
  });

  it('closes BlockRow active menu on outside click and Escape and uses high-contrast text-danger for Delete', () => {
    const titleRef = { current: '' };
    const setActiveMenuId = vi.fn();

    const { rerender } = render(
      <BlockRow
        block={{ id: 'row-1', type: 'text', content: 'Hello', parentId: 'root-doc-node' }}
        index={0}
        isFocused={false}
        activeMenuId="row-1"
        activePage="root-doc-node"
        handleCreateBlock={vi.fn()}
        handleBackspaceBlock={vi.fn()}
        handleAddWidget={vi.fn()}
        updateBlockContent={vi.fn()}
        updateBlockType={vi.fn()}
        deleteBlock={vi.fn()}
        setActiveMenuId={setActiveMenuId}
        draggedBlockId={null}
        dragOverBlockId={null}
        handleDragStart={vi.fn()}
        handleDragOver={vi.fn()}
        handleDrop={vi.fn()}
        titleOnFocusRef={titleRef}
        updateBlockProperties={vi.fn()}
        handleEnterBlock={vi.fn()}
      />
    );

    const menu = screen.getByRole('menu');
    expect(menu).toBeTruthy();

    const deleteItem = screen.getByRole('menuitem', { name: /Delete Block/i });
    expect(deleteItem.className).toContain('text-danger');
    expect(deleteItem.className).not.toContain('text-destructive');

    // Escape closes menu
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(setActiveMenuId).toHaveBeenCalledWith(null);

    setActiveMenuId.mockClear();
    rerender(
      <BlockRow
        block={{ id: 'row-1', type: 'text', content: 'Hello', parentId: 'root-doc-node' }}
        index={0}
        isFocused={false}
        activeMenuId="row-1"
        activePage="root-doc-node"
        handleCreateBlock={vi.fn()}
        handleBackspaceBlock={vi.fn()}
        handleAddWidget={vi.fn()}
        updateBlockContent={vi.fn()}
        updateBlockType={vi.fn()}
        deleteBlock={vi.fn()}
        setActiveMenuId={setActiveMenuId}
        draggedBlockId={null}
        dragOverBlockId={null}
        handleDragStart={vi.fn()}
        handleDragOver={vi.fn()}
        handleDrop={vi.fn()}
        titleOnFocusRef={titleRef}
        updateBlockProperties={vi.fn()}
        handleEnterBlock={vi.fn()}
      />
    );

    // Outside click closes menu
    fireEvent.mouseDown(document.body);
    expect(setActiveMenuId).toHaveBeenCalledWith(null);
  });

  it('wires FloatingBubbleMenu inline formatting into Yjs and conditionally shows onAskAI', async () => {
    ydoc.transact(() => {
      ypages.set('page-fmt', { id: 'page-fmt', title: 'Format Test', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'fmt-1', type: 'text', content: 'Hello world', parentId: 'page-fmt' },
      ]);
    });

    const onAskAI = vi.fn();
    const { rerender } = render(<DocumentEditor activePage="page-fmt" />);

    const textarea = document.querySelector('textarea[data-block-id="fmt-1"]') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();

    await act(async () => {
      textarea.focus();
      textarea.setSelectionRange(0, 5);
      document.dispatchEvent(new Event('mouseup', { bubbles: true }));
    });

    // Without onAskAI: toolbar visible, Ask AI button absent
    expect(screen.getByRole('toolbar')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask Space Agent AI' })).toBeNull();

    // Format bold -> persists **Hello** world in Yjs
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('button', { name: 'Format bold text' }));
    });
    expect(yblocks.toArray().find((b) => b.id === 'fmt-1')?.content).toBe('**Hello** world');

    // With onAskAI provided: Ask AI button appears and fires with selected text
    rerender(<DocumentEditor activePage="page-fmt" onAskAI={onAskAI} />);
    await act(async () => {
      textarea.focus();
      textarea.setSelectionRange(2, 7);
      document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
    });
    const askBtn = screen.getByRole('button', { name: 'Ask Space Agent AI' });
    await act(async () => {
      fireEvent.mouseDown(askBtn);
    });
    expect(onAskAI).toHaveBeenCalledWith('Hello');
  });

  it('wires splitBlock on mid-text Enter, mergeWithPreviousBlock on Backspace at 0, end focus on empty Backspace, and leading-whitespace slash menu', async () => {
    ydoc.transact(() => {
      ypages.set('page-edit', { id: 'page-edit', title: 'Edit Flow', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'e-1', type: 'text', content: 'Hello world', parentId: 'page-edit' },
      ]);
    });

    render(<DocumentEditor activePage="page-edit" />);

    // 1. Mid-text Enter splits "Hello world" at offset 5
    const ta1 = document.querySelector('textarea[data-block-id="e-1"]') as HTMLTextAreaElement;
    await act(async () => {
      ta1.focus();
      ta1.setSelectionRange(5, 5);
      fireEvent.keyDown(ta1, { key: 'Enter' });
    });

    let currentBlocks = yblocks.toArray().filter((b) => b.parentId === 'page-edit');
    expect(currentBlocks).toHaveLength(2);
    expect(currentBlocks[0].content).toBe('Hello');
    expect(currentBlocks[1].content).toBe(' world');

    // Newly split block should be focused at start (offset 0)
    const ta2 = document.querySelector(`textarea[data-block-id="${currentBlocks[1].id}"]`) as HTMLTextAreaElement;
    expect(document.activeElement).toBe(ta2);
    expect(ta2.selectionStart).toBe(0);

    // 2. Backspace at offset 0 of non-empty second block merges back with caret at offset 5
    await act(async () => {
      ta2.setSelectionRange(0, 0);
      fireEvent.keyDown(ta2, { key: 'Backspace' });
    });

    currentBlocks = yblocks.toArray().filter((b) => b.parentId === 'page-edit');
    expect(currentBlocks).toHaveLength(1);
    expect(currentBlocks[0].content).toBe('Hello world');
    const mergedTa = document.querySelector('textarea[data-block-id="e-1"]') as HTMLTextAreaElement;
    expect(document.activeElement).toBe(mergedTa);
    expect(mergedTa.selectionStart).toBe(5);

    // 3. Create an empty block below, then Backspace deletes it and places cursor at end of e-1
    await act(async () => {
      mergedTa.setSelectionRange(11, 11);
      fireEvent.keyDown(mergedTa, { key: 'Enter' });
    });
    currentBlocks = yblocks.toArray().filter((b) => b.parentId === 'page-edit');
    expect(currentBlocks).toHaveLength(2);
    const emptyId = currentBlocks[1].id;
    const emptyTa = document.querySelector(`textarea[data-block-id="${emptyId}"]`) as HTMLTextAreaElement;

    await act(async () => {
      emptyTa.setSelectionRange(0, 0);
      fireEvent.keyDown(emptyTa, { key: 'Backspace' });
    });
    currentBlocks = yblocks.toArray().filter((b) => b.parentId === 'page-edit');
    expect(currentBlocks).toHaveLength(1);
    expect(document.activeElement).toBe(document.querySelector('textarea[data-block-id="e-1"]'));
    expect((document.activeElement as HTMLTextAreaElement).selectionStart).toBe('Hello world'.length);

    // 4. Typing "/" after leading whitespace opens SlashCommandMenu
    const taSlash = document.querySelector('textarea[data-block-id="e-1"]') as HTMLTextAreaElement;
    await act(async () => {
      setTextareaValueAndRange(taSlash, '   /callout', 11);
    });
    expect(document.body.textContent).toContain('Highlighted callout box');
  });

  it('supports Ctrl/Cmd+Z undo and Ctrl/Cmd+Shift+Z / Ctrl+Y redo', async () => {
    ydoc.transact(() => {
      ypages.set('page-undo', { id: 'page-undo', title: 'Undo Doc', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'u-1', type: 'text', content: 'First', parentId: 'page-undo' },
      ]);
    });

    render(<DocumentEditor activePage="page-undo" />);

    const ta1 = document.querySelector('textarea[data-block-id="u-1"]') as HTMLTextAreaElement;
    await act(async () => {
      ta1.focus();
      ta1.setSelectionRange(5, 5);
      fireEvent.keyDown(ta1, { key: 'Enter' });
    });
    expect(yblocks.toArray().filter((b) => b.parentId === 'page-undo')).toHaveLength(2);

    // Ctrl+Z undoes the block creation
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    expect(yblocks.toArray().filter((b) => b.parentId === 'page-undo')).toHaveLength(1);

    // Ctrl+Shift+Z redoes the block creation
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
    });
    expect(yblocks.toArray().filter((b) => b.parentId === 'page-undo')).toHaveLength(2);

    // Cmd+Z undoes again, Ctrl+Y redoes
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', metaKey: true });
    });
    expect(yblocks.toArray().filter((b) => b.parentId === 'page-undo')).toHaveLength(1);

    await act(async () => {
      fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    });
    expect(yblocks.toArray().filter((b) => b.parentId === 'page-undo')).toHaveLength(2);
  });

  it('does not re-focus H1 on every single-block edit and preserves PageHeader oldTitle order-of-operations', async () => {
    ydoc.transact(() => {
      ypages.set('page-title', { id: 'page-title', title: 'Original Title', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'h1-only', type: 'heading', content: 'Original Title', properties: { level: 1 }, parentId: 'page-title' },
      ]);
    });

    const onRenamePage = vi.fn();
    render(<DocumentEditor activePage="page-title" onRenamePage={onRenamePage} />);

    const headerInput = screen.getByPlaceholderText('Untitled') as HTMLInputElement;
    const h1Textarea = document.querySelector('textarea[data-block-id="h1-only"]') as HTMLTextAreaElement;

    // Focus PageHeader input and type draft -> does NOT fire onRenamePage per keystroke, Escape reverts cleanly
    await act(async () => {
      headerInput.focus();
      setInputValue(headerInput, 'Updated');
    });
    expect(document.activeElement).toBe(headerInput);
    expect(onRenamePage).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.keyDown(headerInput, { key: 'Escape' });
    });
    expect(headerInput.value).toBe('Original Title');
    expect(onRenamePage).not.toHaveBeenCalled();

    // Edit 1-block H1 in the middle -> must NOT re-focus H1 or force caret back to end
    await act(async () => {
      h1Textarea.focus();
      setTextareaValueAndRange(h1Textarea, 'Original X Title', 10);
    });
    await waitFor(() => {
      expect(yblocks.toArray().find((b) => b.id === 'h1-only')?.content).toBe('Original X Title');
    });
    expect(document.activeElement).toBe(h1Textarea);
    expect(h1Textarea.selectionStart).toBe(10);

    // Reset H1 back to 'Original Title' before blurring to test PageHeader commit cleanly
    await act(async () => {
      setTextareaValueAndRange(h1Textarea, 'Original Title', 14);
    });

    // Commit PageHeader rename on Enter -> captures true oldTitle ('Original Title') BEFORE updating pageMeta
    await act(async () => {
      headerInput.focus();
      setInputValue(headerInput, 'Final Title');
      fireEvent.keyDown(headerInput, { key: 'Enter' });
    });
    expect(onRenamePage).toHaveBeenCalledTimes(1);
    expect(onRenamePage).toHaveBeenCalledWith('Original Title', 'Final Title');
  });

  it('supports dropping a block after the last block via the end drop zone', async () => {
    ydoc.transact(() => {
      ypages.set('page-dnd', { id: 'page-dnd', title: 'DnD', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'd-1', type: 'text', content: 'First', parentId: 'page-dnd' },
        { id: 'd-2', type: 'text', content: 'Second', parentId: 'page-dnd' },
        { id: 'd-3', type: 'text', content: 'Third', parentId: 'page-dnd' },
      ]);
    });

    render(<DocumentEditor activePage="page-dnd" />);

    const firstRow = document.getElementById('d-1')!;
    const grip = firstRow.querySelector('button[aria-label="Block settings and drag handle"]')!;
    const endDropZone = screen.getByTestId('block-drop-end');

    await act(async () => {
      fireEvent.dragStart(grip, { dataTransfer: { effectAllowed: 'move', setData: vi.fn(), setDragImage: vi.fn() } });
      fireEvent.dragOver(endDropZone, { dataTransfer: { dropEffect: 'move' } });
      fireEvent.drop(endDropZone, { dataTransfer: { getData: () => 'd-1' } });
    });

    const ids = yblocks
      .toArray()
      .filter((b) => b.parentId === 'page-dnd')
      .map((b) => b.id);
    expect(ids).toEqual(['d-2', 'd-3', 'd-1']);
  });

  it('supports HeadingBlock split/merge, todo checkbox toggle, and SlashCommandMenu block conversion', async () => {
    ydoc.transact(() => {
      ypages.set('page-rich-ops', { id: 'page-rich-ops', title: 'Rich Ops', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'rh-1', type: 'heading', content: 'HelloHeading', properties: { level: 2 }, parentId: 'page-rich-ops' },
        { id: 'rtodo-1', type: 'todo', content: 'Ship fix', properties: { checked: false }, parentId: 'page-rich-ops' },
      ]);
    });

    render(<DocumentEditor activePage="page-rich-ops" />);

    // Split heading mid-text at offset 5
    const hTa = document.querySelector('textarea[data-block-id="rh-1"]') as HTMLTextAreaElement;
    await act(async () => {
      hTa.focus();
      hTa.setSelectionRange(5, 5);
      fireEvent.keyDown(hTa, { key: 'Enter' });
    });

    let pageBlocks = yblocks.toArray().filter((b) => b.parentId === 'page-rich-ops');
    expect(pageBlocks).toHaveLength(3);
    expect(pageBlocks[0].content).toBe('Hello');
    expect(pageBlocks[1].type).toBe('text');
    expect(pageBlocks[1].content).toBe('Heading');

    // Merge newly split block back into heading via Backspace at offset 0
    const splitTa = document.querySelector(`textarea[data-block-id="${pageBlocks[1].id}"]`) as HTMLTextAreaElement;
    await act(async () => {
      splitTa.setSelectionRange(0, 0);
      fireEvent.keyDown(splitTa, { key: 'Backspace' });
    });

    pageBlocks = yblocks.toArray().filter((b) => b.parentId === 'page-rich-ops');
    expect(pageBlocks).toHaveLength(2);
    expect(pageBlocks[0].content).toBe('HelloHeading');

    // Toggle todo checkbox persists into Yjs
    const checkbox = screen.getByRole('checkbox', { name: 'Toggle to-do completion' }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    await act(async () => {
      fireEvent.click(checkbox);
    });
    expect(yblocks.toArray().find((b) => b.id === 'rtodo-1')?.properties?.checked).toBe(true);
  });

  it('migrates page cleanly on PageHeader blur without resurrecting oldPageId when paired with store.renamePage', async () => {
    ydoc.transact(() => {
      ypages.set('page-alpha', { id: 'page-alpha', title: 'Alpha', createdAt: Date.now() });
      yblocks.insert(0, [
        { id: 'a-h1', type: 'heading', content: 'Alpha', properties: { level: 1 }, parentId: 'page-alpha' },
        { id: 'a-link', type: 'text', content: 'See [[Alpha]]', parentId: 'root-doc-node' },
      ]);
    });

    const Host = () => {
      const [activePage, setActivePage] = React.useState('page-alpha');
      const { renamePage } = useDocumentStore(activePage);
      return (
        <DocumentEditor
          activePage={activePage}
          onRenamePage={(oldTitle, newTitle) => {
            if (!oldTitle.trim() || !newTitle.trim() || oldTitle === newTitle) return;
            const nextId = renamePage(activePage, newTitle, oldTitle);
            setActivePage(nextId);
          }}
        />
      );
    };

    render(<Host />);

    const titleInput = screen.getByPlaceholderText('Untitled') as HTMLInputElement;
    await act(async () => {
      titleInput.focus();
      setInputValue(titleInput, 'Beta');
      titleInput.blur();
    });

    expect(ypages.get('page-alpha')).toBeUndefined();
    expect(ypages.get('page-beta')?.title).toBe('Beta');
    expect(yblocks.toArray().find((b) => b.id === 'a-h1')?.parentId).toBe('page-beta');
    expect(yblocks.toArray().find((b) => b.id === 'a-link')?.content).toBe('See [[Beta]]');
  });
});

