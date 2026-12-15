import { BlockNode, GraphNode, GraphEdge, PageMeta } from '@catnoted/shared';

const lucideToEmoji: Record<string, string> = {
  Sparkles: '✨',
  Heart: '❤️',
  Star: '⭐',
  Settings: '⚙️',
  FileText: '📄',
  Trash2: '🗑️',
  RefreshCw: '🔄',
  Image: '🖼️',
  Smile: '😊',
  Plus: '➕',
  Search: '🔍',
  Info: 'ℹ️',
  Download: '📥',
  Filter: '🔍',
  Check: '✔️',
};

function getDisplayIcon(iconStr: string | undefined): string {
  if (!iconStr) return '📄';
  if (iconStr.startsWith('lucide:')) {
    const name = iconStr.slice(7);
    return lucideToEmoji[name] || '✨';
  }
  return iconStr;
}

export function normalizeTitleKey(name: string): string {
  return name.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function normalizePageName(name: string): string {
  const cleaned = name.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned === cleaned.toLowerCase()) {
    return cleaned
      .split(' ')
      .filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return cleaned;
}

function stripNonTagRegions(content: string): string {
  return content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\b(?:https?|ftp):\/\/[^\s)\]>]+|\bmailto:[^\s)\]>]+/gi, ' ');
}

