import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Heading1,
  Heading2,
  Heading3,
  AlignLeft,
  Cpu,
  GripVertical,
  Columns,
} from 'lucide-react';
import { BlockNode, BlockProperties, BlockType, KanbanColumn } from '@catnoted/shared';
import { SandboxFrame } from '@catnoted/agent-runtime';
import { TextBlock } from './TextBlock.js';
import { HeadingBlock } from './HeadingBlock.js';
import { CalloutBlock } from './CalloutBlock.js';
import { ToggleBlock } from './ToggleBlock.js';
import { CodeBlock } from './CodeBlock.js';
import { MathBlock } from './MathBlock.js';
import { TableBlock } from './TableBlock.js';
import { BookmarkBlock } from './BookmarkBlock.js';
import { ImageBlock } from './ImageBlock.js';
import { EmbedBlock } from './EmbedBlock.js';
import { KanbanBlock } from './KanbanBlock.js';
import { WidgetBlockPlaceholder } from './WidgetBlockPlaceholder.js';

export interface BlockRowProps {
  block: BlockNode;
  index: number;
  orderedNumber?: number;
  isFocused: boolean;
  focusPosition?: 'start' | 'end' | number;
  activeMenuId: string | null;
  activePage: string;
  theme?: 'light' | 'dark';
  onRenamePage?: (oldTitle: string, newTitle: string) => void;
  handleCreateBlock: (id: string) => void;
  handleBackspaceBlock: (id: string, index: number) => void;
  handleAddWidget: (id: string) => void;
  updateBlockContent: (id: string, val: string) => void;
  updateBlockType: (id: string, type: BlockType, props?: BlockProperties) => void;
  deleteBlock: (id: string) => void;
  setActiveMenuId: (id: string | null) => void;
  draggedBlockId: string | null;
  dragOverBlockId: string | null;
  handleDragStart: (e: React.DragEvent, id: string) => void;
  handleDragOver: (e: React.DragEvent, id: string) => void;
  handleDrop: (e: React.DragEvent, id: string) => void;
  handleDragEnd?: () => void;
  setFocusBlockId?: (id: string | null) => void;
  titleOnFocusRef: React.MutableRefObject<string>;
  updateBlockProperties: (id: string, props: Partial<BlockProperties>) => void;
  handleEnterBlock: (id: string, index: number) => void;
  handleSplitBlock?: (id: string, index: number, before: string, after: string) => void;
  handleMergeBlock?: (id: string, index: number, content: string) => void;
  onBlockFocus?: (id: string) => void;
  onBlockBlur?: (id: string) => void;
}

