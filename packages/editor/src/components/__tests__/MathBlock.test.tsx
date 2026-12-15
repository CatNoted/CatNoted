import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MathBlock } from '../MathBlock.js';

describe('MathBlock Component Tests', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders LaTeX using KaTeX in displayMode when previewing', () => {
    const { container } = render(
      <MathBlock
        id="m-1"
        content={'\\frac{a}{b}'}
        onChange={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(container.querySelector('.katex-display')).not.toBeNull();
    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.textContent).not.toContain('$$');
  });

  it('toggles between edit and preview modes and handles invalid LaTeX without throwing', () => {
    const Wrapper = () => {
      const [content, setContent] = useState('');
      return (
        <MathBlock
          id="m-2"
          content={content}
          onChange={setContent}
          onDelete={vi.fn()}
        />
      );
    };

    const { container } = render(<Wrapper />);

    // Starts in edit mode when content is empty
    const textarea = screen.getByLabelText('LaTeX formula input') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '\\int_0^1 x^2 dx' } });

    // Switch to preview
    fireEvent.click(screen.getByRole('button', { name: 'Preview math formula' }));
    expect(screen.queryByLabelText('LaTeX formula input')).toBeNull();
    expect(container.querySelector('.katex-display')).not.toBeNull();

    // Switch back to edit and enter invalid LaTeX (throwOnError: false)
    fireEvent.click(screen.getByRole('button', { name: 'Edit math formula' }));
    const editor = screen.getByLabelText('LaTeX formula input') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: '\\frac{1}{' } });

    fireEvent.click(screen.getByRole('button', { name: 'Preview math formula' }));
    expect(container.querySelector('.katex-error')).not.toBeNull();
  });
});
