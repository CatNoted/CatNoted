import React, { useRef, useEffect, useState } from 'react';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';

export interface ToggleBlockProps {
  id: string;
  content: string;
  expanded?: boolean;
  childItems?: string[];
  onChange: (val: string) => void;
  onUpdateProps: (props: { expanded?: boolean; childItems?: string[] }) => void;
  onEnter: () => void;
  onBackspace: () => void;
  onFocus: () => void;
  focusOnMount?: boolean;
}

export const ToggleBlock: React.FC<ToggleBlockProps> = ({
  id: _id,
  content,
  expanded = true,
  childItems,
  onChange,
  onUpdateProps,
  onEnter,
  onBackspace,
  onFocus,
  focusOnMount,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const childInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const pendingFocusIdxRef = useRef<number | null>(null);

  const [localItems, setLocalItems] = useState<string[]>(() =>
    Array.isArray(childItems) ? childItems : []
  );

  useEffect(() => {
    if (Array.isArray(childItems)) {
      setLocalItems(childItems);
    }
  }, [childItems]);

  const items = Array.isArray(childItems) ? childItems : localItems;

  useEffect(() => {
    if (focusOnMount && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(content.length, content.length);
    }
  }, [focusOnMount]);

  // Handle auto-resize
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [content]);

  // Focus newly added or target child input after render
  useEffect(() => {
    if (pendingFocusIdxRef.current !== null) {
      const idx = pendingFocusIdxRef.current;
      pendingFocusIdxRef.current = null;
      if (idx === -1) {
        textareaRef.current?.focus();
      } else {
        childInputRefs.current[idx]?.focus();
      }
    }
  }, [items.length]);

  const commitItems = (nextItems: string[]) => {
    setLocalItems(nextItems);
    onUpdateProps({ childItems: nextItems });
  };

  const handleAddChild = (afterIndex?: number) => {
    const insertIdx = afterIndex !== undefined ? afterIndex + 1 : items.length;
    const next = [...items];
    next.splice(insertIdx, 0, '');
    pendingFocusIdxRef.current = insertIdx;
    commitItems(next);
  };

  const handleUpdateChild = (index: number, value: string) => {
    const next = items.map((item, idx) => (idx === index ? value : item));
    commitItems(next);
  };

  const handleRemoveChild = (index: number, moveFocus: boolean = false) => {
    const next = items.filter((_, idx) => idx !== index);
    if (moveFocus) {
      pendingFocusIdxRef.current = index > 0 ? index - 1 : -1;
    }
    commitItems(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onEnter();
    } else if (e.key === 'Backspace' && content === '') {
      e.preventDefault();
      onBackspace();
    }
  };

  const handleChildKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAddChild(idx);
    } else if (e.key === 'Backspace' && items[idx] === '') {
      e.preventDefault();
      handleRemoveChild(idx, true);
    }
  };

  return (
    <div className="flex flex-col w-full my-1 group/toggle">
      <div className="flex items-start gap-2 w-full">
        <button
          type="button"
          onClick={() => onUpdateProps({ expanded: !expanded })}
          className="w-5 h-5 flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-all duration-150 self-start mt-0.5"
          title={expanded ? 'Collapse' : 'Expand'}
          aria-label={expanded ? 'Collapse' : 'Expand'}
          aria-expanded={expanded}
        >
          <ChevronRight
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              expanded ? 'rotate-90 text-foreground' : 'text-muted-foreground'
            }`}
          />
        </button>

        <div className="flex-1 min-w-0">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={onFocus}
            placeholder="Toggle list item..."
            rows={1}
            className="w-full bg-transparent resize-none border-none outline-none focus:ring-0 p-0 text-sm font-semibold text-foreground placeholder-muted-foreground leading-relaxed"
          />
        </div>
      </div>

      {/* Nested child items inside toggle container */}
      {expanded && (
        <div className="pl-6 ml-[10px] border-l border-border mt-1 space-y-1.5">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2 group/toggle-item">
              <span
                className="w-1.5 h-1.5 rounded-full bg-muted-foreground/70 shrink-0"
                aria-hidden="true"
              />
              <input
                ref={(el) => {
                  childInputRefs.current[idx] = el;
                }}
                type="text"
                value={item}
                onChange={(e) => handleUpdateChild(idx, e.target.value)}
                onKeyDown={(e) => handleChildKeyDown(e, idx)}
                onFocus={onFocus}
                placeholder="Nested item..."
                aria-label={`Toggle item ${idx + 1}`}
                className="flex-1 min-w-0 bg-transparent border-none outline-none focus-visible:ring-1 focus-visible:ring-border rounded px-1 py-0.5 text-xs text-foreground placeholder:text-muted-foreground leading-relaxed"
              />
              <button
                type="button"
                onClick={() => handleRemoveChild(idx)}
                aria-label={`Remove toggle item ${idx + 1}`}
                title="Remove item"
                className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-muted opacity-100 md:opacity-0 md:group-hover/toggle-item:opacity-100 focus-visible:opacity-100 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={() => handleAddChild()}
            aria-label="Add nested item"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-1 py-0.5 rounded hover:bg-muted/60 transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>{items.length === 0 ? 'Add nested item' : 'Add item'}</span>
          </button>
        </div>
      )}
    </div>
  );
};

