import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Plus,
  Table as TableIcon,
  Trash2,
} from 'lucide-react';

export interface TableBlockProps {
  id: string;
  rows?: string[][];
  onUpdateProps: (props: { rows?: string[][] }) => void;
  onDelete: () => void;
}

const DEFAULT_ROWS = [
  ['Header 1', 'Header 2', 'Header 3'],
  ['Row 1, Cell 1', 'Row 1, Cell 2', 'Row 1, Cell 3'],
  ['Row 2, Cell 1', 'Row 2, Cell 2', 'Row 2, Cell 3'],
];

export const TableBlock: React.FC<TableBlockProps> = ({
  id: _id,
  rows,
  onUpdateProps,
  onDelete: _onDelete,
}) => {
  const currentRows = rows && rows.length > 0 ? rows : DEFAULT_ROWS;
  const [expanded, setExpanded] = useState(false);
  const [draggedRowIdx, setDraggedRowIdx] = useState<number | null>(null);
  const [dragOverRowIdx, setDragOverRowIdx] = useState<number | null>(null);

  const maxVisibleRows = 6;
  const hasMoreRows = currentRows.length > maxVisibleRows + 1;
  const visibleBodyRows = expanded
    ? currentRows.slice(1)
    : currentRows.slice(1, maxVisibleRows + 1);

  const handleCellChange = (rIndex: number, cIndex: number, value: string) => {
    const updated = currentRows.map((row, r) =>
      row.map((cell, c) => (r === rIndex && c === cIndex ? value : cell))
    );
    onUpdateProps({ rows: updated });
  };

  const handleAddRow = () => {
    const colCount = currentRows[0]?.length || 3;
    const newRow = Array<string>(colCount).fill('');
    onUpdateProps({ rows: [...currentRows, newRow] });
  };

  const handleDeleteRow = (rowIdx: number) => {
    if (rowIdx < 1 || rowIdx >= currentRows.length) return;
    const updated = currentRows.filter((_, r) => r !== rowIdx);
    onUpdateProps({ rows: updated });
  };

  const handleMoveRow = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx < 1 ||
      toIdx < 1 ||
      fromIdx >= currentRows.length ||
      toIdx >= currentRows.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    const updated = [...currentRows];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    onUpdateProps({ rows: updated });
  };

  const handleAddColumn = () => {
    const updated = currentRows.map((row, i) => [
      ...row,
      i === 0 ? `Header ${row.length + 1}` : '',
    ]);
    onUpdateProps({ rows: updated });
  };

  const handleRemoveColumn = (cIndex: number) => {
    if ((currentRows[0]?.length ?? 0) <= 1) return;
    const updated = currentRows.map((row) => row.filter((_, c) => c !== cIndex));
    onUpdateProps({ rows: updated });
  };

  const handleRowDragStart = (e: React.DragEvent<HTMLElement>, rowIdx: number) => {
    setDraggedRowIdx(rowIdx);
    e.dataTransfer?.setData('text/plain', String(rowIdx));
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      const rowEl = e.currentTarget.closest('tr');
      if (rowEl && typeof e.dataTransfer.setDragImage === 'function') {
        e.dataTransfer.setDragImage(rowEl, 16, 16);
      }
    }
  };

  const handleRowDragOver = (e: React.DragEvent<HTMLTableRowElement>, rowIdx: number) => {
    e.preventDefault();
    if (draggedRowIdx !== null && draggedRowIdx !== rowIdx) {
      setDragOverRowIdx(rowIdx);
    }
  };

  const handleRowDrop = (e: React.DragEvent<HTMLTableRowElement>, targetRowIdx: number) => {
    e.preventDefault();
    const raw = e.dataTransfer?.getData('text/plain');
    const parsed = raw ? Number(raw) : NaN;
    const fromIdx = Number.isInteger(parsed) && parsed >= 1 ? parsed : draggedRowIdx;
    if (fromIdx !== null) {
      handleMoveRow(fromIdx, targetRowIdx);
    }
    setDraggedRowIdx(null);
    setDragOverRowIdx(null);
  };

  const handleRowDragEnd = () => {
    setDraggedRowIdx(null);
    setDragOverRowIdx(null);
  };

  const headerColCount = currentRows[0]?.length || 0;

  return (
    <div>
      <div className="w-full my-3 overflow-x-auto select-none group/table">
        <div className="flex items-center justify-between pb-1.5 mb-1.5 text-xs text-muted-foreground font-mono">
          <span className="flex items-center gap-1.5 font-semibold text-foreground">
            <TableIcon className="w-3.5 h-3.5" />
            Table ({currentRows.length}x{headerColCount})
          </span>
          <div className="flex items-center gap-2 opacity-100 md:opacity-0 md:group-hover/table:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={handleAddRow}
              className="px-2 py-0.5 rounded bg-card border border-border text-muted-foreground hover:text-foreground text-[11px] font-medium flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3 h-3" /> Row
            </button>
            <button
              type="button"
              onClick={handleAddColumn}
              className="px-2 py-0.5 rounded bg-card border border-border text-muted-foreground hover:text-foreground text-[11px] font-medium flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3 h-3" /> Column
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-border overflow-hidden text-xs shadow-sm bg-card">
          <div className="min-w-full overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b border-border">
                  <th
                    scope="col"
                    className="w-24 p-1 border-r border-border text-center align-middle font-normal text-muted-foreground"
                    aria-label="Row actions"
                  />
                  {currentRows[0]?.map((cell, cIndex) => (
                    <th
                      key={cIndex}
                      scope="col"
                      className="p-3 border-r border-border last:border-r-0 text-left text-[12px] font-semibold tracking-tight text-foreground relative group/th"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={cell}
                          aria-label={`Column ${cIndex + 1} header`}
                          onChange={(e) => handleCellChange(0, cIndex, e.target.value)}
                          className="w-full bg-transparent font-semibold text-foreground outline-none focus-visible:ring-1 focus-visible:ring-border rounded px-0.5 placeholder:text-muted-foreground"
                        />
                      </div>
                      {headerColCount > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveColumn(cIndex)}
                          className="absolute right-1 top-1 opacity-100 md:opacity-0 md:group-hover/th:opacity-100 focus-visible:opacity-100 p-0.5 text-muted-foreground hover:text-destructive transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive rounded"
                          title="Remove column"
                          aria-label="Remove column"
                        >
                          ×
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleBodyRows.length > 0 ? (
                  visibleBodyRows.map((row, rIdx) => {
                    const actualRowIdx = rIdx + 1;
                    const isDragged = draggedRowIdx === actualRowIdx;
                    const isDragOver = dragOverRowIdx === actualRowIdx && !isDragged;
                    const isFirstBodyRow = actualRowIdx === 1;
                    const isLastBodyRow = actualRowIdx === currentRows.length - 1;

                    return (
                      <tr
                        key={actualRowIdx}
                        onDragOver={(e) => handleRowDragOver(e, actualRowIdx)}
                        onDrop={(e) => handleRowDrop(e, actualRowIdx)}
                        onDragEnd={handleRowDragEnd}
                        className={`group/row border-b border-border last:border-b-0 hover:bg-muted/50 transition-colors ${
                          isDragged ? 'opacity-40' : ''
                        } ${isDragOver ? 'border-t-2 border-t-primary bg-muted/60' : ''}`}
                      >
                        <td className="w-24 px-1 py-1 border-r border-border text-center align-middle whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-0.5 opacity-100 md:opacity-0 md:group-hover/row:opacity-100 group-focus-within/row:opacity-100 transition-opacity">
                            <span
                              role="button"
                              tabIndex={0}
                              draggable
                              onDragStart={(e) => handleRowDragStart(e, actualRowIdx)}
                              title="Drag to reorder row"
                              aria-label="Drag to reorder row"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-border"
                            >
                              <GripHorizontal className="w-3.5 h-3.5" />
                            </span>
                            <button
                              type="button"
                              onClick={() => handleMoveRow(actualRowIdx, actualRowIdx - 1)}
                              disabled={isFirstBodyRow}
                              title="Move row up"
                              aria-label="Move row up"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-border"
                            >
                              <ChevronUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveRow(actualRowIdx, actualRowIdx + 1)}
                              disabled={isLastBodyRow}
                              title="Move row down"
                              aria-label="Move row down"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-border"
                            >
                              <ChevronDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(actualRowIdx)}
                              title="Delete row"
                              aria-label="Delete row"
                              className="p-0.5 rounded text-muted-foreground hover:text-destructive hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="p-3 border-r border-border last:border-r-0 align-top"
                          >
                            <input
                              type="text"
                              value={cell}
                              aria-label={`Row ${actualRowIdx} column ${cIdx + 1}`}
                              onChange={(e) => handleCellChange(actualRowIdx, cIdx, e.target.value)}
                              className="w-full bg-transparent text-foreground outline-none focus-visible:ring-1 focus-visible:ring-border rounded px-0.5 placeholder:text-muted-foreground transition-colors"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={headerColCount + 1}
                      className="p-3 text-center text-muted-foreground italic"
                    >
                      No body rows. Click &quot;+ Row&quot; to add a row.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {hasMoreRows && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="w-full flex items-center justify-center gap-1 py-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors border-t border-border hover:bg-muted"
              aria-expanded={expanded}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
              {expanded ? 'Show fewer rows' : `Show ${currentRows.length - 1 - maxVisibleRows} more rows`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

