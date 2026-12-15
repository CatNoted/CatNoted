import React, { useState } from 'react';
import { KanbanColumn } from '@catnoted/shared';
import { Plus, Trash2, GripVertical, GripHorizontal, Columns } from 'lucide-react';

export interface KanbanBlockProps {
  id: string;
  title?: string;
  columns?: KanbanColumn[];
  onUpdateProps: (props: { kanbanTitle?: string; columns?: KanbanColumn[] }) => void;
  onUpdateContent?: (content: string) => void;
  onDelete?: () => void;
}

const DEFAULT_COLUMNS: KanbanColumn[] = [
  {
    id: 'col-todo',
    title: 'To Do',
    cards: [
      { id: 'card-1', title: 'Draft project proposal' },
      { id: 'card-2', title: 'Review mockups' },
    ],
  },
  {
    id: 'col-progress',
    title: 'In Progress',
    cards: [{ id: 'card-3', title: 'Implement core editor features' }],
  },
  {
    id: 'col-done',
    title: 'Done',
    cards: [{ id: 'card-4', title: 'Setup monorepo workspace' }],
  },
];

export const KanbanBlock: React.FC<KanbanBlockProps> = ({
  id: _id,
  title = '',
  columns,
  onUpdateProps,
  onUpdateContent,
  onDelete: _onDelete,
}) => {
  const currentColumns = columns !== undefined ? columns : DEFAULT_COLUMNS;
  const boardTitle = title || '';

  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [draggedCardColId, setDraggedCardColId] = useState<string | null>(null);
  const [draggedColId, setDraggedColId] = useState<string | null>(null);

  // Drag over states to apply visual styling
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  const handleBoardTitleChange = (newTitle: string) => {
    onUpdateProps({ kanbanTitle: newTitle });
    if (onUpdateContent) {
      onUpdateContent(newTitle);
    }
  };

  // Columns Actions
  const handleAddColumn = () => {
    const newColId = `col-${Math.random().toString(36).substring(2, 6)}`;
    const updated = [
      ...currentColumns,
      {
        id: newColId,
        title: 'New Column',
        cards: [],
      },
    ];
    onUpdateProps({ columns: updated });
  };

  const handleRenameColumn = (colId: string, newTitle: string) => {
    const updated = currentColumns.map((col) =>
      col.id === colId ? { ...col, title: newTitle } : col
    );
    onUpdateProps({ columns: updated });
  };

  const handleDeleteColumn = (colId: string) => {
    const updated = currentColumns.filter((col) => col.id !== colId);
    onUpdateProps({ columns: updated });
  };

  // Cards Actions
  const handleAddCard = (colId: string) => {
    const newCardId = `card-${Math.random().toString(36).substring(2, 6)}`;
    const updated = currentColumns.map((col) => {
      if (col.id === colId) {
        return {
          ...col,
          cards: [...col.cards, { id: newCardId, title: 'New Card' }],
        };
      }
      return col;
    });
    onUpdateProps({ columns: updated });
  };

  const handleRenameCard = (colId: string, cardId: string, newTitle: string) => {
    const updated = currentColumns.map((col) => {
      if (col.id === colId) {
        return {
          ...col,
          cards: col.cards.map((card) =>
            card.id === cardId ? { ...card, title: newTitle } : card
          ),
        };
      }
      return col;
    });
    onUpdateProps({ columns: updated });
  };

  const handleDeleteCard = (colId: string, cardId: string) => {
    const updated = currentColumns.map((col) => {
      if (col.id === colId) {
        return {
          ...col,
          cards: col.cards.filter((card) => card.id !== cardId),
        };
      }
      return col;
    });
    onUpdateProps({ columns: updated });
  };

  // HTML5 Drag and Drop handlers for Columns (initiated strictly via grip handle)
  const handleColDragStart = (e: React.DragEvent<HTMLElement>, colId: string) => {
    e.stopPropagation();
    setDraggedColId(colId);
    if (e.dataTransfer) {
      e.dataTransfer.setData('type', 'column');
      e.dataTransfer.setData('columnId', colId);
      e.dataTransfer.effectAllowed = 'move';
      const colEl = e.currentTarget.closest('[data-kanban-col]');
      if (colEl && typeof e.dataTransfer.setDragImage === 'function') {
        e.dataTransfer.setDragImage(colEl, 24, 24);
      }
    }
  };

  const handleColDragOver = (e: React.DragEvent, colId: string) => {
    e.preventDefault();
    if (draggedColId && draggedColId !== colId) {
      setDragOverColId(colId);
    }
  };

  const handleColDrop = (e: React.DragEvent, targetColId: string) => {
    e.preventDefault();
    setDragOverColId(null);
    const type = e.dataTransfer?.getData('type') || (draggedColId ? 'column' : '');

    if (type === 'column') {
      const colId = e.dataTransfer?.getData('columnId') || draggedColId;
      if (!colId || colId === targetColId) {
        setDraggedColId(null);
        return;
      }

      const sourceIndex = currentColumns.findIndex((c) => c.id === colId);
      const targetIndex = currentColumns.findIndex((c) => c.id === targetColId);
      if (sourceIndex === -1 || targetIndex === -1) {
        setDraggedColId(null);
        return;
      }

      const updated = [...currentColumns];
      const [removed] = updated.splice(sourceIndex, 1);
      updated.splice(targetIndex, 0, removed);

      onUpdateProps({ columns: updated });
      setDraggedColId(null);
    }
  };

  // HTML5 Drag and Drop handlers for Cards (initiated via card grip handle)
  const handleCardDragStart = (
    e: React.DragEvent<HTMLElement>,
    cardId: string,
    colId: string
  ) => {
    e.stopPropagation();
    setDraggedCardId(cardId);
    setDraggedCardColId(colId);
    if (e.dataTransfer) {
      e.dataTransfer.setData('type', 'card');
      e.dataTransfer.setData('cardId', cardId);
      e.dataTransfer.setData('sourceColumnId', colId);
      e.dataTransfer.effectAllowed = 'move';
      const cardEl = e.currentTarget.closest('[data-kanban-card]');
      if (cardEl && typeof e.dataTransfer.setDragImage === 'function') {
        e.dataTransfer.setDragImage(cardEl, 16, 16);
      }
    }
  };

  const handleCardDragOver = (e: React.DragEvent, colId: string, cardId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedCardId) {
      if (cardId && draggedCardId !== cardId) {
        setDragOverCardId(cardId);
      }
      setDragOverColId(colId);
    }
  };

  const handleCardDrop = (e: React.DragEvent, targetColId: string, targetCardId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverColId(null);
    setDragOverCardId(null);

    const type = e.dataTransfer?.getData('type') || (draggedCardId ? 'card' : '');
    if (type === 'card') {
      const cardId = e.dataTransfer?.getData('cardId') || draggedCardId;
      const fromColId = e.dataTransfer?.getData('sourceColumnId') || draggedCardColId;

      if (!cardId || !fromColId) {
        setDraggedCardId(null);
        setDraggedCardColId(null);
        return;
      }

      const updated = currentColumns.map((col) => ({
        ...col,
        cards: [...col.cards],
      }));

      const sourceCol = updated.find((c) => c.id === fromColId);
      if (!sourceCol) {
        setDraggedCardId(null);
        setDraggedCardColId(null);
        return;
      }

      const cardIdx = sourceCol.cards.findIndex((c) => c.id === cardId);
      if (cardIdx === -1) {
        setDraggedCardId(null);
        setDraggedCardColId(null);
        return;
      }

      const targetCol = updated.find((c) => c.id === targetColId);
      if (!targetCol) {
        setDraggedCardId(null);
        setDraggedCardColId(null);
        return;
      }

      let targetIdx = targetCol.cards.length;
      if (targetCardId) {
        targetIdx = targetCol.cards.findIndex((c) => c.id === targetCardId);
        if (targetIdx === -1) {
          targetIdx = targetCol.cards.length;
        }
      }

      const [movedCard] = sourceCol.cards.splice(cardIdx, 1);
      targetCol.cards.splice(targetIdx, 0, movedCard);

      onUpdateProps({ columns: updated });
      setDraggedCardId(null);
      setDraggedCardColId(null);
    }
  };

  const handleDragEnd = () => {
    setDraggedColId(null);
    setDraggedCardId(null);
    setDraggedCardColId(null);
    setDragOverColId(null);
    setDragOverCardId(null);
  };

  return (
    <div className="w-full my-6 p-4 rounded-2xl border border-border bg-muted/20 bg-card/30 shadow-sm select-none">
      {/* Board Header */}
      <div className="flex items-center gap-2 mb-4 group/header">
        <Columns className="w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          value={boardTitle}
          aria-label="Board title"
          onMouseDown={(e) => e.stopPropagation()}
          onDragStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onChange={(e) => handleBoardTitleChange(e.target.value)}
          placeholder="Untitled Kanban Board"
          className="text-sm font-semibold bg-transparent text-foreground border-none outline-none focus-visible:ring-1 focus-visible:ring-border rounded px-1.5 py-0.5 placeholder:text-muted-foreground w-64 transition-all"
        />
        <button
          type="button"
          onClick={handleAddColumn}
          className="ml-auto flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors border border-dashed border-border"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Column</span>
        </button>
      </div>

      {/* Columns Container */}
      {currentColumns.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 border border-dashed border-border rounded-xl text-xs text-muted-foreground gap-2">
          <p>No columns yet.</p>
          <button
            type="button"
            onClick={handleAddColumn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card text-foreground hover:bg-muted transition-colors font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add First Column</span>
          </button>
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin">
          {currentColumns.map((col) => {
            const isOverCol = dragOverColId === col.id && Boolean(draggedColId);

            return (
              <div
                key={col.id}
                data-kanban-col={col.id}
                onDragOver={(e) => handleColDragOver(e, col.id)}
                onDrop={(e) => {
                  const type =
                    e.dataTransfer?.getData('type') ||
                    (draggedColId ? 'column' : draggedCardId ? 'card' : '');
                  if (type === 'column') {
                    handleColDrop(e, col.id);
                  } else if (type === 'card') {
                    handleCardDrop(e, col.id);
                  }
                }}
                onDragEnd={handleDragEnd}
                className={`flex-shrink-0 w-64 min-w-0 rounded-xl border p-3 flex flex-col max-h-[420px] transition-all ${
                  draggedColId === col.id
                    ? 'opacity-40 border-border bg-transparent'
                    : isOverCol
                    ? 'border-primary bg-muted'
                    : 'border-border bg-muted/40'
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center gap-1.5 mb-3 group/col-header">
                  <span
                    role="button"
                    tabIndex={0}
                    draggable
                    aria-label={`Drag column ${col.title}`}
                    title="Drag to reorder column"
                    onDragStart={(e) => handleColDragStart(e, col.id)}
                    onDragEnd={handleDragEnd}
                    className="cursor-grab active:cursor-grabbing p-0.5 rounded text-muted-foreground hover:bg-muted transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-border"
                  >
                    <GripHorizontal className="w-3.5 h-3.5" />
                  </span>

                  <input
                    type="text"
                    value={col.title}
                    aria-label="Column name"
                    onMouseDown={(e) => e.stopPropagation()}
                    onDragStart={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onChange={(e) => handleRenameColumn(col.id, e.target.value)}
                    placeholder="Column Name"
                    className="text-xs font-semibold bg-transparent text-foreground border-none outline-none focus-visible:ring-1 focus-visible:ring-border rounded px-1 py-0.5 placeholder:text-muted-foreground flex-1 min-w-0 shrink transition-colors focus-visible:bg-background"
                  />

                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">
                    {col.cards.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDeleteColumn(col.id)}
                    className="opacity-100 md:opacity-0 md:group-hover/col-header:opacity-100 focus-visible:opacity-100 p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                    title="Delete column"
                    aria-label="Delete column"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                {/* Cards List */}
                <div
                  className="flex-1 overflow-y-auto space-y-2 min-h-[80px] pb-2 scrollbar-none"
                  onDragOver={(e) => handleCardDragOver(e, col.id)}
                  onDrop={(e) => {
                    const type = e.dataTransfer?.getData('type') || (draggedCardId ? 'card' : '');
                    if (type === 'card') {
                      handleCardDrop(e, col.id);
                    }
                  }}
                >
                  {col.cards.map((card) => {
                    const isCardDragged = draggedCardId === card.id;
                    const isCardOver = dragOverCardId === card.id;

                    return (
                      <div
                        key={card.id}
                        data-kanban-card={card.id}
                        onDragOver={(e) => handleCardDragOver(e, col.id, card.id)}
                        onDrop={(e) => {
                          const type =
                            e.dataTransfer?.getData('type') || (draggedCardId ? 'card' : '');
                          if (type === 'card') {
                            handleCardDrop(e, col.id, card.id);
                          }
                        }}
                        onDragEnd={handleDragEnd}
                        className={`group/card relative rounded-lg border p-2.5 flex flex-col gap-1.5 shadow-sm transition-all ${
                          isCardDragged
                            ? 'opacity-35 border-border bg-transparent shadow-none'
                            : isCardOver
                            ? 'border-primary ring-2 ring-primary/20 bg-muted scale-[0.98]'
                            : 'border-border/60 bg-card hover:border-border/50'
                        }`}
                      >
                        <div className="flex items-start gap-1.5">
                          <span
                            draggable
                            onDragStart={(e) => handleCardDragStart(e, card.id, col.id)}
                            onDragEnd={handleDragEnd}
                            className="cursor-grab active:cursor-grabbing p-0.5 rounded text-muted-foreground hover:bg-muted transition-colors mt-0.5 flex-shrink-0 opacity-100 md:opacity-0 md:group-hover/card:opacity-100 group-focus-within/card:opacity-100 focus-visible:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-border"
                            tabIndex={0}
                            role="button"
                            aria-label={`Drag card ${card.title}`}
                            aria-roledescription="sortable"
                          >
                            <GripVertical className="w-3 h-3" />
                          </span>

                          <textarea
                            rows={1}
                            value={card.title}
                            onMouseDown={(e) => e.stopPropagation()}
                            onDragStart={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onChange={(e) => handleRenameCard(col.id, card.id, e.target.value)}
                            placeholder="Card Title"
                            className="w-full resize-none text-[11px] leading-relaxed bg-transparent text-foreground border-none outline-none focus-visible:ring-1 focus-visible:ring-border rounded p-0.5 placeholder:text-muted-foreground focus-visible:bg-muted transition-all"
                            style={{ height: 'auto' }}
                            onInput={(e) => {
                              const target = e.target as HTMLTextAreaElement;
                              target.style.height = 'auto';
                              target.style.height = `${target.scrollHeight}px`;
                            }}
                          />

                          <button
                            type="button"
                            onClick={() => handleDeleteCard(col.id, card.id)}
                            className="opacity-100 md:opacity-0 md:group-hover/card:opacity-100 focus-visible:opacity-100 p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive transition-all cursor-pointer flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
                            title="Delete card"
                            aria-label="Delete card"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {col.cards.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-4 border border-dashed border-border rounded-lg text-muted-foreground text-[10px]">
                      Empty Column
                    </div>
                  )}
                </div>

                {/* Add Card Button */}
                <button
                  type="button"
                  onClick={() => handleAddCard(col.id)}
                  className="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors border border-transparent hover:border-border"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Card</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

