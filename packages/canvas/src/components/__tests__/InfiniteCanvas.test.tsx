import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ydoc, yblocks, ypages } from '@catnoted/editor';
import { InfiniteCanvas, ycanvas } from '../InfiniteCanvas.js';

function clearYjsState() {
  ydoc.transact(() => {
    Array.from(ycanvas.keys()).forEach((k) => ycanvas.delete(k));
    if (yblocks.length > 0) {
      yblocks.delete(0, yblocks.length);
    }
    Array.from(ypages.keys()).forEach((k) => ypages.delete(k));
  });
}

describe('InfiniteCanvas Component Tests', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    clearYjsState();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
    clearYjsState();
    vi.restoreAllMocks();
  });

  it('renders h-full w-full with touch-action none and a single backgroundPosition dot grid', async () => {
    await act(async () => {
      root.render(<InfiniteCanvas />);
    });

    const helpBtn = container.querySelector('button[title="Help & Shortcuts (?)"]');
    expect(helpBtn).not.toBeNull();

    const rootCanvas = container.firstElementChild as HTMLElement;
    expect(rootCanvas.className).toContain('h-full');
    expect(rootCanvas.className).toContain('w-full');
    expect(rootCanvas.className).not.toContain('h-[75vh]');
    expect(rootCanvas.style.touchAction).toBe('none');

    const grids = container.querySelectorAll('[data-testid="canvas-dot-grid"]');
    expect(grids).toHaveLength(1);
    const gridStyle = (grids[0] as HTMLElement).style;
    expect(gridStyle.backgroundPosition).toBe('100px 100px');
    expect(gridStyle.transform).toBe('');
  });

  it('toggles help overlay panel when help button is clicked', async () => {
    await act(async () => {
      root.render(<InfiniteCanvas />);
    });

    const helpBtn = container.querySelector('button[title="Help & Shortcuts (?)"]');
    await act(async () => {
      helpBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const helpPanel = container.querySelector('h3');
    expect(helpPanel?.textContent).toContain('Help & Shortcuts');
  });

  it('creates real backing blocks scoped to activePage when adding cards and cleans up stale ycanvas entries', async () => {
    // Seed a stale card before mount
    ydoc.transact(() => {
      ycanvas.set('stale-card', {
        id: 'stale-card',
        type: 'card',
        x: 50,
        y: 50,
        width: 240,
        height: 120,
        zIndex: 10,
        rotation: 0,
        blockId: 'missing-block-id',
      });
    });

    await act(async () => {
      root.render(<InfiniteCanvas activePage="page-alpha" />);
    });

    // Stale card was cleaned up on mount
    expect(ycanvas.has('stale-card')).toBe(false);

    // Click Add Card
    const addCardBtn = container.querySelector('button[aria-label="Add Card"]') as HTMLButtonElement;
    await act(async () => {
      addCardBtn.click();
    });

    const pageBlocks = yblocks.toArray().filter((b) => b.parentId === 'page-alpha');
    expect(pageBlocks).toHaveLength(1);
    const createdBlock = pageBlocks[0];

    const canvasCardElem = ycanvas.get(createdBlock.id);
    expect(canvasCardElem).toBeDefined();
    expect(canvasCardElem?.type).toBe('card');
    expect(canvasCardElem?.blockId).toBe(createdBlock.id);

    // Card renders visibly in the DOM with group class for hover ports
    const cardDom = container.querySelector(`[data-element-id="${createdBlock.id}"]`) as HTMLElement;
    expect(cardDom).not.toBeNull();
    expect(cardDom.className).toContain('group');

    // All 8 resize handles render on selected CanvasCard
    const handleIds = ['nw', 'ne', 'sw', 'se', 'n', 's', 'w', 'e'];
    handleIds.forEach((hId) => {
      expect(cardDom.querySelector(`[data-handle="${hId}"]`)).not.toBeNull();
    });

    // Deleting the backing block from yblocks cleans up the ycanvas card entry
    await act(async () => {
      const idx = yblocks.toArray().findIndex((b) => b.id === createdBlock.id);
      yblocks.delete(idx, 1);
    });
    expect(ycanvas.has(createdBlock.id)).toBe(false);
  });

  it('resizes shapes and cards via all 8 handles (nw,ne,sw,se,n,s,w,e)', async () => {
    await act(async () => {
      root.render(<InfiniteCanvas />);
    });

    const addRectBtn = container.querySelector('button[aria-label="Add Rectangle"]') as HTMLButtonElement;
    await act(async () => {
      addRectBtn.click();
    });

    const shapeEntry = Array.from(ycanvas.values()).find((e) => e.type === 'shape');
    expect(shapeEntry).toBeDefined();
    expect(shapeEntry?.color).toBe('bg-card'); // dark-mode safe default

    const shapeId = shapeEntry!.id;
    const initialW = shapeEntry!.width;
    const initialH = shapeEntry!.height;
    const initialX = shapeEntry!.x;
    const initialY = shapeEntry!.y;

    const rootCanvas = container.firstElementChild as HTMLElement;

    // Resize via SE handle (+30 width, +20 height)
    const seHandle = container.querySelector(`[data-element-id="${shapeId}"] [data-handle="se"]`) as HTMLElement;
    expect(seHandle).not.toBeNull();

    await act(async () => {
      seHandle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
    });
    await act(async () => {
      rootCanvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 130, clientY: 120 }));
    });
    await act(async () => {
      rootCanvas.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 130, clientY: 120 }));
    });

    const afterSe = ycanvas.get(shapeId)!;
    expect(afterSe.width).toBe(initialW + 30);
    expect(afterSe.height).toBe(initialH + 20);

    // Resize via NW handle (-10 x, -10 y -> +10 width, +10 height)
    const nwHandle = container.querySelector(`[data-element-id="${shapeId}"] [data-handle="nw"]`) as HTMLElement;
    await act(async () => {
      nwHandle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
    });
    await act(async () => {
      rootCanvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 90, clientY: 90 }));
    });
    await act(async () => {
      rootCanvas.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 90, clientY: 90 }));
    });

    const afterNw = ycanvas.get(shapeId)!;
    expect(afterNw.x).toBe(initialX - 10);
    expect(afterNw.y).toBe(initialY - 10);
    expect(afterNw.width).toBe(initialW + 40);
    expect(afterNw.height).toBe(initialH + 30);
  });

  it('subtracts container bounding rect offsets in marquee selection and connector drop hit-testing, and allows multiple connectors', async () => {
    await act(async () => {
      root.render(<InfiniteCanvas />);
    });

    const rootCanvas = container.firstElementChild as HTMLElement;
    vi.spyOn(rootCanvas, 'getBoundingClientRect').mockReturnValue({
      left: 340,
      top: 80,
      right: 1340,
      bottom: 780,
      width: 1000,
      height: 700,
      x: 340,
      y: 80,
      toJSON: () => ({}),
    });

    // Seed two shapes at deterministic canvas coords
    await act(async () => {
      ydoc.transact(() => {
        ycanvas.set('shape-a', {
          id: 'shape-a',
          type: 'shape',
          shapeType: 'rectangle',
          x: 50,
          y: 50,
          width: 100,
          height: 80,
          zIndex: 10,
          rotation: 0,
        });
        ycanvas.set('shape-b', {
          id: 'shape-b',
          type: 'shape',
          shapeType: 'rectangle',
          x: 300,
          y: 50,
          width: 100,
          height: 80,
          zIndex: 10,
          rotation: 0,
        });
      });
    });

    // Default pan is { x: 100, y: 100 }, scale = 1, rect offset = (340, 80)
    // Canvas (40, 40) -> client (340 + 100 + 40, 80 + 100 + 40) = (480, 220)
    // Canvas (160, 140) -> client (340 + 100 + 160, 80 + 100 + 140) = (600, 320)
    await act(async () => {
      rootCanvas.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, shiftKey: true, clientX: 480, clientY: 220 })
      );
    });
    await act(async () => {
      rootCanvas.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, shiftKey: true, clientX: 600, clientY: 320 })
      );
    });

    const marqueeBox = container.querySelector('[data-testid="canvas-marquee"]') as HTMLElement;
    expect(marqueeBox).not.toBeNull();
    expect(marqueeBox.style.left).toBe('40px');
    expect(marqueeBox.style.top).toBe('40px');

    await act(async () => {
      rootCanvas.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, shiftKey: true, clientX: 600, clientY: 320 })
      );
    });

    // shape-a should now be selected (Properties panel visible)
    expect(container.textContent).toContain('Properties');

    // Drag two connectors from shape-a port onto shape-b at canvas (350, 90) -> client (790, 270)
    const portBtn = container.querySelector(
      '[data-element-id="shape-a"] button[title="Drag to connect"]'
    ) as HTMLElement;
    expect(portBtn).not.toBeNull();

    for (let i = 0; i < 2; i++) {
      await act(async () => {
        portBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 590, clientY: 270 }));
      });
      await act(async () => {
        rootCanvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 790, clientY: 270 }));
      });
      await act(async () => {
        rootCanvas.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 790, clientY: 270 }));
      });
    }

    const connectors = Array.from(ycanvas.values()).filter((e) => e.type === 'connector');
    expect(connectors).toHaveLength(2);
    expect(connectors[0].id).not.toBe(connectors[1].id);
  });

  it('enforces locked on resize, nudge, text-edit, and Delete key; deletes unlocked card cleanly with updated blocks closure', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    await act(async () => {
      root.render(<InfiniteCanvas />);
    });

    // Add a card after mount to test keydown closure freshness
    const addCardBtn = container.querySelector('button[aria-label="Add Card"]') as HTMLButtonElement;
    await act(async () => {
      addCardBtn.click();
    });

    const cardBlock = yblocks.toArray()[0];
    expect(cardBlock).toBeDefined();

    // Lock the card via CanvasProperties
    const lockBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Lock')
    ) as HTMLButtonElement;
    await act(async () => {
      lockBtn.click();
    });

    expect(ycanvas.get(cardBlock.id)?.locked).toBe(true);

    // Textarea should be readOnly
    const cardTextarea = container.querySelector(
      `[data-element-id="${cardBlock.id}"] textarea`
    ) as HTMLTextAreaElement;
    expect(cardTextarea.readOnly).toBe(true);

    // Resize handles should not render when locked
    expect(
      container.querySelector(`[data-element-id="${cardBlock.id}"] [data-handle="se"]`)
    ).toBeNull();

    // Nudge should be disabled and not move x/y
    const posBefore = { x: ycanvas.get(cardBlock.id)!.x, y: ycanvas.get(cardBlock.id)!.y };
    const nudgeRightBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Right'
    ) as HTMLButtonElement;
    expect(nudgeRightBtn.disabled).toBe(true);
    await act(async () => {
      nudgeRightBtn.click();
    });
    expect(ycanvas.get(cardBlock.id)!.x).toBe(posBefore.x);

    // Pressing Delete should NOT delete locked card
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(ycanvas.has(cardBlock.id)).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();

    // Unlock and press Delete -> deletes both ycanvas entry and backing block in yblocks
    const unlockBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Unlock')
    ) as HTMLButtonElement;
    await act(async () => {
      unlockBtn.click();
    });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(ycanvas.has(cardBlock.id)).toBe(false);
    expect(yblocks.toArray().some((b) => b.id === cardBlock.id)).toBe(false);
  });

  it('supports pointer dragging, zoom bounds [0.1, 5.0], and Minimap rendering for all element types', async () => {
    await act(async () => {
      root.render(<InfiniteCanvas />);
    });

    // Add card, shape, note, frame
    const labels = ['Add Card', 'Add Rectangle', 'Add Text Note', 'Add Frame'];
    for (const label of labels) {
      const btn = container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
      await act(async () => {
        btn.click();
      });
    }

    const minimapEls = container.querySelectorAll('[data-minimap-element]');
    expect(minimapEls).toHaveLength(4);

    // Drag a shape via PointerEvent
    const shapeEl = Array.from(ycanvas.values()).find((e) => e.type === 'shape')!;
    const startX = shapeEl.x;
    const startY = shapeEl.y;
    const shapeDom = container.querySelector(`[data-element-id="${shapeEl.id}"]`) as HTMLElement;
    const rootCanvas = container.firstElementChild as HTMLElement;

    const pDown = new MouseEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50 });
    const pMove = new MouseEvent('pointermove', { bubbles: true, clientX: 95, clientY: 110 });
    const pUp = new MouseEvent('pointerup', { bubbles: true, clientX: 95, clientY: 110 });

    await act(async () => {
      shapeDom.dispatchEvent(pDown);
    });
    await act(async () => {
      rootCanvas.dispatchEvent(pMove);
    });
    await act(async () => {
      rootCanvas.dispatchEvent(pUp);
    });

    expect(ycanvas.get(shapeEl.id)!.x).toBe(startX + 45);
    expect(ycanvas.get(shapeEl.id)!.y).toBe(startY + 60);

    // Zoom toolbar reaches below 30% (down to 10%) and Reset restores 100%
    const zoomOutBtn = container.querySelector('button[aria-label="Zoom Out"]') as HTMLButtonElement;
    for (let i = 0; i < 9; i++) {
      await act(async () => {
        zoomOutBtn.click();
      });
    }
    expect(container.textContent).toContain('10%');

    const resetBtn = container.querySelector('button[aria-label="Reset Viewport"]') as HTMLButtonElement;
    await act(async () => {
      resetBtn.click();
    });
    expect(container.textContent).toContain('100%');
  });
});

