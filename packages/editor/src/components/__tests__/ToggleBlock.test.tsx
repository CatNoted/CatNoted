import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ToggleBlock } from '../ToggleBlock.js';

describe('ToggleBlock Component Tests', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders, adds, edits, and deletes persisted nested child items', () => {
    const onUpdatePropsSpy = vi.fn();

    const Wrapper = () => {
      const [content, setContent] = useState('FAQ Section');
      const [expanded, setExpanded] = useState(true);
      const [childItems, setChildItems] = useState<string[]>(['Initial detail']);

      return (
        <ToggleBlock
          id="toggle-1"
          content={content}
          expanded={expanded}
          childItems={childItems}
          onChange={setContent}
          onUpdateProps={(props) => {
            onUpdatePropsSpy(props);
            if (props.expanded !== undefined) setExpanded(props.expanded);
            if (props.childItems !== undefined) setChildItems(props.childItems);
          }}
          onEnter={vi.fn()}
          onBackspace={vi.fn()}
          onFocus={vi.fn()}
        />
      );
    };

    render(<Wrapper />);

    const item1 = screen.getByLabelText('Toggle item 1') as HTMLInputElement;
    expect(item1.value).toBe('Initial detail');

    // Edit existing nested item
    fireEvent.change(item1, { target: { value: 'Updated detail' } });
    expect(onUpdatePropsSpy).toHaveBeenLastCalledWith({ childItems: ['Updated detail'] });

    // Add a new nested item
    fireEvent.click(screen.getByRole('button', { name: 'Add nested item' }));
    expect(onUpdatePropsSpy).toHaveBeenLastCalledWith({ childItems: ['Updated detail', ''] });

    const item2 = screen.getByLabelText('Toggle item 2') as HTMLInputElement;
    fireEvent.change(item2, { target: { value: 'Second detail' } });
    expect(onUpdatePropsSpy).toHaveBeenLastCalledWith({
      childItems: ['Updated detail', 'Second detail'],
    });

    // Remove first item
    fireEvent.click(screen.getByRole('button', { name: 'Remove toggle item 1' }));
    expect(onUpdatePropsSpy).toHaveBeenLastCalledWith({ childItems: ['Second detail'] });

    // Collapse hides nested items but preserves state; re-expand restores
    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));
    expect(screen.queryByLabelText('Toggle item 1')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect((screen.getByLabelText('Toggle item 1') as HTMLInputElement).value).toBe('Second detail');
  });

  it('supports Enter to add a nested item and Backspace on empty item to remove it', () => {
    const onUpdateProps = vi.fn();

    render(
      <ToggleBlock
        id="toggle-2"
        content="Checklist"
        expanded={true}
        onChange={vi.fn()}
        onUpdateProps={onUpdateProps}
        onEnter={vi.fn()}
        onBackspace={vi.fn()}
        onFocus={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add nested item' }));
    const firstInput = screen.getByLabelText('Toggle item 1') as HTMLInputElement;
    fireEvent.change(firstInput, { target: { value: 'Point A' } });

    // Enter inserts a new item below
    fireEvent.keyDown(firstInput, { key: 'Enter' });
    const secondInput = screen.getByLabelText('Toggle item 2') as HTMLInputElement;
    expect(secondInput.value).toBe('');

    // Backspace on empty second item removes it
    fireEvent.keyDown(secondInput, { key: 'Backspace' });
    expect(screen.queryByLabelText('Toggle item 2')).toBeNull();
    expect(onUpdateProps).toHaveBeenLastCalledWith({ childItems: ['Point A'] });
  });
});
