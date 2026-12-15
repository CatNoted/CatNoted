import React, { useEffect, useState } from 'react';
import { Cpu, SlidersHorizontal, Trash2 } from 'lucide-react';

export interface WidgetBlockPlaceholderProps {
  id: string;
  properties?: {
    widgetId?: string;
    prompt?: string;
    srcDoc?: string;
    [key: string]: unknown;
  };
  onDelete: () => void;
  onUpdateProps?: (props: Record<string, unknown>) => void;
}

const WidgetBlockPlaceholderBase: React.FC<WidgetBlockPlaceholderProps> = ({
  id,
  properties,
  onDelete,
  onUpdateProps,
}) => {
  const widgetId = properties?.widgetId || 'unassigned';
  const savedPrompt = typeof properties?.prompt === 'string' ? properties.prompt : '';
  const savedSrcDoc = typeof properties?.srcDoc === 'string' ? properties.srcDoc : '';

  const [isConfiguring, setIsConfiguring] = useState(false);
  const [promptDraft, setPromptDraft] = useState(savedPrompt);
  const [srcDocDraft, setSrcDocDraft] = useState(savedSrcDoc);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfiguring) {
      setPromptDraft(savedPrompt);
      setSrcDocDraft(savedSrcDoc);
    }
  }, [savedPrompt, savedSrcDoc, isConfiguring]);

  const handleOpenConfigure = () => {
    setPromptDraft(savedPrompt);
    setSrcDocDraft(savedSrcDoc);
    setError(null);
    setIsConfiguring(true);
  };

  const handleCancel = () => {
    setPromptDraft(savedPrompt);
    setSrcDocDraft(savedSrcDoc);
    setError(null);
    setIsConfiguring(false);
  };

  const handleSave = () => {
    if (!promptDraft.trim() && !srcDocDraft.trim()) {
      setError('Enter a prompt or HTML srcDoc before saving.');
      return;
    }

    const nextProps: Record<string, unknown> = {
      prompt: promptDraft.trim(),
    };
    if (srcDocDraft.trim()) {
      nextProps.srcDoc = srcDocDraft;
    }

    setError(null);
    onUpdateProps?.(nextProps);
    setIsConfiguring(false);
  };

  return (
    <div className="w-full my-4 border border-border rounded-xl bg-card p-4 shadow-sm transition-all hover:shadow-md">
      <div className="flex items-center justify-between border-b border-border pb-2 mb-3 gap-2">
        <div className="flex items-center gap-2 text-foreground min-w-0">
          <Cpu className="w-4 h-4 shrink-0" />
          <span className="text-xs font-mono font-semibold truncate">AI Widget Container</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] bg-muted text-muted-foreground px-2 py-0.5 rounded-full font-mono">
            ID: {widgetId}
          </span>
          <button
            type="button"
            onClick={() => (isConfiguring ? handleCancel() : handleOpenConfigure())}
            aria-expanded={isConfiguring}
            aria-label={isConfiguring ? 'Close widget configuration' : 'Configure widget'}
            title={isConfiguring ? 'Close widget configuration' : 'Configure widget'}
            className="px-2 py-1 text-[11px] font-medium bg-muted hover:bg-accent text-foreground rounded-lg transition-colors flex items-center gap-1"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{isConfiguring ? 'Close' : 'Configure'}</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete Widget"
            aria-label="Delete Widget"
            className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-danger transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isConfiguring ? (
        <div className="space-y-3 text-left">
          <div>
            <label
              htmlFor={`widget-prompt-${id}`}
              className="block text-[11px] font-semibold text-foreground mb-1"
            >
              Widget Prompt
            </label>
            <textarea
              id={`widget-prompt-${id}`}
              aria-label="Widget prompt"
              value={promptDraft}
              onChange={(e) => {
                setPromptDraft(e.target.value);
                if (error) setError(null);
              }}
              rows={2}
              placeholder="Describe the widget behavior or goal..."
              className="w-full p-2 text-xs bg-muted/60 text-foreground placeholder:text-muted-foreground rounded-lg border border-border focus:outline-none focus-visible:ring-2 focus-visible:ring-border resize-y"
            />
          </div>

          <div>
            <label
              htmlFor={`widget-srcdoc-${id}`}
              className="block text-[11px] font-semibold text-foreground mb-1"
            >
              HTML <code className="font-mono">srcDoc</code>
            </label>
            <textarea
              id={`widget-srcdoc-${id}`}
              aria-label="Widget HTML srcDoc"
              value={srcDocDraft}
              onChange={(e) => {
                setSrcDocDraft(e.target.value);
                if (error) setError(null);
              }}
              rows={5}
              placeholder="<!DOCTYPE html><html><body>...</body></html>"
              className="w-full p-2 font-mono text-xs bg-muted/60 text-foreground placeholder:text-muted-foreground rounded-lg border border-border focus:outline-none focus-visible:ring-2 focus-visible:ring-border resize-y"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-3 py-1.5 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-colors"
            >
              Save Widget
            </button>
          </div>
        </div>
      ) : (
        <div className="py-6 flex flex-col items-center justify-center text-center">
          <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center mb-2">
            <span className="text-sm">🤖</span>
          </div>
          <p className="text-xs font-medium text-foreground">Widget Sandbox Standby</p>
          <p className="text-[10px] text-muted-foreground mt-1 max-w-xs">
            The Space Agent runtime will dynamically inject sandbox iframe and compiled JS widget here.
          </p>
          {savedPrompt && (
            <p className="mt-2 px-3 py-1.5 rounded-lg bg-muted/60 border border-border text-[11px] text-foreground max-w-md break-words">
              <span className="font-semibold text-muted-foreground">Prompt: </span>
              {savedPrompt}
            </p>
          )}
          <button
            type="button"
            onClick={handleOpenConfigure}
            className="mt-3 px-3 py-1.5 text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-colors"
          >
            Configure Widget
          </button>
        </div>
      )}
    </div>
  );
};

export const WidgetBlockPlaceholder = React.memo(WidgetBlockPlaceholderBase);
