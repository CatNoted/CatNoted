import React, { useState, useRef, useEffect } from 'react';
import { Palette } from 'lucide-react';

export interface CalloutBlockProps {
  id: string;
  content: string;
  icon?: string;
  bg?: string;
  onChange: (val: string) => void;
  onUpdateProps: (props: { calloutIcon?: string; calloutBg?: string }) => void;
  onEnter: () => void;
  onBackspace: () => void;
  onFocus: () => void;
  focusOnMount?: boolean;
}

const CALLOUT_ICONS = ['💡', '⚠️', 'ℹ️', '📌', '🔥', '🚀', '⚡', '💬', '✅', '❓'];

const CALLOUT_BG_THEMES: Record<string, { bg: string; border: string; text: string; swatch: string }> = {
  accent: {
    bg: 'bg-primary/10',
    border: 'border-primary/25',
    text: 'text-foreground',
    swatch: 'bg-primary',
  },
  emerald: {
    bg: 'bg-success/10',
    border: 'border-success/30',
    text: 'text-success',
    swatch: 'bg-success',
  },
  amber: {
    bg: 'bg-warning/10',
    border: 'border-warning/30',
    text: 'text-warning',
    swatch: 'bg-warning',
  },
  rose: {
    bg: 'bg-danger/10',
    border: 'border-danger/30',
    text: 'text-danger',
    swatch: 'bg-danger',
  },
  sky: {
    bg: 'bg-sky-500/10',
    border: 'border-sky-500/30',
    text: 'text-sky-700 dark:text-sky-300',
    swatch: 'bg-sky-500',
  },
  purple: {
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/30',
    text: 'text-purple-700 dark:text-purple-300',
    swatch: 'bg-purple-500',
  },
};

export const CalloutBlock: React.FC<CalloutBlockProps> = ({
  id: _id,
  content,
  icon = '💡',
  bg = 'accent',
  onChange,
  onUpdateProps,
  onEnter,
  onBackspace,
  onFocus,
  focusOnMount,
}) => {
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showBgPicker, setShowBgPicker] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const iconPickerRef = useRef<HTMLDivElement>(null);
  const bgPickerRef = useRef<HTMLDivElement>(null);

  const currentTheme = CALLOUT_BG_THEMES[bg] || CALLOUT_BG_THEMES.accent;

  useEffect(() => {
    if (focusOnMount && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(content.length, content.length);
    }
  }, [focusOnMount]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [content]);

  // Separate click-outside listeners for icon picker and color picker
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (iconPickerRef.current && !iconPickerRef.current.contains(target)) {
        setShowIconPicker(false);
      }
      if (bgPickerRef.current && !bgPickerRef.current.contains(target)) {
        setShowBgPicker(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowIconPicker(false);
        setShowBgPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onEnter();
    } else if (e.key === 'Backspace' && content === '') {
      e.preventDefault();
      onBackspace();
    }
  };

  return (
    <div
      className={`group/callout relative flex items-start gap-3 p-3.5 rounded-xl border ${currentTheme.bg} ${currentTheme.border} transition-colors my-1`}
    >
      {/* Icon Picker Trigger */}
      <div ref={iconPickerRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setShowIconPicker((prev) => !prev);
            setShowBgPicker(false);
          }}
          className="text-2xl hover:scale-110 transition-transform select-none cursor-pointer"
          title="Change callout icon"
          aria-label="Change callout icon"
          aria-haspopup="menu"
          aria-expanded={showIconPicker}
        >
          {icon}
        </button>

        {showIconPicker && (
          <div
            role="menu"
            aria-label="Callout icons"
            className="absolute left-0 top-full mt-2 z-50 p-2 bg-card border border-border rounded-xl shadow-xl grid grid-cols-5 gap-1 w-44"
          >
            {CALLOUT_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                role="menuitem"
                aria-label={`Select icon ${ic}`}
                onClick={() => {
                  onUpdateProps({ calloutIcon: ic });
                  setShowIconPicker(false);
                }}
                className="text-xl p-1 hover:bg-muted rounded transition-transform hover:scale-110"
              >
                {ic}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content Area */}
      <div className="flex-1 min-w-0">
        <textarea
          ref={textareaRef}
          data-block-id={_id}
          value={content}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={onFocus}
          placeholder="Callout text..."
          rows={1}
          className={`w-full bg-transparent resize-none border-none outline-none focus:ring-0 p-0 text-sm font-normal ${currentTheme.text} placeholder-muted-foreground leading-relaxed`}
        />
      </div>

      {/* Color Theme Selector Trigger */}
      <div
        ref={bgPickerRef}
        className={`relative transition-opacity ${
          showBgPicker
            ? 'opacity-100'
            : 'opacity-100 md:opacity-0 md:group-hover/callout:opacity-100 focus-within:opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setShowBgPicker((prev) => !prev);
            setShowIconPicker(false);
          }}
          className="p-1 text-muted-foreground hover:text-foreground rounded hover:bg-muted transition-colors focus-visible:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-border"
          title="Change highlight color"
          aria-label="Change highlight color"
          aria-haspopup="menu"
          aria-expanded={showBgPicker}
        >
          <Palette className="w-3.5 h-3.5" />
        </button>

        {showBgPicker && (
          <div
            role="menu"
            aria-label="Callout colors"
            className="absolute right-0 top-full mt-2 z-50 p-2 bg-card border border-border rounded-xl shadow-xl flex items-center gap-1.5"
          >
            {Object.entries(CALLOUT_BG_THEMES).map(([themeKey, themeVal]) => (
              <button
                key={themeKey}
                type="button"
                role="menuitem"
                aria-label={`Select color ${themeKey}`}
                onClick={() => {
                  onUpdateProps({ calloutBg: themeKey });
                  setShowBgPicker(false);
                }}
                className={`w-5 h-5 rounded-full capitalize hover:scale-110 transition-transform ${themeVal.swatch} ${
                  bg === themeKey ? 'ring-2 ring-offset-1 ring-foreground' : ''
                }`}
                title={themeKey}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
