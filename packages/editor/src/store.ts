import { useState, useEffect, useCallback } from 'react';
import * as Y from 'yjs';
import { BlockNode, BlockType, BlockProperties, PageMeta } from '@catnoted/shared';
import { IndexeddbPersistence } from 'y-indexeddb';

export const ydoc = new Y.Doc();
export const ypages = ydoc.getMap<PageMeta>('pages');
export const yblocks = ydoc.getArray<BlockNode>('blocks');
export const LOCAL_ORIGIN = 'catnoted-local';
const SYSTEM_ORIGIN = 'catnoted-system';

export const undoManager = new Y.UndoManager([yblocks, ypages], {
  trackedOrigins: new Set([LOCAL_ORIGIN]),
  captureTimeout: 500,
});

const provider =
  typeof window !== 'undefined' && typeof indexedDB !== 'undefined'
    ? new IndexeddbPersistence('catnoted-doc', ydoc)
    : null;

let persistenceSynced = !provider || Boolean(provider.synced);
if (provider && !persistenceSynced && typeof provider.on === 'function') {
  provider.on('synced', () => {
    persistenceSynced = true;
  });
}

const initializedPages = new Set<string>();
let lastEditedBlockId: string | null = null;

// Test hooks for deterministic verification of IndexedDB sync gating
let testSyncOverride: boolean | null = null;
let testAllowSeedingOverride: boolean | null = null;

export const __setTestPersistenceState = (opts: {
  synced?: boolean | null;
  allowSeeding?: boolean | null;
  resetInitialized?: boolean;
}) => {
  if (opts.synced !== undefined) testSyncOverride = opts.synced;
  if (opts.allowSeeding !== undefined) testAllowSeedingOverride = opts.allowSeeding;
  if (opts.resetInitialized) initializedPages.clear();
};

export const isPersistenceSynced = (): boolean => {
  if (testSyncOverride !== null) return testSyncOverride;
  if (!provider) return true;
  return persistenceSynced || Boolean(provider.synced);
};

const shouldSkipAutoSeed = (): boolean => {
  if (testAllowSeedingOverride !== null) return !testAllowSeedingOverride;
  return typeof process !== 'undefined' && (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST));
};

// Automatically reset undo history & initialized state when external test cleanup wipes the store
ydoc.on('afterTransaction', (tr: Y.Transaction) => {
  if (tr.origin !== LOCAL_ORIGIN && tr.origin !== SYSTEM_ORIGIN && yblocks.length === 0 && ypages.size === 0) {
    undoManager.clear();
    initializedPages.clear();
    lastEditedBlockId = null;
  }
});

const createBlockId = () => `block-${Math.random().toString(36).substring(2, 11)}`;
const createPageSlug = (title: string): string => {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
  return slug || Math.random().toString(36).substring(2, 11);
};

const formatJournalDateUTC = (dateStr: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : new Date(dateStr);
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  };
  return !isNaN(date.getTime()) ? date.toLocaleDateString('en-US', options) : dateStr;
};

const buildJournalBlocks = (pageId: string, formattedDate: string, templateId: string): BlockNode[] => {
  const newBlocks: BlockNode[] = [];
  const headingId = createBlockId();

  if (templateId === 'reflection') {
    newBlocks.push(
      {
        id: headingId,
        type: 'heading',
        content: `Daily Reflection — ${formattedDate}`,
        properties: { level: 1 },
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'heading',
        content: 'What went well today? ✨',
        properties: { level: 2 },
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'text',
        content: '',
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'heading',
        content: 'What could have been better? 🛠️',
        properties: { level: 2 },
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'text',
        content: '',
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'heading',
        content: 'Three things I am grateful for 🙏',
        properties: { level: 2 },
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'bullet',
        content: 'Today, I am grateful for...',
        parentId: pageId,
      }
    );
  } else if (templateId === 'gratitude') {
    newBlocks.push(
      {
        id: headingId,
        type: 'heading',
        content: `Gratitude Journal — ${formattedDate}`,
        properties: { level: 1 },
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'bullet',
        content: 'Three wonderful things that happened today:',
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'bullet',
        content: 'How I will improve my tomorrow:',
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'bullet',
        content: 'My positive affirmation for today:',
        parentId: pageId,
      }
    );
  } else {
    newBlocks.push(
      {
        id: headingId,
        type: 'heading',
        content: formattedDate,
        properties: { level: 1 },
        parentId: pageId,
      },
      {
        id: createBlockId(),
        type: 'text',
        content: '',
        parentId: pageId,
      }
    );
  }

  return newBlocks;
};

