import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  Link,
  Highlighter,
  Sparkles,
} from 'lucide-react';
import { isSafeLinkUrl } from '../formatting.js';

export interface FloatingBubbleFormatContext {
  blockId: string;
  start: number;
  end: number;
}

export interface FloatingBubbleMenuProps {
  onFormat?: (formatType: string, value?: string, context?: FloatingBubbleFormatContext) => void;
  onAskAI?: (selectedText: string) => void;
}

const HIGHLIGHT_COLORS = [
  { name: 'Yellow', color: '#fde68a' },
  { name: 'Green', color: '#bbf7d0' },
  { name: 'Blue', color: '#bfdbfe' },
  { name: 'Pink', color: '#fbcfe8' },
  { name: 'Purple', color: '#e9d5ff' },
] as const;

export const FloatingBubbleMenu: React.FC<FloatingBubbleMenuProps> = ({
  onFormat,
  onAskAI,
}) => {
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [selectedText, setSelectedText] = useState('');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectionContextRef = useRef<FloatingBubbleFormatContext | null>(null);
  const handledMouseDownRef = useRef(false);
  const hasAskAIRef = useRef(Boolean(onAskAI));
  hasAskAIRef.current = Boolean(onAskAI);

  const clampMenuPosition = (
    rect: DOMRect,
    menuWidth: number,
    menuHeight: number
  ): { top: number; left: number } => {
    const padding = 8;
    const viewportWidth = typeof window !== 'undefined' && window.innerWidth > 0 ? window.innerWidth : 1024;
    const viewportHeight = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 768;

    const preferredTop =
      rect.top >= menuHeight + padding + 8 ? rect.top - menuHeight - 8 : rect.bottom + 8;
    const maxTop = Math.max(padding, viewportHeight - menuHeight - padding);
    const top = Math.max(padding, Math.min(maxTop, preferredTop));

    const rawLeft = rect.left + rect.width / 2 - menuWidth / 2;
    const maxLeft = Math.max(padding, viewportWidth - menuWidth - padding);
    const left = Math.max(padding, Math.min(maxLeft, rawLeft));

    return { top, left };
  };

  useEffect(() => {
    const handleSelectionChange = () => {
      const activeEl = document.activeElement;
      if (!activeEl || activeEl.tagName !== 'TEXTAREA') {
        if (menuRef.current && activeEl && menuRef.current.contains(activeEl) && selectionContextRef.current) {
          return;
        }
        selectionContextRef.current = null;
        setVisible(false);
        setShowColorPicker(false);
        return;
      }

      const textarea = activeEl as HTMLTextAreaElement;
      const blockId = textarea.getAttribute('data-block-id');
      if (!blockId) {
        selectionContextRef.current = null;
        setVisible(false);
        setShowColorPicker(false);
        return;
      }

      const rawStart = textarea.selectionStart ?? 0;
      const rawEnd = textarea.selectionEnd ?? 0;
      const start = Math.min(rawStart, rawEnd);
      const end = Math.max(rawStart, rawEnd);

      if (start === end) {
        selectionContextRef.current = null;
        setVisible(false);
        setShowColorPicker(false);
        return;
      }

      const rawSelected = textarea.value.slice(start, end);
      const trimmed = rawSelected.trim();
      if (!trimmed) {
        selectionContextRef.current = null;
        setVisible(false);
        setShowColorPicker(false);
        return;
      }

      const rect = textarea.getBoundingClientRect();
      const estimatedWidth = menuRef.current?.offsetWidth || (hasAskAIRef.current ? 304 : 232);
      const estimatedHeight = menuRef.current?.offsetHeight || 40;
      const clamped = clampMenuPosition(rect, estimatedWidth, estimatedHeight);

      selectionContextRef.current = { blockId, start, end };
      setSelectedText(trimmed);
      setPosition(clamped);
      setVisible(true);
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mouseup', handleSelectionChange);
    document.addEventListener('keyup', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('mouseup', handleSelectionChange);
      document.removeEventListener('keyup', handleSelectionChange);
    };
  }, []);

  useLayoutEffect(() => {
    if (!visible || !menuRef.current || !selectionContextRef.current) return;
    const activeEl = document.activeElement;
    if (!activeEl || activeEl.tagName !== 'TEXTAREA') return;
    const menuRect = menuRef.current.getBoundingClientRect();
    if (menuRect.width <= 0 || menuRect.height <= 0) return;

    const clamped = clampMenuPosition(
      (activeEl as HTMLTextAreaElement).getBoundingClientRect(),
      menuRect.width,
      menuRect.height
    );
    setPosition((prev) =>
      prev.top === clamped.top && prev.left === clamped.left ? prev : clamped
    );
  }, [visible, onAskAI]);

  if (!visible) return null;

  const applyFormat = (command: string, value?: string, ctxOverride?: FloatingBubbleFormatContext | null) => {
    const ctx = ctxOverride ?? selectionContextRef.current;
    if (!ctx) return;
    onFormat?.(command, value, ctx);
  };

  const triggerOnMouseDown = (e: React.MouseEvent, action: () => void) => {
    e.preventDefault();
    handledMouseDownRef.current = true;
    action();
    setTimeout(() => {
      handledMouseDownRef.current = false;
    }, 0);
  };

  const triggerOnClick = (action: () => void) => {
    if (handledMouseDownRef.current) {
      handledMouseDownRef.current = false;
      return;
    }
    action();
  };

  const handleLink = () => {
    const ctx = selectionContextRef.current;
    if (!ctx) return;

    const url =
      typeof window !== 'undefined' && typeof window.prompt === 'function'
        ? window.prompt('Enter URL link:', 'https://')
        : null;
    if (!url) return;

    let sanitizedUrl = url.trim();
    if (!sanitizedUrl) return;

    // Auto-prepend https:// if no scheme provided and not a relative path
    if (
      !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(sanitizedUrl) &&
      !sanitizedUrl.startsWith('/') &&
      !sanitizedUrl.startsWith('./') &&
      !sanitizedUrl.startsWith('../') &&
      !sanitizedUrl.startsWith('#') &&
      !sanitizedUrl.startsWith('?')
    ) {
      sanitizedUrl = 'https://' + sanitizedUrl;
    }

    if (!isSafeLinkUrl(sanitizedUrl)) {
      return;
    }

    applyFormat('createLink', sanitizedUrl, ctx);
  };

  return (
    <div
      ref={menuRef}
      role="toolbar"
      aria-label="Text formatting"
      style={{ top: `${position.top}px`, left: `${position.left}px` }}
      className="fixed z-[9999] flex items-center gap-0.5 p-1 bg-card dark:bg-card backdrop-blur-md text-foreground rounded-xl shadow-2xl border border-border animate-in fade-in zoom-in-95 duration-150 select-none"
    >
      <button
        type="button"
        onMouseDown={(e) => triggerOnMouseDown(e, () => applyFormat('bold'))}
        onClick={() => triggerOnClick(() => applyFormat('bold'))}
        className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
        title="Bold (Ctrl+B)"
        aria-label="Format bold text"
      >
        <Bold className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onMouseDown={(e) => triggerOnMouseDown(e, () => applyFormat('italic'))}
        onClick={() => triggerOnClick(() => applyFormat('italic'))}
        className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
        title="Italic (Ctrl+I)"
        aria-label="Format italic text"
      >
        <Italic className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onMouseDown={(e) => triggerOnMouseDown(e, () => applyFormat('underline'))}
        onClick={() => triggerOnClick(() => applyFormat('underline'))}
        className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
        title="Underline (Ctrl+U)"
        aria-label="Format underline text"
      >
        <Underline className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onMouseDown={(e) => triggerOnMouseDown(e, () => applyFormat('strikeThrough'))}
        onClick={() => triggerOnClick(() => applyFormat('strikeThrough'))}
        className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
        title="Strikethrough"
        aria-label="Format strikethrough text"
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onMouseDown={(e) => triggerOnMouseDown(e, () => applyFormat('code'))}
        onClick={() => triggerOnClick(() => applyFormat('code'))}
        className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
        title="Inline Code"
        aria-label="Format as inline code"
      >
        <Code className="w-3.5 h-3.5" />
      </button>

      <div className="relative">
        <button
          type="button"
          onMouseDown={(e) => triggerOnMouseDown(e, () => setShowColorPicker((prev) => !prev))}
          onClick={() => triggerOnClick(() => setShowColorPicker((prev) => !prev))}
          className="p-1.5 hover:bg-muted rounded-lg transition-colors text-foreground hover:text-foreground"
          title="Highlight color"
          aria-label="Choose highlight color"
          aria-expanded={showColorPicker}
          aria-haspopup="true"
        >
          <Highlighter className="w-3.5 h-3.5" />
        </button>

        {showColorPicker && (
          <div className="absolute left-0 bottom-full mb-2 p-1.5 bg-card border border-border rounded-lg shadow-xl flex items-center gap-1">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.name}
                type="button"
                onMouseDown={(e) =>
                  triggerOnMouseDown(e, () => {
                    applyFormat('backColor', c.color);
                    setShowColorPicker(false);
                  })
                }
                onClick={() =>
                  triggerOnClick(() => {
                    applyFormat('backColor', c.color);
                    setShowColorPicker(false);
                  })
                }
                style={{ backgroundColor: c.color }}
                className="w-5 h-5 rounded-full border border-border hover:scale-110 transition-transform"
                title={c.name}
                aria-label={`Highlight with ${c.name.toLowerCase()} color`}
              />
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onMouseDown={(e) => triggerOnMouseDown(e, handleLink)}
        onClick={() => triggerOnClick(handleLink)}
        className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground hover:text-foreground"
        title="Link"
        aria-label="Insert link"
      >
        <Link className="w-3.5 h-3.5" />
      </button>

      {onAskAI && (
        <>
          <div className="w-px h-4 bg-border dark:bg-border mx-1" />
          <button
            type="button"
            onMouseDown={(e) => triggerOnMouseDown(e, () => onAskAI(selectedText))}
            onClick={() => triggerOnClick(() => onAskAI(selectedText))}
            className="px-2 py-1 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-xs font-medium flex items-center gap-1 transition-colors shadow-sm"
            title="Ask Space Agent AI"
            aria-label="Ask Space Agent AI"
          >
            <Sparkles className="w-3 h-3 text-warning" />
            <span>Ask AI</span>
          </button>
        </>
      )}
    </div>
  );
};