function isIgnoredTagToken(tag: string): boolean {
  if (/^\d+$/.test(tag)) return true;
  if (/^(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(tag)) return true;
  if (/^[0-9a-fA-F]{4}$/.test(tag) && /\d/.test(tag)) return true;
  return false;
}

export function parseDocumentGraph(
  blocks: BlockNode[],
  pages?: PageMeta[],
  deletedPageIds?: Set<string>
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodesMap = new Map<string, Omit<GraphNode, 'label'> & { _rawName: string; count: number }>();
  const edges: GraphEdge[] = [];
  const edgesSet = new Set<string>();

  const rootId = 'root-doc-node';

  // Build a set of deleted page IDs from the pages metadata if any have isDeleted === true,
  // or merge with the provided deletedPageIds Set.
  const resolvedDeletedPageIds = new Set<string>(deletedPageIds);
  if (pages) {
    pages.forEach(p => {
      if (p.isDeleted) {
        resolvedDeletedPageIds.add(p.id);
      }
    });
  }

  // Determine root document title
  const rootPageMeta = pages?.find(p => p.id === rootId);
  let rootTitle = rootPageMeta?.title;
  if (!rootTitle) {
    const rootHeadingBlock = blocks.find(
      b => b.type === 'heading' && b.properties?.level === 1 && (!b.parentId || b.parentId === rootId)
    );
    rootTitle = rootHeadingBlock?.content || 'Untitled Note';
  }

  // Title/ID resolution maps so [[Page Title]] connects to random-ID pages cleanly
  const activeTitleToPageId = new Map<string, string>();
  const deletedTitleToPageId = new Map<string, string>();
  const activePageIds = new Set<string>();

  // Make sure we have a node for the root note
  if (!resolvedDeletedPageIds.has(rootId)) {
    nodesMap.set(rootId, {
      id: rootId,
      type: 'page',
      val: 20,
      _rawName: rootTitle,
      count: 0
    });
    activePageIds.add(rootId);
    if (rootPageMeta?.title) {
      const rootKey = normalizeTitleKey(rootPageMeta.title);
      if (rootKey) activeTitleToPageId.set(rootKey, rootId);
    } else if (rootTitle && rootTitle !== 'Untitled Note') {
      const rootKey = normalizeTitleKey(rootTitle);
      if (rootKey) activeTitleToPageId.set(rootKey, rootId);
    }
  }

  // Register all non-deleted pages from the pages metadata list to avoid overfiltering empty or unlinked pages.
  if (pages) {
    pages.forEach(p => {
      const titleKey = p.title ? normalizeTitleKey(p.title) : '';
      if (resolvedDeletedPageIds.has(p.id)) {
        if (titleKey && !deletedTitleToPageId.has(titleKey)) {
          deletedTitleToPageId.set(titleKey, p.id);
        }
        return;
      }

      activePageIds.add(p.id);
      if (titleKey && !activeTitleToPageId.has(titleKey)) {
        activeTitleToPageId.set(titleKey, p.id);
      }

      if (!nodesMap.has(p.id)) {
        nodesMap.set(p.id, {
          id: p.id,
          type: 'page',
          val: p.id === rootId ? 20 : 15,
          _rawName: p.title || p.id,
          count: 0
        });
      }
    });
  }

  // Match [[target]] or [[target|alias]] without spanning newlines or nested [[...]] blocks
  const linkRegex = /\[\[((?:[^[\]\r\n]|\[[^[\]\r\n]*\])+)\]\]/g;
  const tagRegex = /(?:^|[\s(])#([a-zA-Z0-9_-]+)/g;

  // First pass: register all pages that have blocks
  blocks.forEach(block => {
    const sourceId = block.parentId || rootId;
    if (resolvedDeletedPageIds.has(sourceId)) return; // Skip deleted page as source
    activePageIds.add(sourceId);
    if (!nodesMap.has(sourceId)) {
      const pageName = sourceId.replace(/^page-/, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      nodesMap.set(sourceId, {
        id: sourceId,
        type: 'page',
        val: 15,
        _rawName: pageName,
        count: 0
      });
    }
  });

  // Second pass: extract links and tags
  blocks.forEach(block => {
    const sourceId = block.parentId || rootId;
    if (resolvedDeletedPageIds.has(sourceId)) return; // Skip deleted page as source
    if (block.type === 'code') return; // Ignore wiki-links and #tags inside code blocks

    const rawContent = block.content || '';
    if (!rawContent) return;

    let linkMatch;
    linkRegex.lastIndex = 0;
    const seenLinksInBlock = new Set<string>();

    while ((linkMatch = linkRegex.exec(rawContent)) !== null) {
      const rawInner = linkMatch[1];
      const pipeIndex = rawInner.indexOf('|');
      const targetPart = pipeIndex !== -1 ? rawInner.slice(0, pipeIndex) : rawInner;
      // Remove any internal brackets which shouldn't be part of page name
      const cleanedTarget = targetPart.replace(/[[\]]/g, '').trim();
      if (!cleanedTarget) continue;

      const normalizedKey = normalizeTitleKey(cleanedTarget);
      if (!normalizedKey) continue;

      const slugId = `page-${normalizedKey.replace(/\s+/g, '-')}`;
      let nodeId: string;

      if (activeTitleToPageId.has(normalizedKey)) {
        nodeId = activeTitleToPageId.get(normalizedKey)!;
      } else if (activePageIds.has(slugId)) {
        nodeId = slugId;
      } else if (activePageIds.has(cleanedTarget)) {
        nodeId = cleanedTarget;
      } else if (deletedTitleToPageId.has(normalizedKey) || resolvedDeletedPageIds.has(slugId)) {
        continue; // Skip deleted page as link target
      } else {
        nodeId = slugId;
      }

      if (resolvedDeletedPageIds.has(nodeId)) continue;
      if (nodeId === sourceId) continue; // Avoid self-loop edges
      if (seenLinksInBlock.has(nodeId)) continue; // Avoid duplicate edges/counts per block
      seenLinksInBlock.add(nodeId);

      const existing = nodesMap.get(nodeId);
      if (existing) {
        existing.count++;
      } else {
        const displayName = normalizePageName(cleanedTarget) || cleanedTarget;
        nodesMap.set(nodeId, {
          id: nodeId,
          type: 'page',
          val: 12,
          _rawName: displayName,
          count: 1
        });
      }

      const edgeId = `edge-${sourceId}-${nodeId}`;
      if (!edgesSet.has(edgeId)) {
        edgesSet.add(edgeId);
        edges.push({
          id: edgeId,
          source: sourceId,
          target: nodeId,
          type: 'link'
        });
      }
    }

    const tagContent = stripNonTagRegions(rawContent);
    let tagMatch;
    tagRegex.lastIndex = 0;
    const seenTagsInBlock = new Set<string>();

    while ((tagMatch = tagRegex.exec(tagContent)) !== null) {
      const tagName = tagMatch[1].trim();
      if (!tagName || isIgnoredTagToken(tagName)) continue;

      const nodeId = `tag-${tagName.toLowerCase()}`;
      if (seenTagsInBlock.has(nodeId)) continue;
      seenTagsInBlock.add(nodeId);

      const existing = nodesMap.get(nodeId);
      if (existing) {
        existing.count++;
      } else {
        nodesMap.set(nodeId, {
          id: nodeId,
          type: 'tag',
          val: 10,
          _rawName: tagName,
          count: 1
        });
      }

      const edgeId = `edge-${sourceId}-${nodeId}`;
      if (!edgesSet.has(edgeId)) {
        edgesSet.add(edgeId);
        edges.push({
          id: edgeId,
          source: sourceId,
          target: nodeId,
          type: 'tag'
        });
      }
    }
  });

  // ⚡ Bolt Optimization: Precompute Map of pages to avoid O(N) lookup repeatedly inside `.map()` array scan loop
  // Expected Impact: Eliminates O(N*M) time complexity bottleneck resulting in significantly faster graph compilation.
  const pagesMap = new Map(pages?.map(p => [p.id, p] as const) || []);

  const finalNodes: GraphNode[] = Array.from(nodesMap.values()).map(n => {
    if (n.id === rootId) {
      const rootPage = pagesMap.get(rootId);
      const rootIcon = getDisplayIcon(rootPage?.icon || '📁');
      return {
        id: n.id,
        label: `${rootIcon} ${n._rawName}`,
        type: n.type,
        val: n.val,
        rawName: n._rawName,
        icon: rootPage?.icon || '📁'
      };
    }
    const pageMeta = pagesMap.get(n.id);
    const rawTitle = pageMeta?.title || n._rawName;
    const pageIcon = pageMeta?.icon || '📄';
    const displayIcon = getDisplayIcon(pageIcon);
    const prefix = n.type === 'page' ? `${displayIcon} ` : '# ';
    // Backlink count included in label
    const label = `${prefix}${rawTitle} (${n.count})`;
    return {
      id: n.id,
      label,
      type: n.type,
      val: n.val,
      rawName: rawTitle,
      icon: pageIcon
    };
  });

  return {
    nodes: finalNodes,
    edges
  };
}
