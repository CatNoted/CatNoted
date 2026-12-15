import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ChevronRight, Link2 } from 'lucide-react';
import { BlockNode, BlockProperties, BlockType } from '@catnoted/shared';
import { useDocumentStore, yblocks, ypages } from '../store.js';
import { applyInlineFormat } from '../formatting.js';
import { PageHeader } from './PageHeader.js';
import { FloatingBubbleMenu, FloatingBubbleFormatContext } from './FloatingBubbleMenu.js';
import { BlockRow } from './BlockRow.js';

export interface DocumentEditorProps {
  activePage?: string;
  onRenamePage?: (oldTitle: string, newTitle: string) => void;
  onPageSelect?: (pageId: string) => void;
  onAskAI?: (selectedText: string) => void;
  theme?: 'light' | 'dark';
}

const END_DROP_ID = '__END_OF_DOCUMENT__';

const TEXT_MERGEABLE_TYPES = new Set<BlockType>([
  'text',
  'heading',
  'bullet',
  'ordered',
  'todo',
  'quote',
  'callout',
  'toggle',
]);

const derivePageTitleFromId = (pageId: string): string => {
  if (pageId === 'root-doc-node') return 'Root Note';
  const rawName = pageId.startsWith('page-') ? pageId.slice(5) : pageId;
  const formatted = rawName
    .split('-')
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
    .join(' ')
    .trim();
  return formatted || 'Untitled Document';
};

