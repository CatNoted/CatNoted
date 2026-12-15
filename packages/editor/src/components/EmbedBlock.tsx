import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useDocumentStore, yblocks } from '../store.js';
import { Link2, Trash2, RotateCcw, ChevronDown } from 'lucide-react';

export interface EmbedBlockProps {
  id: string;
  refPageId?: string;
  activePage: string;
  onUpdateProps: (props: { refPageId?: string }) => void;
  onDelete: () => void;
}

export const EmbedBlock: React.FC<EmbedBlockProps> = ({
  id: _id,
  refPageId,
  activePage,
  onUpdateProps,
  onDelete,
}) => {
  const effectiveActivePage = activePage || 'root-doc-node';
  const { allBlocks, pages: metaPages, deletedPages } = useDocumentStore(effectiveActivePage);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('click', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  // Scan ALL workspace blocks (fallback to yblocks if allBlocks hasn't settled yet)
  const workspaceBlocks = useMemo(() => {
    if (allBlocks.length > 0) return allBlocks;
    const raw = yblocks.toArray();
    if (raw.length === 0) return allBlocks;
    const deletedSet = new Set(deletedPages.map((p) => p.id));
    return raw.filter((b) => b && b.id && !deletedSet.has(b.parentId || 'root-doc-node'));
  }, [allBlocks, deletedPages]);

  // Extract combined list of pages from metadata and all workspace wiki-links
  const embeddablePages = useMemo(() => {
    const list: Array<{ id: string; title: string; icon?: string }> = [];
    const seenIds = new Set<string>();
    const knownTitlesLower = new Set<string>();
    const deletedIds = new Set<string>();
    const deletedTitlesLower = new Set<string>();

    deletedPages.forEach((p) => {
      if (p.id) deletedIds.add(p.id);
      if (p.title) deletedTitlesLower.add(p.title.trim().toLowerCase());
    });

    // We can embed the Root Note (root-doc-node) if the activePage is not root-doc-node
    if (effectiveActivePage !== 'root-doc-node' && !deletedIds.has('root-doc-node')) {
      list.push({ id: 'root-doc-node', title: 'Root Note', icon: '📄' });
      seenIds.add('root-doc-node');
      knownTitlesLower.add('root note');
    }

    // Include pages from metadata (ypages)
    if (metaPages) {
      metaPages.forEach((p) => {
        if (p.id !== effectiveActivePage && !seenIds.has(p.id)) {
          list.push({ id: p.id, title: p.title, icon: p.icon || '📄' });
          seenIds.add(p.id);
          if (p.title) knownTitlesLower.add(p.title.trim().toLowerCase());
        }
      });
    }

    // Include pages from wiki-links across ALL workspace blocks
    const linkRegex = /\[\[((?:[^[\]\r\n]|\[[^[\]\r\n]*\])+)\]\]/g;
    workspaceBlocks.forEach((block) => {
      if (!block.content) return;
      linkRegex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = linkRegex.exec(block.content)) !== null) {
        const rawInner = match[1];
        const pipeIndex = rawInner.indexOf('|');
        const targetPart = pipeIndex !== -1 ? rawInner.slice(0, pipeIndex) : rawInner;
        const title = targetPart.replace(/[[\]]/g, '').trim();
        if (!title) continue;

        const lowerTitle = title.toLowerCase();
        const id = `page-${lowerTitle.replace(/\s+/g, '-')}`;
        if (
          id !== effectiveActivePage &&
          !seenIds.has(id) &&
          !knownTitlesLower.has(lowerTitle) &&
          !deletedIds.has(id) &&
          !deletedTitlesLower.has(lowerTitle)
        ) {
          list.push({ id, title, icon: '📄' });
          seenIds.add(id);
          knownTitlesLower.add(lowerTitle);
        }
      }
    });

    return list;
  }, [workspaceBlocks, metaPages, deletedPages, effectiveActivePage]);

  // Resolve target blocks & metadata reactively from workspace state (never call useDocumentStore('dummy-non-existent-id'))
  const targetPageMeta = useMemo(() => {
    if (!refPageId) return null;
    return metaPages.find((p) => p.id === refPageId) ?? null;
  }, [refPageId, metaPages]);

  const targetBlocks = useMemo(() => {
    if (!refPageId) return [];
    return workspaceBlocks.filter((b) => (b.parentId || 'root-doc-node') === refPageId);
  }, [refPageId, workspaceBlocks]);

  // Find the target title and content blocks
  const targetTitle = useMemo(() => {
    return (
      targetPageMeta?.title ||
      targetBlocks.find((b) => b.type === 'heading' && b.properties?.level === 1)?.content ||
      (refPageId === 'root-doc-node' ? 'Root Note' : 'Untitled Document')
    );
  }, [targetPageMeta?.title, targetBlocks, refPageId]);

  const targetIcon = targetPageMeta?.icon || '📄';

  // Filter out the main H1 block at index 0 from the preview to avoid repeating the page title
  const filteredBlocksForPreview = useMemo(() => {
    const result = [];
    for (let i = 0; i < targetBlocks.length; i++) {
      const b = targetBlocks[i];
      if (!(i === 0 && b.type === 'heading' && b.properties?.level === 1)) {
        result.push(b);
        if (result.length === 5) break;
      }
    }
    return result;
  }, [targetBlocks]);

  // Precompute contiguous ordered-list numbers so consecutive ordered blocks number 1, 2, 3...
  const previewItems = useMemo(() => {
    let orderedNumber = 0;
    return filteredBlocksForPreview.map((block) => {
      if (block.type === 'ordered') {
        orderedNumber += 1;
        return { block, orderedNumber };
      }
      orderedNumber = 0;
      return { block, orderedNumber: 0 };
    });
  }, [filteredBlocksForPreview]);

  const handleSelectPage = (pageId: string) => {
    onUpdateProps({ refPageId: pageId });
    setIsDropdownOpen(false);
  };

  const handleReset = () => {
    onUpdateProps({ refPageId: undefined });
  };

  // Render Page Selector
  if (!refPageId) {
    return (
      <div className="w-full my-3 p-4 bg-muted border border-border rounded-2xl shadow-sm transition-all text-foreground">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <Link2 className="w-4 h-4 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-semibold">Page Embed Reference</h4>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Select another page to display its content inline as a synced block
            </p>
          </div>

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((open) => !open)}
              aria-expanded={isDropdownOpen}
              aria-haspopup="listbox"
              className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <span>Choose Page</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {isDropdownOpen && (
              <div
                role="listbox"
                aria-label="Available pages to embed"
                className="absolute right-0 mt-1.5 w-60 bg-card border border-border rounded-xl shadow-xl z-50 py-1 text-xs max-h-52 overflow-y-auto"
              >
                {embeddablePages.length > 0 ? (
                  embeddablePages.map((page) => (
                    <button
                      key={page.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => handleSelectPage(page.id)}
                      className="w-full px-3 py-2 text-left hover:bg-muted text-foreground flex items-center gap-2 min-w-0"
                    >
                      <span className="text-xs shrink-0">{page.icon || '📄'}</span>
                      <span className="flex-1 min-w-0 truncate">{page.title || 'Untitled Document'}</span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-2 text-muted-foreground italic">
                    No other pages available
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onDelete}
            className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-muted rounded-lg transition-colors ml-1"
            title="Delete block"
            aria-label="Delete block"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group/embed relative w-full my-4 border border-border/80 bg-muted/30 hover:bg-muted/60 rounded-2xl p-4 transition-all">
      {/* Header with page title & link badge */}
      <div className="flex items-center justify-between border-b border-border pb-2.5 mb-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="text-base flex-shrink-0">{targetIcon}</span>
          <h3 className="text-xs font-bold text-foreground flex-1 min-w-0 truncate">
            {targetTitle}
          </h3>
          <span className="text-[9px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-bold uppercase tracking-wider scale-90 shrink-0">
            Synced Block
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover/embed:opacity-100 focus-within:opacity-100 transition-opacity ml-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors focus-visible:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-border"
            title="Change embedded page"
            aria-label="Change embedded page"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1 text-muted-foreground hover:text-destructive hover:bg-muted rounded-lg transition-colors focus-visible:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
            title="Delete block"
            aria-label="Delete block"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Preview Content */}
      <div className="space-y-2 text-xs leading-relaxed text-muted-foreground pointer-events-none select-none">
        {previewItems.length > 0 ? (
          previewItems.map(({ block, orderedNumber }) => {
            switch (block.type) {
              case 'heading': {
                const level = block.properties?.level || 2;
                const sizeClass = level === 1 ? 'text-sm font-bold' : level === 2 ? 'text-xs font-bold' : 'text-[11px] font-semibold';
                return (
                  <div key={block.id} className={`${sizeClass} text-foreground pt-1`}>
                    {block.content || <span className="opacity-30 italic">Empty Heading</span>}
                  </div>
                );
              }
              case 'bullet':
                return (
                  <div key={block.id} className="flex items-start gap-1.5 pl-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground mt-1.5 shrink-0" />
                    <span>{block.content || <span className="opacity-30 italic">Empty List Item</span>}</span>
                  </div>
                );
              case 'ordered':
                return (
                  <div key={block.id} className="flex items-start gap-1.5 pl-1">
                    <span className="text-muted-foreground font-medium shrink-0">{orderedNumber}.</span>
                    <span>{block.content || <span className="opacity-30 italic">Empty List Item</span>}</span>
                  </div>
                );
              case 'todo':
                return (
                  <div key={block.id} className="flex items-start gap-2 pl-1">
                    <input
                      type="checkbox"
                      checked={!!block.properties?.checked}
                      disabled
                      className="w-3 h-3 rounded border-border mt-1 accent-primary shrink-0"
                    />
                    <span className={block.properties?.checked ? 'line-through text-muted-foreground' : ''}>
                      {block.content || <span className="opacity-30 italic">Empty Task</span>}
                    </span>
                  </div>
                );
              case 'quote':
                return (
                  <div key={block.id} className="flex gap-2 pl-1 py-0.5">
                    <div className="w-0.5 bg-primary rounded-full shrink-0" />
                    <span className="italic text-muted-foreground">{block.content || <span className="opacity-30 italic">Empty Quote</span>}</span>
                  </div>
                );
              case 'callout':
                return (
                  <div key={block.id} className="flex gap-2 p-2 bg-muted border border-border rounded-lg">
                    <span>{block.properties?.calloutIcon || '💡'}</span>
                    <span>{block.content || <span className="opacity-30 italic">Callout</span>}</span>
                  </div>
                );
              case 'code':
                return (
                  <div key={block.id} className="p-2 bg-muted border border-border rounded-lg font-mono text-[10px] text-muted-foreground truncate">
                    {block.content || <span className="opacity-30 italic">Code snippet</span>}
                  </div>
                );
              case 'divider':
                return (
                  <div key={block.id} className="py-1">
                    <hr className="border-border" />
                  </div>
                );
              case 'table':
                return (
                  <div key={block.id} className="flex items-center gap-1.5 text-muted-foreground text-[11px] py-1">
                    <span>📊</span>
                    <span>Table Grid</span>
                  </div>
                );
              case 'math':
                return (
                  <div key={block.id} className="flex items-center gap-1.5 text-muted-foreground text-[11px] py-1">
                    <span>🧮</span>
                    <span>Math Formula: {block.content}</span>
                  </div>
                );
              case 'bookmark':
                return (
                  <div key={block.id} className="flex items-center gap-1.5 text-muted-foreground text-[11px] py-1">
                    <span>🔗</span>
                    <span>Bookmark: {block.properties?.bookmarkTitle || block.properties?.bookmarkUrl}</span>
                  </div>
                );
              case 'image':
                return (
                  <div key={block.id} className="flex items-center gap-1.5 text-muted-foreground text-[11px] py-1">
                    <span>🖼️</span>
                    <span>Image Preview: {block.properties?.caption || 'untitled'}</span>
                  </div>
                );
              case 'widget':
                return (
                  <div key={block.id} className="flex items-center gap-1.5 text-muted-foreground text-[11px] py-1">
                    <span>🧩</span>
                    <span>AI Widget: {block.properties?.widgetId}</span>
                  </div>
                );
              case 'kanban':
                return (
                  <div key={block.id} className="flex items-center gap-1.5 text-muted-foreground text-[11px] py-1">
                    <span>📋</span>
                    <span>Kanban Board: {block.properties?.kanbanTitle || block.content}</span>
                  </div>
                );
              default:
                return (
                  <div key={block.id} className="pl-1">
                    {block.content || <span className="opacity-30 italic">Empty block</span>}
                  </div>
                );
            }
          })
        ) : (
          <p className="text-[11px] text-muted-foreground italic pl-1">
            This page is empty
          </p>
        )}
      </div>
    </div>
  );
};

