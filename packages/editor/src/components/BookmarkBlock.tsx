import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Link as LinkIcon, Globe, Pencil } from 'lucide-react';

export interface BookmarkBlockProps {
  id: string;
  bookmarkUrl?: string;
  bookmarkTitle?: string;
  bookmarkDescription?: string;
  bookmarkFavicon?: string;
  onUpdateProps: (props: {
    bookmarkUrl?: string;
    bookmarkTitle?: string;
    bookmarkDescription?: string;
    bookmarkFavicon?: string;
  }) => void;
  onDelete: () => void;
}

const isSafeBookmarkUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) && Boolean(parsed.hostname);
  } catch {
    return false;
  }
};

export const BookmarkBlock: React.FC<BookmarkBlockProps> = ({
  id: _id,
  bookmarkUrl = '',
  bookmarkTitle = '',
  bookmarkDescription = '',
  bookmarkFavicon: _bookmarkFavicon = '',
  onUpdateProps,
  onDelete: _onDelete,
}) => {
  const [urlInput, setUrlInput] = useState(bookmarkUrl);
  const [isEditing, setIsEditing] = useState(!bookmarkUrl);
  const [error, setError] = useState<string | null>(null);
  const prevUrlRef = useRef(bookmarkUrl);

  useEffect(() => {
    if (prevUrlRef.current !== bookmarkUrl) {
      setUrlInput(bookmarkUrl);
      setError(null);
      setIsEditing(!bookmarkUrl);
      prevUrlRef.current = bookmarkUrl;
    }
  }, [bookmarkUrl]);

  const handleSave = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Please enter a URL');
      return;
    }

    const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
    const candidate = hasScheme ? trimmed : `https://${trimmed}`;

    try {
      const parsed = new URL(candidate);
      if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
        setError('Invalid URL format. Only http and https URLs are supported.');
        return;
      }

      const domain = parsed.hostname;
      let oldDomain = '';
      try {
        if (bookmarkUrl) oldDomain = new URL(bookmarkUrl).hostname;
      } catch {
        // ignore invalid prior URL
      }

      const title = bookmarkTitle && bookmarkTitle !== oldDomain ? bookmarkTitle : domain;
      const defaultOldDesc = oldDomain ? `Web resource bookmark from ${oldDomain}` : '';
      const description =
        bookmarkDescription && bookmarkDescription !== defaultOldDesc
          ? bookmarkDescription
          : `Web resource bookmark from ${domain}`;

      setError(null);
      onUpdateProps({
        bookmarkUrl: candidate,
        bookmarkTitle: title,
        bookmarkDescription: description,
        bookmarkFavicon: '',
      });
      setIsEditing(false);
    } catch {
      setError('Invalid URL format');
    }
  };

  const handleCancelEdit = () => {
    setUrlInput(bookmarkUrl);
    setError(null);
    if (bookmarkUrl) {
      setIsEditing(false);
    }
  };

  const safeHref = isSafeBookmarkUrl(bookmarkUrl) ? bookmarkUrl : '#';

  return (
    <div className="w-full my-2 select-none">
      {isEditing ? (
        <div className="p-3 bg-muted border border-border rounded-xl">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
            <input
              type="text"
              value={urlInput}
              aria-label="Web link URL"
              aria-invalid={Boolean(error)}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (error) setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                } else if (e.key === 'Escape' && bookmarkUrl) {
                  e.preventDefault();
                  handleCancelEdit();
                }
              }}
              placeholder="Paste Web Link URL (e.g. https://github.com)..."
              className="flex-1 min-w-0 bg-transparent text-xs font-mono text-foreground outline-none"
              autoFocus
            />
            {bookmarkUrl && (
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
              onClick={handleSave}
              className="px-3 py-1 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium rounded-lg transition-colors shrink-0"
            >
              {bookmarkUrl ? 'Save' : 'Create Bookmark'}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-xs text-danger mt-2">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="group/bookmark relative flex items-center justify-between p-3.5 bg-card border border-border rounded-2xl shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center shrink-0 overflow-hidden p-2 border border-border/60">
              <LinkIcon className="w-5 h-5 text-muted-foreground" />
            </div>

            <div className="min-w-0 flex-1 flex flex-col">
              <h4 className="text-xs font-semibold text-foreground truncate">
                {bookmarkTitle || bookmarkUrl}
              </h4>
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                {bookmarkDescription || bookmarkUrl}
              </p>
              <span className="text-[10px] font-mono text-muted-foreground truncate mt-1">
                {bookmarkUrl}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-3">
            <button
              type="button"
              onClick={() => {
                setUrlInput(bookmarkUrl);
                setError(null);
                setIsEditing(true);
              }}
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
              title="Edit bookmark URL"
              aria-label="Edit bookmark URL"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
              title="Open external link"
              aria-label="Open external link"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