export const DocumentEditor: React.FC<DocumentEditorProps> = ({
  activePage = 'root-doc-node',
  onRenamePage,
  onPageSelect,
  onAskAI,
  theme,
}) => {
  const [isBacklinksExpanded, setIsBacklinksExpanded] = useState(true);

  const {
    blocks,
    allBlocks,
    pages,
    pageMeta,
    addBlock,
    updateBlockContent,
    updateBlockType,
    updateBlockProperties,
    splitBlock,
    mergeWithPreviousBlock,
    deleteBlock,
    moveBlock,
    updatePageMeta,
    undo,
    redo,
  } = useDocumentStore(activePage);

  const [focusState, setFocusState] = useState<{
    id: string;
    position: 'start' | 'end' | number;
    seq: number;
  } | null>(null);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const titleOnFocusRef = useRef('');
  const blocksRef = useRef<BlockNode[]>(blocks);
  blocksRef.current = blocks;
  const draggedBlockIdRef = useRef<string | null>(draggedBlockId);
  draggedBlockIdRef.current = draggedBlockId;
  const focusStateRef = useRef(focusState);
  focusStateRef.current = focusState;
  const focusSeqRef = useRef(0);
  const lastAutoFocusedPageRef = useRef<string | null>(null);

  const focusBlock = useCallback(
    (id: string | null, position: 'start' | 'end' | number = 'end') => {
      if (!id) {
        setFocusState(null);
        return;
      }
      focusSeqRef.current += 1;
      setFocusState({ id, position, seq: focusSeqRef.current });
    },
    []
  );

  // Sync programmatic focus & caret position to the target block textarea
  useEffect(() => {
    if (!focusState || !editorRef.current) return;
    const textareas = editorRef.current.querySelectorAll('textarea[data-block-id]');
    for (let i = 0; i < textareas.length; i++) {
      const el = textareas[i] as HTMLTextAreaElement;
      if (el.getAttribute('data-block-id') === focusState.id) {
        el.focus();
        const len = el.value.length;
        const pos =
          typeof focusState.position === 'number'
            ? Math.max(0, Math.min(len, focusState.position))
            : focusState.position === 'start'
              ? 0
              : len;
        el.setSelectionRange(pos, pos);
        break;
      }
    }
  }, [focusState]);

  // Focus initial H1 once per page load when page starts with a single H1 block; never on subsequent edits
  useEffect(() => {
    if (lastAutoFocusedPageRef.current === activePage) return;
    if (blocks.length === 0) return;
    const firstParent = blocks[0].parentId || 'root-doc-node';
    if (firstParent !== activePage) return;

    lastAutoFocusedPageRef.current = activePage;
    if (
      blocks.length === 1 &&
      blocks[0].type === 'heading' &&
      blocks[0].properties?.level === 1 &&
      !editorRef.current?.contains(document.activeElement)
    ) {
      focusBlock(blocks[0].id, 'end');
    }
  }, [activePage, blocks, focusBlock]);

  const handleBlockFocus = useCallback((id: string) => {
    if (focusStateRef.current && focusStateRef.current.id !== id) {
      setFocusState(null);
    }
  }, []);

  const handleBlockBlur = useCallback((id: string) => {
    if (focusStateRef.current && focusStateRef.current.id === id) {
      setFocusState(null);
    }
  }, []);

  // Memoize headingBlock and resolved display title
  const headingBlock = useMemo(
    () => blocks.find((b) => b.type === 'heading' && b.properties?.level === 1),
    [blocks]
  );

  const storedPageMeta = ypages.get(activePage);
  const derivedTitle = useMemo(() => derivePageTitleFromId(activePage), [activePage]);
  const displayTitle =
    storedPageMeta?.title || headingBlock?.content || derivedTitle || 'Untitled Document';
  const displayTitleRef = useRef(displayTitle);
  displayTitleRef.current = displayTitle;

  // Global keyboard Undo/Redo wired to Y.UndoManager when interacting inside the editor
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey) return;
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      const isUndo = key === 'z' && !e.shiftKey;
      const isRedo = (key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey);
      if (!isUndo && !isRedo) return;

      const target = e.target;
      const activeEl = document.activeElement;
      const isTargetNode = target instanceof Node;
      const isInsideEditor =
        (isTargetNode && Boolean(editorRef.current?.contains(target))) ||
        (!isTargetNode && Boolean(activeEl && editorRef.current?.contains(activeEl)));
      const isUnfocusedPageTarget =
        (!isTargetNode ||
          target === document ||
          target === document.body ||
          target === document.documentElement) &&
        (!activeEl || activeEl === document.body || activeEl === document.documentElement);

      if (!isInsideEditor && !isUnfocusedPageTarget) return;
      if (isUnfocusedPageTarget && document.querySelector('[role="dialog"]')) return;

      // Preserve native input undo while actively editing an uncommitted PageHeader title draft
      const activeInput =
        target instanceof HTMLInputElement
          ? target
          : activeEl instanceof HTMLInputElement
            ? activeEl
            : null;
      if (
        activeInput &&
        activeInput.closest('[data-page-header="true"]') &&
        activeInput.value !== displayTitleRef.current
      ) {
        return;
      }

      e.preventDefault();
      if (isUndo) {
        undo();
      } else {
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  const handleDragStart = useCallback((e: React.DragEvent, id: string) => {
    setDraggedBlockId(id);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', id);
      } catch {
        // ignore environments where setData is restricted
      }
      if (typeof e.dataTransfer.setDragImage === 'function') {
        const img = new Image();
        img.src =
          'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
        e.dataTransfer.setDragImage(img, 0, 0);
      }
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    setDragOverBlockId((prev) => (prev === id ? prev : id));
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, id: string) => {
      e.preventDefault();
      setDragOverBlockId(null);
      const sourceId =
        draggedBlockIdRef.current || e.dataTransfer?.getData('text/plain') || '';
      if (sourceId && sourceId !== id) {
        moveBlock(sourceId, id);
      }
      setDraggedBlockId(null);
    },
    [moveBlock]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedBlockId(null);
    setDragOverBlockId(null);
  }, []);

  const handleCreateBlock = useCallback(
    (afterId: string) => {
      const currentBlocks = blocksRef.current;
      const block = currentBlocks.find((b) => b.id === afterId);
      if (block && (block.type === 'bullet' || block.type === 'ordered' || block.type === 'todo')) {
        if (block.content.trim() === '') {
          updateBlockType(block.id, 'text', {});
          focusBlock(block.id, 'start');
          return;
        }
        const props: BlockProperties = block.type === 'todo' ? { checked: false } : {};
        const newId = addBlock(afterId, block.type, '', props);
        focusBlock(newId, 'start');
        return;
      }
      const targetAfterId = afterId === 'root' && currentBlocks.length === 0 ? null : afterId;
      const newId = addBlock(targetAfterId, 'text', '');
      focusBlock(newId, 'start');
    },
    [addBlock, updateBlockType, focusBlock]
  );

  const handleEnterBlock = useCallback(
    (id: string, index: number) => {
      const currentBlocks = blocksRef.current;
      const block = currentBlocks[index] ?? currentBlocks.find((b) => b.id === id);
      if (block && (block.type === 'bullet' || block.type === 'ordered' || block.type === 'todo')) {
        if (block.content.trim() === '') {
          updateBlockType(id, 'text', {});
          focusBlock(id, 'start');
          return;
        }
        const props: BlockProperties = block.type === 'todo' ? { checked: false } : {};
        const newId = addBlock(id, block.type, '', props);
        focusBlock(newId, 'start');
        return;
      }

      const newId = addBlock(id, 'text', '');
      focusBlock(newId, 'start');
    },
    [addBlock, updateBlockType, focusBlock]
  );

  const handleSplitBlock = useCallback(
    (id: string, index: number, beforeContent: string, afterContent: string) => {
      const currentBlocks = blocksRef.current;
      const block = currentBlocks[index] ?? currentBlocks.find((b) => b.id === id);
      let nextType: BlockType = 'text';
      let nextProps: BlockProperties = {};

      if (block && (block.type === 'ordered' || block.type === 'todo')) {
        nextType = block.type;
        if (block.type === 'todo') {
          nextProps = { checked: false };
        }
      }

      const newId = splitBlock(id, beforeContent, afterContent, nextType, nextProps);
      if (newId) {
        focusBlock(newId, 'start');
      }
    },
    [splitBlock, focusBlock]
  );

  const handleBackspaceBlock = useCallback(
    (id: string, index: number) => {
      const currentBlocks = blocksRef.current;
      if (currentBlocks.length <= 1) return;

      const idx =
        index >= 0 && currentBlocks[index]?.id === id
          ? index
          : currentBlocks.findIndex((b) => b.id === id);
      if (idx === -1) return;

      deleteBlock(id);
      const targetBlock = idx > 0 ? currentBlocks[idx - 1] : currentBlocks[1];
      if (targetBlock) {
        focusBlock(targetBlock.id, idx > 0 ? 'end' : 'start');
      }
    },
    [deleteBlock, focusBlock]
  );

  const handleMergeBlock = useCallback(
    (id: string, index: number, _content: string) => {
      const currentBlocks = blocksRef.current;
      const idx =
        index >= 0 && currentBlocks[index]?.id === id
          ? index
          : currentBlocks.findIndex((b) => b.id === id);
      if (idx <= 0) return;

      const prevBlock = currentBlocks[idx - 1];
      if (!prevBlock || !TEXT_MERGEABLE_TYPES.has(prevBlock.type)) return;

      const caretOffset = mergeWithPreviousBlock(prevBlock.id, id);
      if (caretOffset !== null) {
        focusBlock(prevBlock.id, caretOffset);
      }
    },
    [mergeWithPreviousBlock, focusBlock]
  );

  const handleAddWidget = useCallback(
    (afterId: string) => {
      const widgetId = `widget-${Math.random().toString(36).substring(2, 6)}`;
      addBlock(afterId, 'widget', '', { widgetId });
      setActiveMenuId(null);
    },
    [addBlock]
  );

  const handleInlineFormat = useCallback(
    (formatType: string, value?: string, context?: FloatingBubbleFormatContext) => {
      if (!context) return;
      const targetBlock = blocksRef.current.find((b) => b.id === context.blockId);
      if (!targetBlock) return;

      const result = applyInlineFormat(
        targetBlock.content,
        context.start,
        context.end,
        formatType,
        value
      );

      if (result.content !== targetBlock.content) {
        updateBlockContent(targetBlock.id, result.content);
      }

      const restoreSelection = () => {
        const textareas = editorRef.current?.querySelectorAll('textarea[data-block-id]');
        if (!textareas) return;
        for (let i = 0; i < textareas.length; i++) {
          const el = textareas[i] as HTMLTextAreaElement;
          if (el.getAttribute('data-block-id') === context.blockId) {
            el.focus();
            el.setSelectionRange(result.selStart, result.selEnd);
            break;
          }
        }
      };

      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(restoreSelection);
      } else {
        setTimeout(restoreSelection, 0);
      }
    },
    [updateBlockContent]
  );

  const handlePageTitleChange = useCallback(
    (newTitle: string) => {
      const cleanNewTitle = newTitle.trim();
      if (!cleanNewTitle) return;

      const currentStoredMeta = ypages.get(activePage);
      const currentH1 = blocksRef.current.find(
        (b) => b.type === 'heading' && b.properties?.level === 1
      );
      const oldTitle = (
        currentStoredMeta?.title ||
        currentH1?.content ||
        derivedTitle ||
        ''
      ).trim();

      if (onRenamePage && activePage !== 'root-doc-node') {
        if (oldTitle && oldTitle !== cleanNewTitle) {
          onRenamePage(oldTitle, cleanNewTitle);
        }

        const stillExistsInPages = ypages.has(activePage);
        const stillHasBlocks = yblocks
          .toArray()
          .some((b) => (b?.parentId || 'root-doc-node') === activePage);

        if (
          (stillExistsInPages || stillHasBlocks) &&
          ypages.get(activePage)?.title !== cleanNewTitle
        ) {
          updatePageMeta({ title: cleanNewTitle });
          if (currentH1 && currentH1.content !== cleanNewTitle) {
            updateBlockContent(currentH1.id, cleanNewTitle);
          }
        }
      } else {
        updatePageMeta({ title: cleanNewTitle });
        if (currentH1 && currentH1.content !== cleanNewTitle) {
          updateBlockContent(currentH1.id, cleanNewTitle);
        }
      }
    },
    [activePage, derivedTitle, onRenamePage, updatePageMeta, updateBlockContent]
  );

  // Calculate word count across document
  const wordCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < blocks.length; i++) {
      if (!blocks[i].content) continue;
      const matches = blocks[i].content.match(/\S+/g);
      if (matches) count += matches.length;
    }
    return count;
  }, [blocks]);

  // Compute contiguous ordered-list numbers (1., 2., ...), resetting on non-ordered blocks
  const orderedNumbers = useMemo(() => {
    const map = new Map<string, number>();
    let count = 0;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const isOrdered =
        b.type === 'ordered' || (b.type === 'list' && b.properties?.listType === 'ordered');
      if (isOrdered) {
        count += 1;
        map.set(b.id, count);
      } else {
        count = 0;
      }
    }
    return map;
  }, [blocks]);

  const resolvedTheme: 'light' | 'dark' =
    theme ??
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light');

  const fontClass =
    pageMeta?.fontStyle === 'serif'
      ? 'font-serif'
      : pageMeta?.fontStyle === 'mono'
      ? 'font-mono'
      : 'font-sans';

  const layoutClass = pageMeta?.fullWidth ? 'max-w-6xl px-8' : 'max-w-3xl px-4';

  const backlinks = useMemo(() => {
    const list: Array<{
      pageId: string;
      pageTitle: string;
      pageIcon: string;
      blockContent: string;
      blockId: string;
    }> = [];
    const seenBlockIds = new Set<string>();

    const pagesMap = new Map(pages.map((p) => [p.id, p]));
    const rootHeading = allBlocks.find(
      (b) =>
        b.type === 'heading' &&
        b.properties?.level === 1 &&
        (!b.parentId || b.parentId === 'root-doc-node')
    );
    const precomputedRootTitle = rootHeading?.content || 'Root Note';

    allBlocks.forEach((block) => {
      const sourceId = block.parentId || 'root-doc-node';
      if (sourceId === activePage) return;

      if (!block.content) return;
      const matches = [...block.content.matchAll(/\[\[(.*?)\]\]/g)];
      matches.forEach((match) => {
        const rawInner = match[1] ?? '';
        const pipeIdx = rawInner.indexOf('|');
        const targetPart = pipeIdx !== -1 ? rawInner.slice(0, pipeIdx) : rawInner;
        const pageName = targetPart.replace(/[[\]]/g, '').trim();
        if (!pageName) return;

        const targetId = `page-${pageName.toLowerCase().replace(/\s+/g, '-')}`;
        const isMatch =
          targetId === activePage ||
          (activePage === 'root-doc-node' && pageName.toLowerCase() === 'root note');

        if (isMatch && !seenBlockIds.has(block.id)) {
          seenBlockIds.add(block.id);

          const sourceMeta = pagesMap.get(sourceId);
          let sourceTitle = sourceMeta?.title;
          if (!sourceTitle) {
            sourceTitle =
              sourceId === 'root-doc-node'
                ? precomputedRootTitle
                : derivePageTitleFromId(sourceId);
          }

          const sourceIcon = sourceMeta?.icon || (sourceId === 'root-doc-node' ? '📁' : '📄');

          list.push({
            pageId: sourceId,
            pageTitle: sourceTitle,
            pageIcon: sourceIcon,
            blockContent: block.content,
            blockId: block.id,
          });
        }
      });
    });

    return list;
  }, [allBlocks, pages, activePage]);

  return (
    <div
      ref={editorRef}
      data-testid="document-editor"
      className={`w-full mx-auto py-8 space-y-0.5 min-h-[60vh] transition-all ${fontClass} ${layoutClass}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && blocks.length > 0) {
          focusBlock(blocks[blocks.length - 1].id, 'end');
        }
      }}
    >
      {/* Floating Rich Text Format Toolbar */}
      <FloatingBubbleMenu
        onFormat={handleInlineFormat}
        {...(onAskAI ? { onAskAI } : {})}
      />

      {/* AFFiNE Document Header */}
      <div data-page-header="true">
        <PageHeader
          title={displayTitle}
          icon={pageMeta?.icon}
          coverUrl={pageMeta?.coverUrl}
          createdAt={pageMeta?.createdAt}
          blocksCount={blocks.length}
          wordCount={wordCount}
          isInfoExpanded={pageMeta?.isInfoExpanded !== false}
          onInfoExpandedChange={(expanded) => updatePageMeta({ isInfoExpanded: expanded })}
          onTitleChange={handlePageTitleChange}
          onIconChange={(icon) => updatePageMeta({ icon })}
          onCoverChange={(coverUrl) => updatePageMeta({ coverUrl })}
        />
      </div>

      {blocks.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground opacity-60">
          <span className="text-4xl mb-3">📝</span>
          <p className="text-sm font-medium">This document is empty</p>
          <p className="text-xs mt-1">Start typing or type &apos;/&apos; for commands</p>
          <button
            type="button"
            onClick={() => handleCreateBlock('root')}
            className="mt-4 px-4 py-1.5 hover:bg-muted text-foreground rounded-md text-xs font-semibold transition-colors"
            aria-label="Create first block"
          >
            Create first block
          </button>
        </div>
      )}

      {blocks.map((block, index) => {
        const isFocused = focusState?.id === block.id;

        return (
          <BlockRow
            key={block.id}
            block={block}
            index={index}
            orderedNumber={orderedNumbers.get(block.id)}
            isFocused={isFocused}
            focusPosition={isFocused ? focusState?.position : undefined}
            activeMenuId={activeMenuId}
            activePage={activePage}
            theme={resolvedTheme}
            onRenamePage={onRenamePage}
            handleCreateBlock={handleCreateBlock}
            handleBackspaceBlock={handleBackspaceBlock}
            handleAddWidget={handleAddWidget}
            updateBlockContent={updateBlockContent}
            updateBlockType={updateBlockType}
            deleteBlock={deleteBlock}
            setActiveMenuId={setActiveMenuId}
            draggedBlockId={draggedBlockId}
            dragOverBlockId={dragOverBlockId}
            handleDragStart={handleDragStart}
            handleDragOver={handleDragOver}
            handleDrop={handleDrop}
            handleDragEnd={handleDragEnd}
            titleOnFocusRef={titleOnFocusRef}
            updateBlockProperties={updateBlockProperties}
            handleEnterBlock={handleEnterBlock}
            handleSplitBlock={handleSplitBlock}
            handleMergeBlock={handleMergeBlock}
            onBlockFocus={handleBlockFocus}
            onBlockBlur={handleBlockBlur}
          />
        );
      })}

      {/* Drop Zone After Last Block */}
      {blocks.length > 0 && (
        <div
          data-testid="block-drop-end"
          onDragOver={(e) => {
            e.preventDefault();
            if (e.dataTransfer) {
              e.dataTransfer.dropEffect = 'move';
            }
            if (draggedBlockIdRef.current && dragOverBlockId !== END_DROP_ID) {
              setDragOverBlockId(END_DROP_ID);
            }
          }}
          onDragLeave={() => {
            if (dragOverBlockId === END_DROP_ID) {
              setDragOverBlockId(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverBlockId(null);
            const sourceId =
              draggedBlockIdRef.current || e.dataTransfer?.getData('text/plain') || '';
            const lastBlock = blocksRef.current[blocksRef.current.length - 1];
            if (sourceId && lastBlock && sourceId !== lastBlock.id) {
              moveBlock(sourceId, null, 'after');
            }
            setDraggedBlockId(null);
          }}
          className={`h-6 mx-4 rounded transition-colors ${
            dragOverBlockId === END_DROP_ID && draggedBlockId
              ? 'border-t-2 border-t-primary bg-muted/40'
              : ''
          }`}
        />
      )}

      {/* Backlinks Section */}
      <div className="mt-12 select-none border-t border-border pt-8 pb-12">
        <div className="flex flex-col gap-3">
          {/* Header Row */}
          <button
            type="button"
            onClick={() => setIsBacklinksExpanded(!isBacklinksExpanded)}
            className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider w-fit"
            aria-expanded={isBacklinksExpanded}
            aria-label={`${backlinks.length} backlinks`}
          >
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform ${
                isBacklinksExpanded ? 'rotate-90' : ''
              }`}
            />
            <Link2 className="w-3.5 h-3.5" />
            <span>{backlinks.length} Backlinks</span>
          </button>

          {/* Collapsible Content */}
          {isBacklinksExpanded && (
            <div className="pl-5">
              {backlinks.length === 0 ? (
                <p className="text-xs text-muted-foreground italic font-light">
                  No pages link to this document.
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 pr-2 scrollbar-thin">
                  {backlinks.map((backlink) => (
                    <button
                      key={backlink.blockId}
                      type="button"
                      onClick={() => {
                        if (onPageSelect) {
                          onPageSelect(backlink.pageId);
                        }
                      }}
                      className="w-full text-left p-2.5 rounded-xl border border-border bg-muted/30 hover:bg-muted/80 hover:border-border transition-all duration-200 flex flex-col gap-1.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-border group"
                      aria-label={`Go to referencing page: ${backlink.pageTitle}`}
                    >
                      {/* Referencing Page Info */}
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm shrink-0">{backlink.pageIcon}</span>
                        <span className="flex-1 min-w-0 text-xs font-semibold text-foreground group-hover:text-foreground transition-colors truncate">
                          {backlink.pageTitle}
                        </span>
                      </div>

                      {/* Context Content Block Preview */}
                      <div className="text-[11px] text-muted-foreground font-normal leading-relaxed truncate pl-6 border-l border-border">
                        {backlink.blockContent}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
