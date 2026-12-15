import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { CanvasElement } from '@catnoted/shared';
import { CanvasProperties } from '../CanvasProperties.js';

describe('CanvasProperties Component Tests', () => {
  it('shows active border styles and disables nudge when element is locked', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onUpdateElement = vi.fn();

    const noteEl: CanvasElement = {
      id: 'n1',
      type: 'note',
      x: 100,
      y: 100,
      width: 180,
      height: 180,
      zIndex: 10,
      rotation: 0,
      borderStyle: 'dashed',
      locked: true,
    };

    await act(async () => {
      createRoot(container).render(
        <CanvasProperties
          selectedElements={[noteEl]}
          onUpdateElement={onUpdateElement}
          elements={{ n1: noteEl }}
        />
      );
    });

    const dashedBtn = container.querySelector('button[aria-label="Dashed border"]') as HTMLButtonElement;
    const solidBtn = container.querySelector('button[aria-label="Solid border"]') as HTMLButtonElement;
    expect(dashedBtn.getAttribute('aria-pressed')).toBe('true');
    expect(solidBtn.getAttribute('aria-pressed')).toBe('false');

    const upBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Up'
    ) as HTMLButtonElement;
    expect(upBtn.disabled).toBe(true);
    await act(async () => {
      upBtn.click();
    });
    expect(onUpdateElement).not.toHaveBeenCalled();

    // Color swatch updates note color
    const amberBtn = container.querySelector('button[aria-label="Set color to bg-amber-100"]') as HTMLButtonElement;
    await act(async () => {
      amberBtn.click();
    });
    expect(onUpdateElement).toHaveBeenCalledWith('n1', { color: 'bg-amber-100' });

    document.body.removeChild(container);
  });

  it('renders connector color, borderStyle, opacity, and lock controls', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onUpdateElement = vi.fn();

    const connEl: CanvasElement = {
      id: 'conn1',
      type: 'connector',
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      zIndex: 1,
      rotation: 0,
      connector: { id: 'conn1', from: 'a', to: 'b', type: 'bezier' },
    };

    await act(async () => {
      createRoot(container).render(
        <CanvasProperties
          selectedElements={[connEl]}
          onUpdateElement={onUpdateElement}
          elements={{ conn1: connEl }}
        />
      );
    });

    const blueBtn = container.querySelector('button[aria-label="Set connector color to Blue"]') as HTMLButtonElement;
    await act(async () => {
      blueBtn.click();
    });
    expect(onUpdateElement).toHaveBeenCalledWith('conn1', {
      connector: { id: 'conn1', from: 'a', to: 'b', type: 'bezier', color: '#3b82f6' },
    });

    const dashedBtn = container.querySelector('button[aria-label="Dashed border"]') as HTMLButtonElement;
    await act(async () => {
      dashedBtn.click();
    });
    expect(onUpdateElement).toHaveBeenCalledWith('conn1', { borderStyle: 'dashed' });

    document.body.removeChild(container);
  });
});
