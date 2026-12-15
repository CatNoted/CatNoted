import React, { useRef, useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { SlashCommandMenu, buildSlashCommands } from './SlashCommandMenu.js';

export interface TextBlockProps {
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  id: string;
  type?: string;
  content: string;
  onChange: (value: string) => void;
  onEnter: () => void;
  onSplit?: (before: string, after: string) => void;
  onBackspace: () => void;
  onMerge?: (content: string) => void;
  onSetType: (type: string, properties?: Record<string, unknown>) => void;
  onAddWidget: () => void;
  focusOnMount?: boolean;
  focusPosition?: 'start' | 'end' | number;
  blockType?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

const TextBlockBase: React.FC<TextBlockProps> = ({
  id,
  content,
  type: _type,
  onChange,
  onEnter,
  onSplit,
  onBackspace,
  onMerge,
  onSetType,
  onAddWidget,
  focusOnMount = false,
  focusPosition,
  blockType,
  onFocus,
  onBlur,
  onKeyDown,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Slash-command state
  const [slashActive, setSlashActive] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const [_localFocused, setLocalFocused] = useState(false);

  useEffect(() => {
    if (focusOnMount && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      const len = el.value.length;
      const pos =
        typeof focusPosition === 'number'
          ? Math.max(0, Math.min(len, focusPosition))
          : focusPosition === 'start'
            ? 0
            : len;
      el.setSelectionRange(pos, pos);
    }
  }, [focusOnMount, focusPosition]);

  // Handle auto-resize
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [content]);

  /** Compute position just below the caret / textarea */
  const getMenuPosition = useCallback(() => {
    if (!textareaRef.current) return { top: 0, left: 0 };
    const rect = textareaRef.current.getBoundingClientRect();
    return {
      top: rect.bottom + 4,
      left: rect.left,
    };
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    onChange(val);

    // Detect slash at the very start of the block
    const cursorPos = e.target.selectionStart ?? val.length;
    const textBeforeCursor = val.slice(0, cursorPos);

    // Find the slash at the start of the text (allowing leading whitespace)
    const slashMatch = textBeforeCursor.match(/^\s*\/(\S*)$/);

    if (slashMatch) {
      const query = slashMatch[1]; // text after the slash (group 1)
      setSlashQuery(query);
      setMenuPos(getMenuPosition());
      setSlashActive(true);
    } else {
      setSlashActive(false);
      setSlashQuery('');
    }
  };

  const closeMenu = useCallback(() => {
    setSlashActive(false);
    setSlashQuery('');
  }, []);

  /** When user picks a command, strip the "/" + query from content */
  const handleSetType = useCallback(
    (type: string, properties?: Record<string, unknown>) => {
      // Remove the slash trigger text from content
      const cleaned = content.replace(/^\s*\/\S*\s*/, '');
      onChange(cleaned);
      onSetType(type, properties);
      closeMenu();
    },
    [content, onChange, onSetType, closeMenu]
  );

  const handleAddWidget = useCallback(() => {
    const cleaned = content.replace(/^\s*\/\S*\s*/, '');
    onChange(cleaned);
    onAddWidget();
    closeMenu();
  }, [content, onChange, onAddWidget, closeMenu]);

  const slashCommands = buildSlashCommands({
    onSetType: handleSetType,
    onAddWidget: handleAddWidget,
    onClose: closeMenu,
  });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;

    // Let the slash menu consume Enter/Arrow keys when open
    if (slashActive) {
      if (['Enter', 'ArrowUp', 'ArrowDown', 'Escape'].includes(e.key)) {
        // The SlashCommandMenu handles these via window keydown (capture phase)
        return;
      }
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        closeMenu();
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (blockType === 'bullet') {
        const textarea = textareaRef.current;
        if (textarea) {
          const start = textarea.selectionStart;
          const end = textarea.selectionEnd;

          const textBefore = content.substring(0, start);
          const textAfter = content.substring(end);

          const lastNewline = textBefore.lastIndexOf('\n');
          const nextNewline = textAfter.indexOf('\n');

          const currentLineStart = lastNewline === -1 ? 0 : lastNewline + 1;
          const currentLineEnd = nextNewline === -1 ? content.length : start + nextNewline;

          const currentLineText = content.substring(currentLineStart, currentLineEnd);

          if (currentLineText.trim() === '') {
            // Current line is empty, so we breakout
            let cleanedContent = content;
            if (lastNewline !== -1) {
              cleanedContent = content.substring(0, lastNewline) + textAfter;
            } else {
              cleanedContent = textAfter;
            }

            onChange(cleanedContent);
            onEnter();
          } else {
            // Insert a newline at cursor position
            const newContent = textBefore + '\n' + textAfter;
            onChange(newContent);

            // Move the cursor to the next line in the next frame
            setTimeout(() => {
              if (textareaRef.current) {
                textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 1;
              }
            }, 0);
          }
        }
      } else {
        const textarea = textareaRef.current;
        const rawStart = textarea?.selectionStart ?? content.length;
        const rawEnd = textarea?.selectionEnd ?? rawStart;
        const start = Math.min(rawStart, rawEnd);
        const end = Math.max(rawStart, rawEnd);

        if (start < content.length && onSplit) {
          onSplit(content.slice(0, start), content.slice(end));
        } else {
          onEnter();
        }
      }
    } else if (e.key === 'Backspace') {
      if (slashActive) {
        // If query is empty (just typed '/'), close the menu
        if (slashQuery.length === 0) {
          closeMenu();
        }
      } else {
        const textarea = textareaRef.current;
        const selStart = textarea?.selectionStart ?? 0;
        const selEnd = textarea?.selectionEnd ?? 0;
        if (selStart === 0 && selEnd === 0) {
          e.preventDefault();
          if (content.length > 0 && onMerge) {
            onMerge(content);
          } else {
            onBackspace();
          }
        }
      }
    }
  };

  const handleFocus = useCallback(() => {
    setLocalFocused(true);
    onFocus?.();
  }, [onFocus]);

  const handleBlur = useCallback(() => {
    setLocalFocused(false);
    onBlur?.();
  }, [onBlur]);

  return (
    <div className="relative flex items-start group">
      <div className="flex-1 min-w-0">
        <textarea
          aria-label={`Text block`}
          role="textbox"
          data-block-id={id}
          ref={textareaRef}
          value={content}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder="Type '/' for commands..."
          rows={1}
          className="w-full bg-transparent resize-none text-foreground border-none outline-none focus:ring-0 p-0 text-sm leading-6 placeholder-muted-foreground"
        />

        {slashActive &&
          createPortal(
            <SlashCommandMenu
              query={slashQuery}
              position={menuPos}
              onClose={closeMenu}
              commands={slashCommands}
            />,
            document.body
          )}
      </div>
    </div>
  );
};

export const TextBlock = React.memo(TextBlockBase);
