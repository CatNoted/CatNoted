import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ydoc, yblocks, ypages } from '@catnoted/editor';
import { GraphView } from '../GraphView.js';

const FILTER_STORAGE_KEY = 'catnoted:graph-filter';

describe('GraphView Component Tests', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  const renderGraphView = async (props?: Partial<React.ComponentProps<typeof GraphView>>) => {
    const onNavigateToNode = props?.onNavigateToNode ?? vi.fn();
    await act(async () => {
      root = createRoot(container);
      root.render(
        <GraphView
          onNavigateToNode={onNavigateToNode}
          activePageId={props?.activePageId}
          onTagSelect={props?.onTagSelect}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    return { onNavigateToNode };
  };

  const seedSampleWorkspace = () => {
    ydoc.transact(() => {
      ypages.set('root-doc-node', {
        id: 'root-doc-node',
        title: 'Home Note',
        icon: '📁',
        fontStyle: 'sans',
        fullWidth: false,
        isFavorite: false,
        createdAt: 1,
        isDeleted: false,
      });
      ypages.set('page-roadmap', {
        id: 'page-roadmap',
        title: 'Project Roadmap',
        icon: '🚀',
        fontStyle: 'sans',
        fullWidth: false,
        isFavorite: false,
        createdAt: 2,
        isDeleted: false,
      });
      yblocks.insert(0, [
        {
          id: 'b-root-1',
          type: 'text',
          content: 'See [[Project Roadmap]] and #architecture',
          parentId: 'root-doc-node',
        },
        {
          id: 'b-road-1',
          type: 'text',
          content: 'Milestone note with #planning',
          parentId: 'page-roadmap',
        },
      ]);
    });
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    window.localStorage.clear();
    ydoc.transact(() => {
      yblocks.delete(0, yblocks.length);
      ypages.clear();
    });
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('persists filterType changes to localStorage and restores on remount', async () => {
    seedSampleWorkspace();
    await renderGraphView();

    const allBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter all nodes"]');
    const pagesBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter page nodes"]');
    const tagsBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter tag nodes"]');

    expect(allBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(pagesBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(tagsBtn?.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      pagesBtn?.click();
    });

    expect(window.localStorage.getItem(FILTER_STORAGE_KEY)).toBe('page');
    expect(pagesBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(allBtn?.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      tagsBtn?.click();
    });

    expect(window.localStorage.getItem(FILTER_STORAGE_KEY)).toBe('tag');
    expect(tagsBtn?.getAttribute('aria-pressed')).toBe('true');

    // Unmount and remount to verify persisted filter is restored
    await act(async () => {
      root?.unmount();
      root = null;
    });

    await renderGraphView();

    const remountedTagsBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter tag nodes"]');
    const remountedAllBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter all nodes"]');
    expect(remountedTagsBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(remountedAllBtn?.getAttribute('aria-pressed')).toBe('false');
  });

  it('falls back to "all" when localStorage has invalid filter value or throws', async () => {
    window.localStorage.setItem(FILTER_STORAGE_KEY, 'unknown-filter');
    await renderGraphView();

    const allBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter all nodes"]');
    expect(allBtn?.getAttribute('aria-pressed')).toBe('true');

    // Unmount, mock localStorage.getItem & setItem to throw, and verify safe fallback
    await act(async () => {
      root?.unmount();
      root = null;
    });

    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    await renderGraphView();

    const safeAllBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter all nodes"]');
    const safePagesBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter page nodes"]');
    expect(safeAllBtn?.getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      safePagesBtn?.click();
    });
    expect(safePagesBtn?.getAttribute('aria-pressed')).toBe('true');
  });

  it('renders inline success feedback when exporting PNG and SVG', async () => {
    seedSampleWorkspace();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const toDataUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,iVBORw0KGgo=');
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock-graph-svg');
    const revokeObjectUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    await renderGraphView();

    const pngBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Export graph as PNG"]');
    const svgBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Export graph as SVG"]');

    await act(async () => {
      pngBtn?.click();
    });

    let statusEl = container.querySelector('[role="status"]');
    expect(statusEl).not.toBeNull();
    expect(statusEl?.textContent).toContain('Exported PNG successfully');
    expect(toDataUrlSpy).toHaveBeenCalledWith('image/png');
    expect(clickSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      svgBtn?.click();
    });

    statusEl = container.querySelector('[role="status"]');
    expect(statusEl).not.toBeNull();
    expect(statusEl?.textContent).toContain('Exported SVG successfully');
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-graph-svg');
    expect(clickSpy).toHaveBeenCalledTimes(2);
  });

  it('renders inline failure feedback when PNG or SVG export fails', async () => {
    seedSampleWorkspace();
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('');
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      throw new Error('Object URL failed');
    });

    await renderGraphView();

    const pngBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Export graph as PNG"]');
    const svgBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Export graph as SVG"]');

    await act(async () => {
      pngBtn?.click();
    });

    let statusEl = container.querySelector('[role="status"]');
    expect(statusEl).not.toBeNull();
    expect(statusEl?.textContent).toContain('Failed to export PNG');

    await act(async () => {
      svgBtn?.click();
    });

    statusEl = container.querySelector('[role="status"]');
    expect(statusEl).not.toBeNull();
    expect(statusEl?.textContent).toContain('Failed to export SVG');
  });

  it('renders failure feedback when graph has zero visible nodes and auto-clears status banner', async () => {
    // Seed only a page with no tags, then filter to Tags so visible nodes = 0
    ydoc.transact(() => {
      yblocks.insert(0, [
        {
          id: 'b-no-tags',
          type: 'text',
          content: 'Just plain text without tags',
          parentId: 'root-doc-node',
        },
      ]);
    });
    window.localStorage.setItem(FILTER_STORAGE_KEY, 'tag');

    await renderGraphView();

    vi.useFakeTimers();

    const pngBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Export graph as PNG"]');
    await act(async () => {
      pngBtn?.click();
    });

    expect(container.querySelector('[role="status"]')?.textContent).toContain('Failed to export PNG');

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(container.querySelector('[role="status"]')).toBeNull();

    const svgBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Export graph as SVG"]');
    await act(async () => {
      svgBtn?.click();
    });

    expect(container.querySelector('[role="status"]')?.textContent).toContain('Failed to export SVG');
  });

  it('aggregates subpage blocks, excludes deleted pages, and preserves connected page context in Tags filter', async () => {
    seedSampleWorkspace();
    ydoc.transact(() => {
      ypages.set('page-deleted', {
        id: 'page-deleted',
        title: 'Deleted Note',
        icon: '🗑️',
        fontStyle: 'sans',
        fullWidth: false,
        isFavorite: false,
        createdAt: 3,
        isDeleted: true,
      });
      yblocks.insert(yblocks.length, [
        {
          id: 'b-del-1',
          type: 'text',
          content: 'Secret #deletedtag',
          parentId: 'page-deleted',
        },
      ]);
    });

    await renderGraphView();

    const getStatsText = () => container.textContent || '';

    // All: root-doc-node + page-roadmap + #architecture + #planning = 4 nodes, 3 edges
    expect(getStatsText()).toContain('Nodes: 4');
    expect(getStatsText()).toContain('Edges: 3');

    // Pages: root-doc-node + page-roadmap = 2 nodes, 1 edge
    const pagesBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter page nodes"]');
    await act(async () => {
      pagesBtn?.click();
    });
    expect(getStatsText()).toContain('Nodes: 2');
    expect(getStatsText()).toContain('Edges: 1');

    // Tags: #architecture + #planning + their connected pages (root-doc-node & page-roadmap) = 4 nodes, 2 tag edges
    const tagsBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Filter tag nodes"]');
    await act(async () => {
      tagsBtn?.click();
    });
    expect(getStatsText()).toContain('Nodes: 4');
    expect(getStatsText()).toContain('Edges: 2');
  });
});
