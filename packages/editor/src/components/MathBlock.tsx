import React, { useMemo, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Sigma, Edit3, Check } from 'lucide-react';

export interface MathBlockProps {
  id: string;
  content: string;
  onChange: (val: string) => void;
  onDelete: () => void;
}

export const MathBlock: React.FC<MathBlockProps> = ({
  id: _id,
  content,
  onChange,
  onDelete: _onDelete,
}) => {
  const [isEditing, setIsEditing] = useState(content === '');

  const formulaSource = content.trim() ? content : 'E = mc^2';

  const renderedHtml = useMemo(() => {
    try {
      return katex.renderToString(formulaSource, {
        throwOnError: false,
        displayMode: true,
        trust: false,
      });
    } catch {
      return '';
    }
  }, [formulaSource]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      setIsEditing(false);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsEditing(false);
    }
  };

  return (
    <div className="w-full my-2 p-3 bg-muted/50 border border-border rounded-xl transition-all group/math">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-border text-xs text-muted-foreground font-mono">
        <span className="flex items-center gap-1.5 font-semibold text-foreground">
          <Sigma className="w-3.5 h-3.5" />
          Math Formula (LaTeX)
        </span>
        <button
          type="button"
          onClick={() => setIsEditing((editing) => !editing)}
          aria-label={isEditing ? 'Preview math formula' : 'Edit math formula'}
          aria-pressed={isEditing}
          className="px-2 py-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
        >
          {isEditing ? (
            <>
              <Check className="w-3 h-3 text-success" />
              <span className="text-success font-semibold">Done</span>
            </>
          ) : (
            <>
              <Edit3 className="w-3 h-3" />
              <span>Edit</span>
            </>
          )}
        </button>
      </div>

      {isEditing ? (
        <div className="space-y-2">
          <textarea
            value={content}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g. \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"
            aria-label="LaTeX formula input"
            rows={2}
            className="w-full bg-card p-2.5 rounded-lg border border-border text-xs font-mono text-foreground outline-none focus-visible:ring-1 focus-visible:ring-border"
            autoFocus
          />
          <p className="text-[10px] text-muted-foreground">
            Supports standard LaTeX math syntax (e.g., \sum, \int, \frac, \sqrt). Press Cmd/Ctrl+Enter or Done to preview.
          </p>
        </div>
      ) : (
        <div
          onDoubleClick={() => setIsEditing(true)}
          title="Double-click to edit formula"
          className="py-3 px-4 text-center cursor-pointer hover:bg-muted rounded-lg transition-colors overflow-x-auto text-foreground"
        >
          {renderedHtml ? (
            <div
              className="inline-block max-w-full text-foreground"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          ) : (
            <div className="inline-block text-sm font-mono text-muted-foreground">
              {formulaSource}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

