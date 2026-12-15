import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { TableBlock } from '../TableBlock.js';

describe('TableBlock Component Tests', () => {
  afterEach(() => {
    cleanup();
  });

  it('aligns thead leading spacer th with tbody leading grip td', () => {
    const rows = [
      ['Col A', 'Col B', 'Col C'],
      ['A1', 'B1', 'C1'],
      ['A2', 'B2', 'C2'],
    ];

    const { container } = render(
      <TableBlock id="t-1" rows={rows} onUpdateProps={vi.fn()} onDelete={vi.fn()} />
    );

    const headerCells = container.querySelectorAll('thead tr th');
    const firstBodyCells = container.querySelectorAll('tbody tr:first-child td');

    expect(headerCells.length).toBe(4);
    expect(firstBodyCells.length).toBe(4);
    expect(headerCells[0].getAttribute('aria-label')).toBe('Row actions');
  });

  it('supports moving rows up and down and deleting rows', () => {
    const initialRows = [
      ['Name', 'Role'],
      ['Alice', 'Engineer'],
      ['Bob', 'Designer'],
    ];

    const Wrapper = () => {
      const [rows, setRows] = useState(initialRows);
      return (
        <TableBlock
          id="t-2"
          rows={rows}
          onUpdateProps={(p) => {
            if (p.rows) setRows(p.rows);
          }}
          onDelete={vi.fn()}
        />
      );
    };

    const { container } = render(<Wrapper />);

    const moveDownBtns = screen.getAllByRole('button', { name: 'Move row down' });
    const moveUpBtns = screen.getAllByRole('button', { name: 'Move row up' });

    expect((moveUpBtns[0] as HTMLButtonElement).disabled).toBe(true);
    expect((moveDownBtns[1] as HTMLButtonElement).disabled).toBe(true);

    // Move first body row (Alice) down
    fireEvent.click(moveDownBtns[0]);

    const row1Name = container.querySelector('input[aria-label="Row 1 column 1"]') as HTMLInputElement;
    const row2Name = container.querySelector('input[aria-label="Row 2 column 1"]') as HTMLInputElement;
    expect(row1Name.value).toBe('Bob');
    expect(row2Name.value).toBe('Alice');

    // Move Bob down / Alice back up
    fireEvent.click(screen.getAllByRole('button', { name: 'Move row up' })[1]);
    expect((container.querySelector('input[aria-label="Row 1 column 1"]') as HTMLInputElement).value).toBe('Alice');

    // Delete first body row (Alice)
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete row' })[0]);
    expect(container.querySelectorAll('tbody tr').length).toBe(1);
    expect((container.querySelector('input[aria-label="Row 1 column 1"]') as HTMLInputElement).value).toBe('Bob');
  });

  it('supports dragging a row grip to reorder rows', () => {
    const onUpdateProps = vi.fn();
    const rows = [
      ['Header 1', 'Header 2'],
      ['R1', 'V1'],
      ['R2', 'V2'],
    ];

    const { container } = render(
      <TableBlock id="t-3" rows={rows} onUpdateProps={onUpdateProps} onDelete={vi.fn()} />
    );

    const grips = screen.getAllByLabelText('Drag to reorder row');
    const bodyRows = container.querySelectorAll('tbody tr');

    fireEvent.dragStart(grips[0]);
    fireEvent.dragOver(bodyRows[1]);
    fireEvent.drop(bodyRows[1]);

    expect(onUpdateProps).toHaveBeenCalledWith({
      rows: [
        ['Header 1', 'Header 2'],
        ['R2', 'V2'],
        ['R1', 'V1'],
      ],
    });
  });
});