export const deduplicateYBlocks = () => {
  const arr = yblocks.toArray();
  const seenIds = new Set<string>();
  const indicesToDelete: number[] = [];
  for (let i = 0; i < arr.length; i++) {
    const block = arr[i];
    if (!block || !block.id) {
      indicesToDelete.push(i);
      continue;
    }
    if (seenIds.has(block.id)) {
      indicesToDelete.push(i);
    } else {
      seenIds.add(block.id);
    }
  }

  if (indicesToDelete.length > 0) {
    ydoc.transact(() => {
      // Delete backwards to avoid index shifts
      for (let j = indicesToDelete.length - 1; j >= 0; j--) {
        yblocks.delete(indicesToDelete[j], 1);
      }
    }, SYSTEM_ORIGIN);
  }
};

const areEqualShallowOrJson = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a == null || b == null) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

export function useDocumentStore(pageId: string = 'root-doc-node') {
  const [blocks, setBlocks] = useState<BlockNode[]>([]);
  const [allBlocks, setAllBlocks] = useState<BlockNode[]>([]);
  const [pages, setPages] = useState<PageMeta[]>([]);
  const [deletedPages, setDeletedPages] = useState<PageMeta[]>([]);
  const [pageMeta, setPageMeta] = useState<PageMeta | null>(null);
  const [canUndo, setCanUndo] = useState<boolean>(undoManager.canUndo());
  const [canRedo, setCanRedo] = useState<boolean>(undoManager.canRedo());

  useEffect(() => {
    const computeAndSetState = () => {
      deduplicateYBlocks();
      const rawBlocks = yblocks.toArray();

      // Collect deleted page IDs so allBlocks excludes soft-deleted pages
      const deletedSet = new Set<string>();
      const pagesJson = ypages.toJSON() as Record<string, PageMeta>;
      const allPages = pagesJson ? Object.values(pagesJson) : [];
      for (let i = 0; i < allPages.length; i++) {
        const p = allPages[i];
        if (p?.isDeleted && p.id) {
          deletedSet.add(p.id);
        }
      }

      const seenPage = new Set<string>();
      const dedupedPageBlocks: BlockNode[] = [];
      const seenAll = new Set<string>();
      const nonDeletedAllBlocks: BlockNode[] = [];

      for (let i = 0; i < rawBlocks.length; i++) {
        const b = rawBlocks[i];
        if (!b || !b.id) continue;
        const blockParent = b.parentId || 'root-doc-node';

        if (!seenAll.has(b.id)) {
          seenAll.add(b.id);
          if (!deletedSet.has(blockParent)) {
            nonDeletedAllBlocks.push(b);
          }
        }

        if (blockParent === pageId && !seenPage.has(b.id)) {
          seenPage.add(b.id);
          dedupedPageBlocks.push(b);
        }
      }

      // Gate default block/journal seeding in browser runtime until IndexedDB 'synced' resolves
      if (!shouldSkipAutoSeed() && isPersistenceSynced() && !initializedPages.has(pageId)) {
        initializedPages.add(pageId);
        const currentMeta = ypages.get(pageId);
        if (dedupedPageBlocks.length === 0 && !currentMeta?.isDeleted) {
          if (pageId === 'root-doc-node') {
            ydoc.transact(() => {
              yblocks.insert(yblocks.length, [
                {
                  id: 'block-init-1',
                  type: 'heading',
                  content: 'Selamat Datang di CatNoted! 🐱',
                  properties: { level: 1 },
                  parentId: 'root-doc-node',
                },
                {
                  id: 'block-init-2',
                  type: 'text',
                  content:
                    'Ini adalah editor dokumen berbasis blok yang didukung oleh Yjs CRDT. Tekan Enter untuk membuat paragraf baru, atau ubah tipe blok.',
                  parentId: 'root-doc-node',
                },
              ]);
            }, SYSTEM_ORIGIN);
            return;
          } else if (pageId.startsWith('journal-')) {
            const dateStr = pageId.slice(8);
            const formattedDate = formatJournalDateUTC(dateStr);
            const templateId =
              typeof window !== 'undefined' ? localStorage.getItem('catnoted_journal_template') || 'empty' : 'empty';

            ydoc.transact(() => {
              if (!ypages.get(pageId)) {
                ypages.set(pageId, {
                  id: pageId,
                  title: formattedDate,
                  icon: '📅',
                  fontStyle: 'sans',
                  fullWidth: false,
                  isFavorite: false,
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                  journalDate: dateStr,
                  isDeleted: false,
                });
              }
              yblocks.insert(yblocks.length, buildJournalBlocks(pageId, formattedDate, templateId));
            }, SYSTEM_ORIGIN);
            return;
          } else {
            const rawName = pageId.startsWith('page-') ? pageId.slice(5) : pageId;
            const derivedName = rawName
              .split('-')
              .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
              .join(' ')
              .trim();
            const pageName = currentMeta?.title || derivedName || 'Untitled';

            ydoc.transact(() => {
              yblocks.insert(yblocks.length, [
                {
                  id: createBlockId(),
                  type: 'heading',
                  content: pageName,
                  properties: { level: 1 },
                  parentId: pageId,
                },
              ]);
            }, SYSTEM_ORIGIN);
            return;
          }
        }
      }

      setBlocks((prev) => {
        if (prev.length !== dedupedPageBlocks.length) return dedupedPageBlocks;
        for (let i = 0; i < prev.length; i++) {
          if (prev[i] !== dedupedPageBlocks[i]) return dedupedPageBlocks;
        }
        return prev;
      });

      setAllBlocks((prev) => {
        if (prev.length !== nonDeletedAllBlocks.length) return nonDeletedAllBlocks;
        for (let i = 0; i < prev.length; i++) {
          if (prev[i] !== nonDeletedAllBlocks[i]) return nonDeletedAllBlocks;
        }
        return prev;
      });
    };

    const updatePageMetadata = () => {
      const currentMeta = ypages.get(pageId);
      if (currentMeta) {
        setPageMeta(currentMeta);
      } else {
        setPageMeta({
          id: pageId,
          title: pageId === 'root-doc-node' ? 'Root Note' : pageId,
          icon: '📄',
          fontStyle: 'sans',
          fullWidth: false,
          isFavorite: false,
          createdAt: Date.now(),
          isDeleted: false,
        });
      }
      const pagesJson = ypages.toJSON() as Record<string, PageMeta>;
      const allPages = pagesJson ? Object.values(pagesJson) : [];
      const activePages: PageMeta[] = [];
      const delPages: PageMeta[] = [];
      for (let i = 0; i < allPages.length; i++) {
        const p = allPages[i];
        if (p?.isDeleted) {
          delPages.push(p);
        } else if (p) {
          activePages.push(p);
        }
      }
      setPages(activePages);
      setDeletedPages(delPages);
    };

    const updateUndoState = () => {
      setCanUndo(undoManager.canUndo());
      setCanRedo(undoManager.canRedo());
    };

    computeAndSetState();
    updatePageMetadata();
    updateUndoState();

    const blocksObserver = () => {
      computeAndSetState();
      updateUndoState();
    };

    const pagesObserver = () => {
      updatePageMetadata();
      computeAndSetState();
      updateUndoState();
    };

    yblocks.observe(blocksObserver);
    ypages.observe(pagesObserver);

    undoManager.on('stack-item-added', updateUndoState);
    undoManager.on('stack-item-popped', updateUndoState);
    undoManager.on('stack-cleared', updateUndoState);

    const handleSync = () => {
      persistenceSynced = true;
      computeAndSetState();
      updatePageMetadata();
      updateUndoState();
    };
    if (provider && typeof provider.on === 'function') {
      provider.on('synced', handleSync);
    }

    return () => {
      yblocks.unobserve(blocksObserver);
      ypages.unobserve(pagesObserver);
      undoManager.off('stack-item-added', updateUndoState);
      undoManager.off('stack-item-popped', updateUndoState);
      undoManager.off('stack-cleared', updateUndoState);
      if (provider && typeof provider.off === 'function') {
        provider.off('synced', handleSync);
      }
    };
  }, [pageId]);

  const addBlock = useCallback(
    (
      afterId: string | null,
      type: BlockType = 'text',
      content: string = '',
      properties: BlockProperties = {}
    ) => {
      const newBlock: BlockNode = {
        id: createBlockId(),
        type,
        content,
        properties:
          Object.keys(properties).length > 0 ? properties : type === 'heading' ? { level: 2 } : {},
        parentId: pageId,
      };

      undoManager.stopCapturing();
      lastEditedBlockId = null;

      ydoc.transact(() => {
        if (afterId === null) {
          // Insert after last block of current page if any, else end of yblocks
          const arr = yblocks.toArray();
          let lastIdx = -1;
          for (let i = arr.length - 1; i >= 0; i--) {
            if (arr[i] && (arr[i].parentId || 'root-doc-node') === pageId) {
              lastIdx = i;
              break;
            }
          }
          if (lastIdx !== -1) {
            yblocks.insert(lastIdx + 1, [newBlock]);
          } else {
            yblocks.insert(yblocks.length, [newBlock]);
          }
        } else {
          const index = yblocks.toArray().findIndex((b) => b.id === afterId);
          if (index !== -1) {
            yblocks.insert(index + 1, [newBlock]);
          } else {
            yblocks.insert(yblocks.length, [newBlock]);
          }
        }
      }, LOCAL_ORIGIN);

      return newBlock.id;
    },
    [pageId]
  );

  const updateBlockContent = useCallback((id: string, content: string) => {
    const arr = yblocks.toArray();
    let hasChanges = false;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i]?.id === id && arr[i].content !== content) {
        hasChanges = true;
        break;
      }
    }
    if (!hasChanges) return;

    if (lastEditedBlockId !== null && lastEditedBlockId !== id) {
      undoManager.stopCapturing();
    }
    lastEditedBlockId = id;

    ydoc.transact(() => {
      const currentArr = yblocks.toArray();
      for (let i = currentArr.length - 1; i >= 0; i--) {
        if (currentArr[i]?.id === id) {
          const current = yblocks.get(i);
          if (current.content === content) continue;
          const updated: BlockNode = { ...current, content };
          yblocks.delete(i, 1);
          yblocks.insert(i, [updated]);
        }
      }
    }, LOCAL_ORIGIN);
  }, []);

  const updateBlockType = useCallback((id: string, type: BlockType, properties?: BlockProperties) => {
    const nextProps =
      properties !== undefined ? properties : type === 'heading' ? { level: 2 } : {};
    const arr = yblocks.toArray();
    let hasChanges = false;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (b?.id === id) {
        if (b.type !== type || !areEqualShallowOrJson(b.properties || {}, nextProps)) {
          hasChanges = true;
          break;
        }
      }
    }
    if (!hasChanges) return;

    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      const currentArr = yblocks.toArray();
      for (let i = currentArr.length - 1; i >= 0; i--) {
        if (currentArr[i]?.id === id) {
          const current = yblocks.get(i);
          const updated: BlockNode = {
            ...current,
            type,
            properties: nextProps as BlockProperties,
          };
          yblocks.delete(i, 1);
          yblocks.insert(i, [updated]);
        }
      }
    }, LOCAL_ORIGIN);
  }, []);

  const updateBlockProperties = useCallback((id: string, propsPartial: Partial<BlockProperties>) => {
    const arr = yblocks.toArray();
    let hasChanges = false;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (b?.id === id) {
        const merged = { ...(b.properties || {}), ...propsPartial };
        if (!areEqualShallowOrJson(b.properties || {}, merged)) {
          hasChanges = true;
          break;
        }
      }
    }
    if (!hasChanges) return;

    if (lastEditedBlockId !== null && lastEditedBlockId !== id) {
      undoManager.stopCapturing();
    }
    lastEditedBlockId = id;

    ydoc.transact(() => {
      const currentArr = yblocks.toArray();
      for (let i = currentArr.length - 1; i >= 0; i--) {
        if (currentArr[i]?.id === id) {
          const current = yblocks.get(i);
          const updated: BlockNode = {
            ...current,
            properties: {
              ...current.properties,
              ...propsPartial,
            },
          };
          yblocks.delete(i, 1);
          yblocks.insert(i, [updated]);
        }
      }
    }, LOCAL_ORIGIN);
  }, []);

  const splitBlock = useCallback(
    (
      id: string,
      beforeContent: string,
      afterContent: string,
      newType: BlockType = 'text',
      newProperties: BlockProperties = {}
    ): string | null => {
      const newId = createBlockId();
      const newBlock: BlockNode = {
        id: newId,
        type: newType,
        content: afterContent,
        properties:
          Object.keys(newProperties).length > 0
            ? newProperties
            : newType === 'heading'
              ? { level: 2 }
              : {},
        parentId: pageId,
      };

      undoManager.stopCapturing();
      lastEditedBlockId = null;

      let inserted = false;
      ydoc.transact(() => {
        const arr = yblocks.toArray();
        const index = arr.findIndex((b) => b?.id === id);
        if (index === -1) return;

        const current = yblocks.get(index);
        if (current.content !== beforeContent) {
          const updated: BlockNode = { ...current, content: beforeContent };
          yblocks.delete(index, 1);
          yblocks.insert(index, [updated]);
        }
        yblocks.insert(index + 1, [newBlock]);
        inserted = true;
      }, LOCAL_ORIGIN);

      return inserted ? newId : null;
    },
    [pageId]
  );

  const mergeWithPreviousBlock = useCallback((prevId: string, currentId: string): number | null => {
    const arr = yblocks.toArray();
    const prevBlock = arr.find((b) => b?.id === prevId);
    const currBlock = arr.find((b) => b?.id === currentId);
    if (!prevBlock || !currBlock) return null;

    const caretOffset = prevBlock.content.length;

    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      if (currBlock.content.length > 0) {
        const currentArr = yblocks.toArray();
        for (let i = currentArr.length - 1; i >= 0; i--) {
          if (currentArr[i]?.id === prevId) {
            const p = yblocks.get(i);
            const updated: BlockNode = { ...p, content: p.content + currBlock.content };
            yblocks.delete(i, 1);
            yblocks.insert(i, [updated]);
          }
        }
      }
      const afterArr = yblocks.toArray();
      for (let i = afterArr.length - 1; i >= 0; i--) {
        if (afterArr[i]?.id === currentId) {
          yblocks.delete(i, 1);
        }
      }
    }, LOCAL_ORIGIN);

    return caretOffset;
  }, []);

  const duplicateBlock = useCallback(
    (id: string) => {
      const targetBlock = blocks.find((b) => b.id === id);
      if (!targetBlock) return null;

      return addBlock(
        id,
        targetBlock.type,
        targetBlock.content,
        JSON.parse(JSON.stringify(targetBlock.properties || {}))
      );
    },
    [blocks, addBlock]
  );

  const deleteBlock = useCallback((id: string) => {
    const arr = yblocks.toArray();
    if (!arr.some((b) => b?.id === id)) return;

    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      const currentArr = yblocks.toArray();
      for (let i = currentArr.length - 1; i >= 0; i--) {
        if (currentArr[i]?.id === id) {
          yblocks.delete(i, 1);
        }
      }
    }, LOCAL_ORIGIN);
  }, []);

  const updatePageMeta = useCallback(
    (metaPartial: Partial<PageMeta>) => {
      undoManager.stopCapturing();
      lastEditedBlockId = null;

      ydoc.transact(() => {
        const current = ypages.get(pageId) || {
          id: pageId,
          title: pageId === 'root-doc-node' ? 'Root Note' : pageId,
          icon: '📄',
          createdAt: Date.now(),
        };
        const updated: PageMeta = {
          ...current,
          ...metaPartial,
          updatedAt: Date.now(),
        };
        ypages.set(pageId, updated);
        setPageMeta(updated);
      }, LOCAL_ORIGIN);
    },
    [pageId]
  );

  const createPage = useCallback((title: string = 'Untitled', icon: string = '📄') => {
    const cleanTitle = (title ?? '').trim() || 'Untitled';
    const baseId = `page-${createPageSlug(cleanTitle)}`;
    const existingBlockParents = new Set(
      yblocks
        .toArray()
        .map((b) => b?.parentId)
        .filter((pid): pid is string => Boolean(pid))
    );

    let newPageId = baseId;
    let suffix = 2;
    while (ypages.has(newPageId) || existingBlockParents.has(newPageId)) {
      newPageId = `${baseId}-${suffix++}`;
    }

    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      const now = Date.now();
      ypages.set(newPageId, {
        id: newPageId,
        title: cleanTitle,
        icon,
        fontStyle: 'sans',
        fullWidth: false,
        isFavorite: false,
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
      });

      yblocks.insert(yblocks.length, [
        {
          id: createBlockId(),
          type: 'heading',
          content: cleanTitle,
          properties: { level: 1 },
          parentId: newPageId,
        },
        {
          id: createBlockId(),
          type: 'text',
          content: '',
          parentId: newPageId,
        },
      ]);
    }, LOCAL_ORIGIN);

    initializedPages.add(newPageId);
    return newPageId;
  }, []);

  const renamePage = useCallback((oldPageId: string, newTitle: string, explicitOldTitle?: string) => {
    const cleanNewTitle = (newTitle ?? '').trim();
    if (oldPageId === 'root-doc-node' || !cleanNewTitle) return oldPageId;

    const page = ypages.get(oldPageId);
    const arrSnapshot = yblocks.toArray();
    const pageH1 = arrSnapshot.find(
      (b) => b && b.parentId === oldPageId && b.type === 'heading' && b.properties?.level === 1
    );
    const derivedTitle = oldPageId.startsWith('page-')
      ? oldPageId
          .slice(5)
          .split('-')
          .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
          .join(' ')
          .trim()
      : oldPageId;

    const oldTitle = (explicitOldTitle?.trim() || page?.title || pageH1?.content || derivedTitle || '').trim();
    if (page && oldTitle === cleanNewTitle) return oldPageId;

    const baseId = `page-${createPageSlug(cleanNewTitle)}`;
    const existingBlockParents = new Set(
      arrSnapshot.map((b) => b?.parentId).filter((pid): pid is string => Boolean(pid))
    );

    let newPageId = baseId;
    if (newPageId !== oldPageId) {
      let suffix = 2;
      while ((ypages.has(newPageId) || existingBlockParents.has(newPageId)) && newPageId !== oldPageId) {
        newPageId = `${baseId}-${suffix++}`;
      }
    }

    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      const baseMeta: PageMeta = page || {
        id: oldPageId,
        title: oldTitle || cleanNewTitle,
        icon: '📄',
        fontStyle: 'sans',
        fullWidth: false,
        isFavorite: false,
        createdAt: Date.now(),
        isDeleted: false,
      };
      const updatedPage: PageMeta = {
        ...baseMeta,
        id: newPageId,
        title: cleanNewTitle,
        updatedAt: Date.now(),
      };
      if (page && newPageId !== oldPageId) {
        ypages.delete(oldPageId);
      }
      ypages.set(newPageId, updatedPage);

      const arr = yblocks.toArray();
      const escapedTitle = oldTitle.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
      const wikiRegex = oldTitle ? new RegExp(`\\[\\[${escapedTitle}(\\|[^\\]]*)?\\]\\]`, 'gi') : null;

      for (let i = arr.length - 1; i >= 0; i--) {
        const b = arr[i];
        if (!b) continue;

        let changed = false;
        let updatedBlock: BlockNode = { ...b };

        if (b.parentId === oldPageId) {
          if (newPageId !== oldPageId) {
            updatedBlock.parentId = newPageId;
            changed = true;
          }
          if (
            b.type === 'heading' &&
            b.properties?.level === 1 &&
            oldTitle &&
            b.content.trim().toLowerCase() === oldTitle.toLowerCase() &&
            b.content !== cleanNewTitle
          ) {
            updatedBlock.content = cleanNewTitle;
            changed = true;
          }
        }

        if (b.content && wikiRegex) {
          wikiRegex.lastIndex = 0;
          if (wikiRegex.test(b.content)) {
            wikiRegex.lastIndex = 0;
            updatedBlock.content = b.content.replace(wikiRegex, (_m, alias) =>
              alias ? `[[${cleanNewTitle}${alias}]]` : `[[${cleanNewTitle}]]`
            );
            changed = true;
          }
        }

        if (b.type === 'embed' && b.properties?.refPageId === oldPageId && newPageId !== oldPageId) {
          updatedBlock = {
            ...updatedBlock,
            properties: {
              ...updatedBlock.properties,
              refPageId: newPageId,
            },
          };
          changed = true;
        }

        if (changed) {
          yblocks.delete(i, 1);
          yblocks.insert(i, [updatedBlock]);
        }
      }
    }, LOCAL_ORIGIN);

    if (initializedPages.has(oldPageId)) {
      initializedPages.delete(oldPageId);
      initializedPages.add(newPageId);
    }

    return newPageId;
  }, []);

  const moveBlock = useCallback(
    (draggedId: string, targetId: string | null, position?: 'before' | 'after') => {
      undoManager.stopCapturing();
      lastEditedBlockId = null;

      ydoc.transact(() => {
        const currentArray = yblocks.toArray();
        const fromIndex = currentArray.findIndex((b) => b?.id === draggedId);
        if (fromIndex === -1) return;

        if (targetId === null) {
          let lastPageIdx = -1;
          for (let i = currentArray.length - 1; i >= 0; i--) {
            const b = currentArray[i];
            if (b && (b.parentId || 'root-doc-node') === pageId) {
              lastPageIdx = i;
              break;
            }
          }
          if (lastPageIdx === -1 || fromIndex === lastPageIdx) return;

          const block = yblocks.get(fromIndex);
          yblocks.delete(fromIndex, 1);
          const insertIdx = fromIndex < lastPageIdx ? lastPageIdx : lastPageIdx + 1;
          yblocks.insert(Math.max(0, Math.min(insertIdx, yblocks.length)), [block]);
          return;
        }

        const toIndex = currentArray.findIndex((b) => b?.id === targetId);
        if (toIndex === -1 || fromIndex === toIndex) return;

        const block = yblocks.get(fromIndex);
        yblocks.delete(fromIndex, 1);

        const adjToIndex = fromIndex < toIndex ? toIndex - 1 : toIndex;
        let insertIndex: number;
        if (position === 'before') {
          insertIndex = adjToIndex;
        } else if (position === 'after') {
          insertIndex = adjToIndex + 1;
        } else {
          // Default behavior: moving down places after target, moving up places before target
          insertIndex = fromIndex < toIndex ? adjToIndex + 1 : adjToIndex;
        }

        if (insertIndex < 0) insertIndex = 0;
        if (insertIndex > yblocks.length) insertIndex = yblocks.length;

        yblocks.insert(insertIndex, [block]);
      }, LOCAL_ORIGIN);
    },
    [pageId]
  );

  const deletePage = useCallback((id: string) => {
    if (id === 'root-doc-node') return;
    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      const page = ypages.get(id);
      if (page) {
        ypages.set(id, {
          ...page,
          isDeleted: true,
          isFavorite: false,
          updatedAt: Date.now(),
        });
      }
    }, LOCAL_ORIGIN);
  }, []);

  const restorePage = useCallback((id: string) => {
    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      const page = ypages.get(id);
      if (page) {
        ypages.set(id, {
          ...page,
          isDeleted: false,
          updatedAt: Date.now(),
        });
      }
    }, LOCAL_ORIGIN);
  }, []);

  const permanentlyDeletePage = useCallback((id: string) => {
    if (id === 'root-doc-node') return;
    undoManager.stopCapturing();
    lastEditedBlockId = null;

    ydoc.transact(() => {
      ypages.delete(id);
      const arr = yblocks.toArray();
      for (let i = arr.length - 1; i >= 0; i--) {
        if (arr[i]?.parentId === id) {
          yblocks.delete(i, 1);
        }
      }
    }, LOCAL_ORIGIN);
    initializedPages.delete(id);
  }, []);

  const undo = useCallback(() => {
    lastEditedBlockId = null;
    if (undoManager.canUndo()) {
      undoManager.undo();
    }
  }, []);

  const redo = useCallback(() => {
    lastEditedBlockId = null;
    if (undoManager.canRedo()) {
      undoManager.redo();
    }
  }, []);

  return {
    blocks,
    allBlocks,
    pages,
    deletedPages,
    pageMeta,
    addBlock,
    updateBlockContent,
    updateBlockType,
    updateBlockProperties,
    splitBlock,
    mergeWithPreviousBlock,
    duplicateBlock,
    deleteBlock,
    updatePageMeta,
    createPage,
    createJournalPage,
    renamePage,
    deletePage,
    restorePage,
    permanentlyDeletePage,
    moveBlock,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}

export const createJournalPage = (dateStr: string, templateId: string = 'empty') => {
  const pageId = `journal-${dateStr}`;
  const formattedDate = formatJournalDateUTC(dateStr);

  const existing = ypages.get(pageId);
  if (existing) {
    if (existing.isDeleted) {
      undoManager.stopCapturing();
      ydoc.transact(() => {
        ypages.set(pageId, {
          ...existing,
          isDeleted: false,
          updatedAt: Date.now(),
        });
        const hasBlocks = yblocks.toArray().some((b) => b?.parentId === pageId);
        if (!hasBlocks) {
          yblocks.insert(yblocks.length, buildJournalBlocks(pageId, formattedDate, templateId));
        }
      }, LOCAL_ORIGIN);
    }
    return pageId;
  }

  undoManager.stopCapturing();
  ydoc.transact(() => {
    ypages.set(pageId, {
      id: pageId,
      title: formattedDate,
      icon: '📅',
      fontStyle: 'sans',
      fullWidth: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      journalDate: dateStr,
      isDeleted: false,
    });

    yblocks.insert(yblocks.length, buildJournalBlocks(pageId, formattedDate, templateId));
  }, LOCAL_ORIGIN);

  initializedPages.add(pageId);
  return pageId;
};