const BlockRowBase: React.FC<BlockRowProps> = ({
  block,
  index,
  orderedNumber,
  isFocused,
  focusPosition,
  activeMenuId,
  activePage,
  theme,
  onRenamePage,
  handleCreateBlock,
  handleBackspaceBlock,
  handleAddWidget,
  updateBlockContent,
  updateBlockType,
  deleteBlock,
  setActiveMenuId,
  draggedBlockId,
  dragOverBlockId,
  handleDragStart,
  handleDragOver,
  handleDrop,
  handleDragEnd,
  setFocusBlockId: _setFocusBlockId,
  titleOnFocusRef,
  updateBlockProperties,
  handleEnterBlock,
  handleSplitBlock,
  handleMergeBlock,
  onBlockFocus,
  onBlockBlur,
}) => {
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [editorCode, setEditorCode] = useState<Record<string, string>>({});
  const [rerunKeys, setRerunKeys] = useState<Record<string, number>>({});
  const [widgetErrors, setWidgetErrors] = useState<Record<string, { message: string }>>({});
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const isMenuOpen = activeMenuId === block.id;

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setActiveMenuId(null);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setActiveMenuId(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMenuOpen, setActiveMenuId]);

  const handleEditClick = (id: string, initialCode: string) => {
    setEditingWidgetId(id);
    setEditorCode((prev) => ({ ...prev, [id]: initialCode || '' }));
  };

  const handleRerun = (id: string) => {
    setRerunKeys((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    setWidgetErrors((prev) => {
      const updated = { ...prev };
      delete updated[id];
      return updated;
    });
  };

  const handleWidgetError = (id: string, err: { message: string }) => {
    setWidgetErrors((prev) => ({ ...prev, [id]: err }));
  };

  const onEnterBlock = React.useCallback(
    () => handleEnterBlock(block.id, index),
    [handleEnterBlock, block.id, index]
  );

  const onSplitBlock = React.useMemo(
    () =>
      handleSplitBlock
        ? (before: string, after: string) => handleSplitBlock(block.id, index, before, after)
        : undefined,
    [handleSplitBlock, block.id, index]
  );

  const onBackspaceBlockInner = React.useCallback(
    () => handleBackspaceBlock(block.id, index),
    [handleBackspaceBlock, block.id, index]
  );

  const onMergeBlock = React.useMemo(
    () =>
      handleMergeBlock
        ? (content: string) => handleMergeBlock(block.id, index, content)
        : undefined,
    [handleMergeBlock, block.id, index]
  );

  const onSetTypeBlock = React.useCallback(
    (type: string, props?: Record<string, unknown>) =>
      updateBlockType(block.id, type as BlockType, props as BlockProperties | undefined),
    [updateBlockType, block.id]
  );

  const onAddWidgetBlock = React.useCallback(
    () => handleAddWidget(block.id),
    [handleAddWidget, block.id]
  );

  const onChangeContent = React.useCallback(
    (val: string) => updateBlockContent(block.id, val),
    [updateBlockContent, block.id]
  );

  const onUpdatePropsBlock = React.useCallback(
    (props: Partial<BlockProperties>) => updateBlockProperties(block.id, props),
    [updateBlockProperties, block.id]
  );

  const onDeleteBlock = React.useCallback(
    () => deleteBlock(block.id),
    [deleteBlock, block.id]
  );

  const handleDefaultBlockFocus = React.useCallback(
    () => onBlockFocus?.(block.id),
    [onBlockFocus, block.id]
  );

  const handleDefaultBlockBlur = React.useCallback(
    () => onBlockBlur?.(block.id),
    [onBlockBlur, block.id]
  );

  const rawHeadingLevel = block.properties?.level ?? 2;
  const headingLevel = (
    rawHeadingLevel >= 1 && rawHeadingLevel <= 6 ? rawHeadingLevel : 2
  ) as 1 | 2 | 3 | 4 | 5 | 6;

  const resolvedTheme: 'light' | 'dark' =
    theme ??
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light');

  const resolvedFocusPosition = isFocused ? focusPosition : undefined;

  const renderBulletDots = () => (
    <div className="flex flex-col flex-shrink-0">
      {Array.from({
        // Single-pass loop avoids temporary split('\n') allocations during typing
        length: (() => {
          let count = 1;
          for (let i = 0; i < block.content.length; i++) {
            if (block.content[i] === '\n') count++;
          }
          return count;
        })(),
      }).map((_, i) => (
        <div key={i} className="h-7 w-1.5 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
        </div>
      ))}
    </div>
  );

  return (
    <div
      id={block.id}
      className={`group flex items-start gap-0 px-4 py-0.5 rounded-lg transition-all hover:bg-muted/50 hover:shadow-sm hover:ring-1 hover:ring-border ${
        dragOverBlockId === block.id && draggedBlockId !== block.id
          ? 'border-t-2 border-t-primary bg-muted/50'
          : ''
      } ${draggedBlockId === block.id ? 'opacity-50' : ''}`}
      onDragOver={(e) => handleDragOver(e, block.id)}
      onDrop={(e) => handleDrop(e, block.id)}
      onDragEnd={() => handleDragEnd?.()}
    >
      {/* Left Block Controls - fixed width gutter, never overlaps content */}
      <div
        className={`w-10 flex-shrink-0 flex items-start justify-end gap-0.5 px-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${
          block.type === 'heading'
            ? headingLevel === 1
              ? 'pt-2'
              : headingLevel === 2
              ? 'pt-1.5'
              : 'pt-1'
            : 'pt-1'
        }`}
      >
        <div ref={menuContainerRef} className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveMenuId(isMenuOpen ? null : block.id);
            }}
            draggable
            onDragStart={(e) => handleDragStart(e, block.id)}
            title="Drag to move, click for block settings"
            aria-label="Block settings and drag handle"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            className="p-1 cursor-grab active:cursor-grabbing hover:bg-muted rounded text-muted-foreground hover:text-foreground transition-colors flex items-center justify-center focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>

          {isMenuOpen && (
            <div
              className="absolute left-0 mt-1 w-40 bg-card border border-border rounded-xl shadow-lg z-50 py-1 text-xs"
              role="menu"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleCreateBlock(block.id);
                  setActiveMenuId(null);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-foreground focus-visible:outline-none focus-visible:bg-muted"
              >
                <Plus className="w-3.5 h-3.5" /> Add block below
              </button>
              <div className="w-full h-px bg-border my-1" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  updateBlockType(block.id, 'text');
                  setActiveMenuId(null);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-foreground focus-visible:outline-none focus-visible:bg-muted"
              >
                <AlignLeft className="w-3.5 h-3.5" /> Text Paragraph
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  updateBlockType(block.id, 'heading', { level: 1 });
                  setActiveMenuId(null);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-foreground focus-visible:outline-none focus-visible:bg-muted"
              >
                <Heading1 className="w-3.5 h-3.5" /> Heading 1
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  updateBlockType(block.id, 'heading', { level: 2 });
                  setActiveMenuId(null);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-foreground focus-visible:outline-none focus-visible:bg-muted"
              >
                <Heading2 className="w-3.5 h-3.5" /> Heading 2
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  updateBlockType(block.id, 'heading', { level: 3 });
                  setActiveMenuId(null);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-foreground focus-visible:outline-none focus-visible:bg-muted"
              >
                <Heading3 className="w-3.5 h-3.5" /> Heading 3
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  updateBlockType(block.id, 'kanban', { kanbanTitle: 'Kanban Board', columns: [] });
                  setActiveMenuId(null);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-foreground focus-visible:outline-none focus-visible:bg-muted"
              >
                <Columns className="w-3.5 h-3.5" /> Kanban Board
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleAddWidget(block.id)}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-foreground focus-visible:outline-none focus-visible:bg-muted"
              >
                <Cpu className="w-3.5 h-3.5" /> Insert AI Widget
              </button>
              <div className="border-t border-border my-1" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  deleteBlock(block.id);
                  setActiveMenuId(null);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-muted text-danger focus-visible:outline-none focus-visible:bg-muted"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Block
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Block Content — always to the right of controls */}
      <div className="flex-1 min-w-0 pr-4">
        {block.type === 'heading' && (
          <HeadingBlock
            id={block.id}
            content={block.content}
            level={headingLevel}
            onChange={onChangeContent}
            onEnter={onEnterBlock}
            onSplit={onSplitBlock}
            onBackspace={onBackspaceBlockInner}
            onMerge={onMergeBlock}
            onSetType={onSetTypeBlock}
            onAddWidget={onAddWidgetBlock}
            onFocus={() => {
              onBlockFocus?.(block.id);
              if (index === 0 && headingLevel === 1 && activePage !== 'root-doc-node') {
                titleOnFocusRef.current = block.content;
              }
            }}
            onBlur={() => {
              onBlockBlur?.(block.id);
              if (index === 0 && headingLevel === 1 && activePage !== 'root-doc-node' && onRenamePage) {
                const oldTitle = titleOnFocusRef.current.trim();
                const newTitle = block.content.trim();
                if (oldTitle && newTitle && oldTitle !== newTitle) {
                  onRenamePage(oldTitle, newTitle);
                }
              }
            }}
            focusOnMount={isFocused}
            focusPosition={resolvedFocusPosition}
          />
        )}

        {block.type === 'text' && (
          <div className="group">
            <TextBlock
              id={block.id}
              content={block.content}
              onChange={onChangeContent}
              onEnter={onEnterBlock}
              onSplit={onSplitBlock}
              onBackspace={onBackspaceBlockInner}
              onMerge={onMergeBlock}
              onSetType={onSetTypeBlock}
              onAddWidget={onAddWidgetBlock}
              focusOnMount={isFocused}
              focusPosition={resolvedFocusPosition}
              blockType={block.type}
              onFocus={handleDefaultBlockFocus}
              onBlur={handleDefaultBlockBlur}
            />
          </div>
        )}

        {(block.type === 'bullet' ||
          (block.type === 'list' &&
            block.properties?.listType !== 'ordered' &&
            block.properties?.listType !== 'todo')) && (
          <div className="flex items-start gap-2">
            {renderBulletDots()}
            <div className="flex-1 min-w-0">
              <TextBlock
                id={block.id}
                content={block.content}
                onChange={onChangeContent}
                onEnter={onEnterBlock}
                onSplit={onSplitBlock}
                onBackspace={onBackspaceBlockInner}
                onMerge={onMergeBlock}
                onSetType={onSetTypeBlock}
                onAddWidget={onAddWidgetBlock}
                focusOnMount={isFocused}
                focusPosition={resolvedFocusPosition}
                blockType="bullet"
                onFocus={handleDefaultBlockFocus}
                onBlur={handleDefaultBlockBlur}
              />
            </div>
          </div>
        )}

        {(block.type === 'ordered' ||
          (block.type === 'list' && block.properties?.listType === 'ordered')) && (
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-xs font-medium text-muted-foreground flex-shrink-0 min-w-[1.25rem] text-right">
              {orderedNumber ?? 1}.
            </span>
            <div className="flex-1 min-w-0">
              <TextBlock
                id={block.id}
                content={block.content}
                onChange={onChangeContent}
                onEnter={onEnterBlock}
                onSplit={onSplitBlock}
                onBackspace={onBackspaceBlockInner}
                onMerge={onMergeBlock}
                onSetType={onSetTypeBlock}
                onAddWidget={onAddWidgetBlock}
                focusOnMount={isFocused}
                focusPosition={resolvedFocusPosition}
                blockType="ordered"
                onFocus={handleDefaultBlockFocus}
                onBlur={handleDefaultBlockBlur}
              />
            </div>
          </div>
        )}

        {(block.type === 'todo' ||
          (block.type === 'list' && block.properties?.listType === 'todo')) && (
          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              aria-label="Toggle to-do completion"
              checked={!!block.properties?.checked}
              onChange={(e) =>
                updateBlockProperties(block.id, {
                  checked: e.target.checked,
                })
              }
              className="mt-1 w-3.5 h-3.5 rounded border-border bg-transparent accent-primary flex-shrink-0 cursor-pointer"
            />
            <div className="flex-1 min-w-0">
              <TextBlock
                id={block.id}
                content={block.content}
                onChange={onChangeContent}
                onEnter={onEnterBlock}
                onSplit={onSplitBlock}
                onBackspace={onBackspaceBlockInner}
                onMerge={onMergeBlock}
                onSetType={onSetTypeBlock}
                onAddWidget={onAddWidgetBlock}
                focusOnMount={isFocused}
                focusPosition={resolvedFocusPosition}
                blockType="todo"
                onFocus={handleDefaultBlockFocus}
                onBlur={handleDefaultBlockBlur}
              />
            </div>
          </div>
        )}

        {block.type === 'quote' && (
          <div className="flex gap-3">
            <div className="w-0.5 bg-primary rounded-full flex-shrink-0 self-stretch" />
            <div className="flex-1 min-w-0">
              <TextBlock
                id={block.id}
                content={block.content}
                onChange={onChangeContent}
                onEnter={onEnterBlock}
                onSplit={onSplitBlock}
                onBackspace={onBackspaceBlockInner}
                onMerge={onMergeBlock}
                onSetType={onSetTypeBlock}
                onAddWidget={onAddWidgetBlock}
                focusOnMount={isFocused}
                focusPosition={resolvedFocusPosition}
                blockType={block.type}
                onFocus={handleDefaultBlockFocus}
                onBlur={handleDefaultBlockBlur}
              />
            </div>
          </div>
        )}

        {block.type === 'callout' && (
          <CalloutBlock
            id={block.id}
            content={block.content}
            icon={block.properties?.calloutIcon}
            bg={block.properties?.calloutBg}
            onChange={onChangeContent}
            onUpdateProps={onUpdatePropsBlock}
            onEnter={onEnterBlock}
            onBackspace={onBackspaceBlockInner}
            onFocus={handleDefaultBlockFocus}
            focusOnMount={isFocused}
          />
        )}

        {block.type === 'toggle' && (
          <ToggleBlock
            id={block.id}
            content={block.content}
            expanded={block.properties?.expanded !== false}
            childItems={
              Array.isArray(block.properties?.childItems)
                ? (block.properties.childItems as string[])
                : undefined
            }
            onChange={onChangeContent}
            onUpdateProps={onUpdatePropsBlock}
            onEnter={onEnterBlock}
            onBackspace={onBackspaceBlockInner}
            onFocus={handleDefaultBlockFocus}
            focusOnMount={isFocused}
          />
        )}

        {block.type === 'code' && (
          <CodeBlock
            id={block.id}
            content={block.content}
            language={block.properties?.language}
            onChange={onChangeContent}
            onUpdateProps={onUpdatePropsBlock}
            onDelete={onDeleteBlock}
          />
        )}

        {block.type === 'math' && (
          <MathBlock
            id={block.id}
            content={block.content}
            onChange={onChangeContent}
            onDelete={onDeleteBlock}
          />
        )}

        {block.type === 'table' && (
          <TableBlock
            id={block.id}
            rows={Array.isArray(block.properties?.rows) ? block.properties.rows : undefined}
            onUpdateProps={onUpdatePropsBlock}
            onDelete={onDeleteBlock}
          />
        )}

        {block.type === 'kanban' && (
          <KanbanBlock
            id={block.id}
            title={block.properties?.kanbanTitle || block.content}
            columns={
              Array.isArray(block.properties?.columns)
                ? (block.properties.columns as KanbanColumn[])
                : undefined
            }
            onUpdateProps={onUpdatePropsBlock}
            onUpdateContent={onChangeContent}
            onDelete={onDeleteBlock}
          />
        )}

        {block.type === 'bookmark' && (
          <BookmarkBlock
            id={block.id}
            bookmarkUrl={block.properties?.bookmarkUrl}
            bookmarkTitle={block.properties?.bookmarkTitle}
            bookmarkDescription={block.properties?.bookmarkDescription}
            bookmarkFavicon={block.properties?.bookmarkFavicon}
            onUpdateProps={onUpdatePropsBlock}
            onDelete={onDeleteBlock}
          />
        )}

        {block.type === 'embed' && (
          <EmbedBlock
            id={block.id}
            refPageId={block.properties?.refPageId}
            activePage={activePage}
            onUpdateProps={onUpdatePropsBlock}
            onDelete={onDeleteBlock}
          />
        )}

        {block.type === 'image' && (
          <ImageBlock
            id={block.id}
            url={block.properties?.url}
            caption={block.properties?.caption}
            width={block.properties?.width}
            align={block.properties?.align}
            onUpdateProps={onUpdatePropsBlock}
            onDelete={onDeleteBlock}
          />
        )}

        {block.type === 'divider' && (
          <div className="py-2">
            <hr className="border-border" />
          </div>
        )}

        {block.type === 'widget' &&
          (block.properties?.srcDoc ? (
            <div className="w-full my-4 border border-border rounded-2xl bg-card overflow-hidden shadow-sm">
              <div className="h-8 border-b border-border bg-muted/50 px-3 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                <span>Widget Render Sandbox</span>
                <div className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleEditClick(block.id, block.properties?.srcDoc || '')}
                    className="text-muted-foreground hover:text-foreground font-sans flex items-center gap-1 cursor-pointer font-medium focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border rounded"
                  >
                    ✎ Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRerun(block.id)}
                    className="text-muted-foreground hover:text-foreground font-sans flex items-center gap-1 cursor-pointer font-medium focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border rounded"
                  >
                    ↻ Rerun
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteBlock}
                    className="text-danger hover:opacity-80 font-sans cursor-pointer font-medium focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border rounded"
                  >
                    ✕ Delete
                  </button>
                </div>
              </div>

              {editingWidgetId === block.id && (
                <div className="p-3 border-b border-border bg-muted/30 space-y-2">
                  <textarea
                    value={editorCode[block.id] ?? block.properties?.srcDoc ?? ''}
                    onChange={(e) =>
                      setEditorCode((prev) => ({ ...prev, [block.id]: e.target.value }))
                    }
                    className="w-full h-40 p-2 font-mono text-xs bg-muted text-foreground rounded-lg border border-border focus:outline-none focus-visible:ring-1 focus-visible:ring-border resize-y"
                    placeholder="Write widget code here..."
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingWidgetId(null)}
                      className="px-2 py-1 text-[10px] font-sans font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const newCode = editorCode[block.id] ?? block.properties?.srcDoc ?? '';
                        updateBlockProperties(block.id, { srcDoc: newCode });
                        handleRerun(block.id);
                      }}
                      className="px-2.5 py-1 text-[10px] font-sans font-semibold bg-primary text-primary-foreground hover:bg-primary/90 rounded-md transition-colors cursor-pointer"
                    >
                      Run Code
                    </button>
                  </div>
                </div>
              )}

              {widgetErrors[block.id] ? (
                <div className="p-4 mx-3 my-2 bg-destructive border border-destructive-border rounded-xl flex flex-col items-center justify-center text-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-danger/15 flex items-center justify-center text-danger">
                    ⚠
                  </div>
                  <p className="text-xs font-semibold text-destructive-foreground">
                    Widget Render Failed
                  </p>
                  <p className="text-[10px] font-mono text-destructive-foreground/90 max-w-md break-all">
                    {widgetErrors[block.id].message}
                  </p>
                  <div className="flex gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => handleEditClick(block.id, block.properties?.srcDoc || '')}
                      className="px-3 py-1 bg-background hover:bg-muted border border-border text-foreground rounded-lg text-[10px] font-semibold transition-colors cursor-pointer"
                    >
                      Edit Code
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRerun(block.id)}
                      className="px-3 py-1 bg-danger hover:bg-danger/90 text-white rounded-lg text-[10px] font-semibold transition-colors cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : (
                <SandboxFrame
                  key={rerunKeys[block.id] || 0}
                  srcDoc={block.properties?.srcDoc || ''}
                  theme={resolvedTheme}
                  widgetId={block.properties?.widgetId}
                  onError={(err) => handleWidgetError(block.id, err)}
                />
              )}
            </div>
          ) : (
            <WidgetBlockPlaceholder
              id={block.id}
              properties={block.properties}
              onDelete={onDeleteBlock}
              onUpdateProps={onUpdatePropsBlock}
            />
          ))}
      </div>
    </div>
  );
};

export const BlockRow = React.memo(BlockRowBase, (prev, next) => {
  return (
    prev.block.id === next.block.id &&
    prev.block.content === next.block.content &&
    prev.block.type === next.block.type &&
    JSON.stringify(prev.block.properties) === JSON.stringify(next.block.properties) &&
    prev.index === next.index &&
    prev.orderedNumber === next.orderedNumber &&
    prev.isFocused === next.isFocused &&
    prev.focusPosition === next.focusPosition &&
    prev.activePage === next.activePage &&
    prev.theme === next.theme &&
    prev.activeMenuId === next.activeMenuId &&
    prev.draggedBlockId === next.draggedBlockId &&
    prev.dragOverBlockId === next.dragOverBlockId
  );
});
