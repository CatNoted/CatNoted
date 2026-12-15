import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, AlignLeft, AlignCenter, AlignRight, Pencil } from 'lucide-react';

export interface ImageBlockProps {
  id: string;
  url?: string;
  caption?: string;
  width?: number; // percentage 25, 50, 75, 100
  align?: 'left' | 'center' | 'right';
  onUpdateProps: (props: { url?: string; caption?: string; width?: number; align?: 'left' | 'center' | 'right' }) => void;
  onDelete: () => void;
}

const isSafeImageUrl = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../')
  ) {
    return !/\s/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:', 'data:', 'blob:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

export const ImageBlock: React.FC<ImageBlockProps> = ({
  id: _id,
  url = '',
  caption = '',
  width = 100,
  align = 'center',
  onUpdateProps,
  onDelete: _onDelete,
}) => {
  const [urlInput, setUrlInput] = useState(url);
  const [isEditing, setIsEditing] = useState(!url);
  const [error, setError] = useState<string | null>(null);
  const prevUrlRef = useRef(url);

  useEffect(() => {
    if (prevUrlRef.current !== url) {
      setUrlInput(url);
      setError(null);
      setIsEditing(!url);
      prevUrlRef.current = url;
    }
  }, [url]);

  const handleSaveUrl = () => {
    const sanitized = urlInput.trim();
    if (!sanitized) {
      setError('Please enter an image URL');
      return;
    }
    if (!isSafeImageUrl(sanitized)) {
      setError('Invalid URL format');
      return;
    }
    setError(null);
    onUpdateProps({ url: sanitized });
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setUrlInput(url);
    setError(null);
    if (url) {
      setIsEditing(false);
    }
  };

  const alignClass =
    align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center';

  const safeSrc = isSafeImageUrl(url) ? url : '';

  return (
    <div className="w-full my-3 select-none group/img">
      {isEditing ? (
        <div className="p-3 bg-muted border border-border rounded-xl">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-muted-foreground shrink-0" />
            <input
              type="text"
              value={urlInput}
              aria-label="Image URL"
              aria-invalid={Boolean(error)}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (error) setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveUrl();
                } else if (e.key === 'Escape' && url) {
                  e.preventDefault();
                  handleCancelEdit();
                }
              }}
              placeholder="Paste image URL..."
              className="flex-1 min-w-0 bg-transparent text-xs font-mono text-foreground outline-none"
              autoFocus
            />
            {url && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-2.5 py-1 text-muted-foreground hover:text-foreground hover:bg-card text-xs font-medium rounded-lg transition-colors shrink-0"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveUrl}
              className="px-3 py-1 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium rounded-lg transition-colors shrink-0"
            >
              {url ? 'Save' : 'Insert Image'}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-xs text-danger mt-2">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className={`flex flex-col ${alignClass} items-center`}>
          <div
            style={{ width: `${width}%` }}
            className="relative rounded-2xl overflow-hidden border border-border/60 shadow-sm transition-all"
          >
            <img src={safeSrc} alt={caption || 'Embedded Image'} className="w-full h-auto object-cover" />

            {/* Controls Bar */}
            <div className="absolute top-2 right-2 opacity-100 md:opacity-0 md:group-hover/img:opacity-100 focus-within:opacity-100 transition-opacity bg-card/85 backdrop-blur-md p-1 rounded-xl flex items-center gap-1 text-foreground text-xs border border-border/50">
              {([25, 50, 75, 100] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onUpdateProps({ width: w })}
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                    width === w ? 'bg-primary text-primary-foreground font-bold' : 'hover:bg-muted text-muted-foreground'
                  }`}
                  title={`Set width to ${w}%`}
                  aria-label={`Set width to ${w}%`}
                  aria-pressed={width === w}
                >
                  {w}%
                </button>
              ))}
              <div className="w-px h-3 bg-border mx-1" />
              <button
                type="button"
                onClick={() => onUpdateProps({ align: 'left' })}
                className={`p-1 rounded ${align === 'left' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-muted-foreground'}`}
                title="Align left"
                aria-label="Align left"
                aria-pressed={align === 'left'}
              >
                <AlignLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateProps({ align: 'center' })}
                className={`p-1 rounded ${align === 'center' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-muted-foreground'}`}
                title="Align center"
                aria-label="Align center"
                aria-pressed={align === 'center'}
              >
                <AlignCenter className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateProps({ align: 'right' })}
                className={`p-1 rounded ${align === 'right' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-muted-foreground'}`}
                title="Align right"
                aria-label="Align right"
                aria-pressed={align === 'right'}
              >
                <AlignRight className="w-3 h-3" />
              </button>
              <div className="w-px h-3 bg-border mx-1" />
              <button
                type="button"
                onClick={() => {
                  setUrlInput(url);
                  setError(null);
                  setIsEditing(true);
                }}
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                title="Edit image URL"
                aria-label="Edit image URL"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          </div>

          <input
            type="text"
            value={caption}
            aria-label="Image caption"
            onChange={(e) => onUpdateProps({ caption: e.target.value })}
            placeholder="Add image caption..."
            className="w-full max-w-sm text-center text-xs text-muted-foreground bg-transparent border-none outline-none focus:ring-0 mt-1.5"
          />
        </div>
      )}
    </div>
  );
};
