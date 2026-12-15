import React from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ydoc, yblocks } from '@catnoted/editor';
import { useCanvasViewport, InfiniteCanvas, ycanvas } from '@catnoted/canvas';
import { getContrastTextClasses, isLightFillColor } from '../packages/canvas/src/utils/styles.js';

describe('Canvas Viewport (useCanvasViewport)', () => {
  it('should initialize with default pan and scale', () => {
    const { result } = renderHook(() => useCanvasViewport());
    expect(result.current.pan).toEqual({ x: 100, y: 100 });
    expect(result.current.scale).toBe(1);
  });

  it('should handle dragging', () => {
    const { result } = renderHook(() => useCanvasViewport());
    const mockTarget = {};

    act(() => {
      result.current.handleMouseDown({
        clientX: 200,
        clientY: 200,
        button: 0,
        target: mockTarget,
        currentTarget: mockTarget
      } as unknown as React.MouseEvent);
    });

    act(() => {
      result.current.handleMouseMove({
        clientX: 250,
        clientY: 300
      } as unknown as React.MouseEvent);
    });

    expect(result.current.pan).toEqual({ x: 150, y: 200 });

    act(() => {
      result.current.handleMouseUp();
    });

    act(() => {
      result.current.handleMouseMove({
        clientX: 400,
        clientY: 400
      } as unknown as React.MouseEvent);
    });

    // Pan should not change after mouse up
    expect(result.current.pan).toEqual({ x: 150, y: 200 });
  });

  it('should handle zooming', () => {
    const { result } = renderHook(() => useCanvasViewport());

    const mockEvent = {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      ctrlKey: true,
      deltaY: 100, // Zoom out
      clientX: 150,
      clientY: 150,
      currentTarget: {
        getBoundingClientRect: () => ({ left: 0, top: 0 })
      }
    } as unknown as WheelEvent;

    act(() => {
      result.current.handleWheel(mockEvent);
    });

    expect(mockEvent.preventDefault).toHaveBeenCalled();
    expect(mockEvent.stopPropagation).toHaveBeenCalled();
    expect(result.current.scale).toBeLessThan(1);
    expect(result.current.scale).toBeCloseTo(Math.exp(-0.2), 5);
  });
});

describe('Canvas Contrast & activePage Integration', () => {
  it('returns dark text classes for light pastel fills and semantic foreground otherwise', () => {
    expect(isLightFillColor('bg-white')).toBe(true);
    expect(isLightFillColor('bg-amber-100')).toBe(true);
    expect(isLightFillColor('bg-card')).toBe(false);

    expect(getContrastTextClasses('bg-white').text).toBe('text-zinc-900');
    expect(getContrastTextClasses('bg-card').text).toBe('text-foreground');
  });

  it('scopes Add Card backing blocks to activePage and cleans up deleted blocks', async () => {
    ydoc.transact(() => {
      Array.from(ycanvas.keys()).forEach((k) => ycanvas.delete(k));
      if (yblocks.length > 0) yblocks.delete(0, yblocks.length);
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(InfiniteCanvas, { activePage: 'page-test-integration' }));
    });

    const addCardBtn = container.querySelector('button[aria-label="Add Card"]') as HTMLButtonElement;
    await act(async () => {
      addCardBtn.click();
    });

    const blocks = yblocks.toArray().filter((b) => b.parentId === 'page-test-integration');
    expect(blocks).toHaveLength(1);
    expect(ycanvas.get(blocks[0].id)?.blockId).toBe(blocks[0].id);

    await act(async () => {
      yblocks.delete(0, yblocks.length);
    });
    expect(ycanvas.has(blocks[0].id)).toBe(false);

    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
