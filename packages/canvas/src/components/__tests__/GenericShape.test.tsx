import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { CanvasElement } from '@catnoted/shared';
import { GenericShape } from '../GenericShape.js';

describe('GenericShape Component Tests', () => {
  it('applies fill color and contrasting dark text on pastel notes and shapes', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const noteEl: CanvasElement = {
      id: 'note-1',
      type: 'note',
      x: 10,
      y: 10,
      width: 180,
      height: 180,
      zIndex: 10,
      rotation: 0,
      color: 'bg-amber-100',
      borderStyle: 'dashed',
      textAlign: 'right',
      opacity: 0.8,
      text: 'Note text',
    };

    await act(async () => {
      createRoot(container).render(
        <GenericShape
          element={noteEl}
          isSelected={false}
          onSelectToggle={vi.fn()}
          onDragStart={vi.fn()}
          onResizeStart={vi.fn()}
          onTextChange={vi.fn()}
        />
      );
    });

    const outer = container.querySelector('[data-element-id="note-1"]') as HTMLElement;
    expect(outer.style.opacity).toBe('0.8');

    const inner = outer.firstElementChild as HTMLElement;
    expect(inner.className).toContain('bg-amber-100');
    expect(inner.className).toContain('border-dashed');

    const textarea = outer.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.className).toContain('text-zinc-900');
    expect(textarea.className).toContain('text-right');

    document.body.removeChild(container);
  });

  it('exposes drag rim when selected while allowing textarea editing', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onDragStart = vi.fn();
    const onSelectToggle = vi.fn();

    const shapeEl: CanvasElement = {
      id: 'shape-1',
      type: 'shape',
      shapeType: 'rectangle',
      x: 10,
      y: 10,
      width: 200,
      height: 100,
      zIndex: 10,
      rotation: 0,
      text: 'Hello',
    };

    await act(async () => {
      createRoot(container).render(
        <GenericShape
          element={shapeEl}
          isSelected={true}
          onSelectToggle={onSelectToggle}
          onDragStart={onDragStart}
          onResizeStart={vi.fn()}
          onTextChange={vi.fn()}
        />
      );
    });

    const dragRim = container.querySelector('[data-drag-rim="true"]') as HTMLElement;
    expect(dragRim).not.toBeNull();

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.style.pointerEvents).toBe('auto');

    // Clicking textarea when selected should NOT start drag
    await act(async () => {
      textarea.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(onDragStart).not.toHaveBeenCalled();

    // Clicking drag rim when selected SHOULD start drag
    await act(async () => {
      dragRim.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(onDragStart).toHaveBeenCalledWith(expect.anything(), 'shape-1');

    document.body.removeChild(container);
  });
});
