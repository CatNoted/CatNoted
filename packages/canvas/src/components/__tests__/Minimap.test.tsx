import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { CanvasElement } from '@catnoted/shared';
import { Minimap } from '../Minimap.js';

describe('Minimap Component Tests', () => {
  it('renders all non-connector elements (cards, shapes, notes, frames)', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const elements: Record<string, CanvasElement> = {
      c1: { id: 'c1', type: 'card', x: 0, y: 0, width: 240, height: 120, zIndex: 10, rotation: 0 },
      s1: { id: 's1', type: 'shape', shapeType: 'circle', x: 300, y: 50, width: 160, height: 160, zIndex: 10, rotation: 0 },
      n1: { id: 'n1', type: 'note', x: 500, y: 100, width: 180, height: 180, zIndex: 10, rotation: 0 },
      f1: { id: 'f1', type: 'frame', x: 100, y: 250, width: 480, height: 360, zIndex: 5, rotation: 0 },
      conn1: {
        id: 'conn1',
        type: 'connector',
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        zIndex: 1,
        rotation: 0,
        connector: { id: 'conn1', from: 'c1', to: 's1' },
      },
    };

    await act(async () => {
      createRoot(container).render(
        <Minimap
          elements={elements}
          pan={{ x: 100, y: 100 }}
          scale={1}
          onPanChange={vi.fn()}
          viewportWidth={1200}
          viewportHeight={800}
        />
      );
    });

    expect(container.querySelector('[data-minimap-element="c1"]')).not.toBeNull();
    expect(container.querySelector('[data-minimap-element="s1"]')).not.toBeNull();
    expect(container.querySelector('[data-minimap-element="n1"]')).not.toBeNull();
    expect(container.querySelector('[data-minimap-element="f1"]')).not.toBeNull();
    expect(container.querySelector('[data-minimap-element="conn1"]')).toBeNull();

    document.body.removeChild(container);
  });

  it('clamps the viewport indicator strictly within minimap bounds for extreme pan and zoom', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const cases = [
      { pan: { x: -100000, y: -100000 }, scale: 1, viewportWidth: 800, viewportHeight: 600 },
      { pan: { x: 100000, y: 100000 }, scale: 1, viewportWidth: 800, viewportHeight: 600 },
      { pan: { x: 0, y: 0 }, scale: 0.1, viewportWidth: 1600, viewportHeight: 1200 },
      { pan: { x: 0, y: 0 }, scale: 5.0, viewportWidth: 390, viewportHeight: 844 },
    ];

    for (const c of cases) {
      await act(async () => {
        root.render(
          <Minimap
            elements={{}}
            pan={c.pan}
            scale={c.scale}
            onPanChange={vi.fn()}
            viewportWidth={c.viewportWidth}
            viewportHeight={c.viewportHeight}
          />
        );
      });

      const vp = container.querySelector('[data-testid="minimap-viewport"]') as HTMLElement;
      const left = parseFloat(vp.style.left);
      const top = parseFloat(vp.style.top);
      const width = parseFloat(vp.style.width);
      const height = parseFloat(vp.style.height);

      expect(left).toBeGreaterThanOrEqual(0);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(width).toBeGreaterThanOrEqual(10);
      expect(height).toBeGreaterThanOrEqual(10);
      expect(left + width).toBeLessThanOrEqual(160);
      expect(top + height).toBeLessThanOrEqual(100);
    }

    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
