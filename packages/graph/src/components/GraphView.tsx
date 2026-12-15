import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDocumentStore, ydoc } from '@catnoted/editor';
import { BlockNode, GraphNode } from '@catnoted/shared';
import { parseDocumentGraph } from '../utils/parser.js';
import { ForceGraph, ForceGraphRef } from './ForceGraph.js';
import { Network, Info, Download, Filter, CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface GraphViewProps {
  onNavigateToNode: (nodeId: string) => void;
  activePageId?: string;
  onTagSelect?: (tag: string) => void;
}

type FilterType = 'all' | 'page' | 'tag';

interface ExportFeedback {
  format: 'PNG' | 'SVG';
  status: 'success' | 'error';
  message: string;
}

const FILTER_STORAGE_KEY = 'catnoted:graph-filter';

function readStoredFilter(): FilterType {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(FILTER_STORAGE_KEY);
      if (saved === 'all' || saved === 'page' || saved === 'tag') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return 'all';
}

export const GraphView: React.FC<GraphViewProps> = ({
  onNavigateToNode,
  activePageId,
  onTagSelect
}) => {
  const { blocks: rootBlocks, pages, deletedPages } = useDocumentStore('root-doc-node');
  const graphRef = useRef<ForceGraphRef>(null);
  const [filterType, setFilterType] = useState<FilterType>(readStoredFilter);
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<ExportFeedback | null>(null);
  const exportTimerRef = useRef<number | null>(null);

  const [yjsBlocks, setYjsBlocks] = useState<BlockNode[] | null>(() => {
    if (ydoc && typeof ydoc.getArray === 'function') {
      return ydoc.getArray<BlockNode>('blocks').toArray();
    }
    return null;
  });

  useEffect(() => {
    if (!ydoc || typeof ydoc.getArray !== 'function') return;
    const yblocks = ydoc.getArray<BlockNode>('blocks');

    const syncBlocks = () => {
      const raw = yblocks.toArray();
      const seen = new Set<string>();
      const deduped: BlockNode[] = [];
      for (let i = 0; i < raw.length; i++) {
        const block = raw[i];
        if (block && block.id && !seen.has(block.id)) {
          seen.add(block.id);
          deduped.push(block);
        }
      }
      setYjsBlocks(deduped);
    };

    syncBlocks();
    yblocks.observe(syncBlocks);
    return () => {
      yblocks.unobserve(syncBlocks);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
    };
  }, []);

  const workspaceBlocks = useMemo(() => {
    if (yjsBlocks !== null) {
      if (yjsBlocks.length > 0) return yjsBlocks;
      if (rootBlocks.length > 0) return rootBlocks;
      return yjsBlocks;
    }
    return rootBlocks;
  }, [yjsBlocks, rootBlocks]);

  const handleFilterChange = (nextFilter: FilterType) => {
    setFilterType(nextFilter);
    setSelectedTagId(null);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(FILTER_STORAGE_KEY, nextFilter);
      }
    } catch {
      // Ignore storage write errors (private browsing / quota exceeded)
    }
  };

  const { nodes, edges } = useMemo(() => {
    const deletedSet = new Set((deletedPages || []).map(p => p.id));
    const allPagesMeta = [...(pages || []), ...(deletedPages || [])];
    const parsed = parseDocumentGraph(workspaceBlocks, allPagesMeta, deletedSet);

    if (selectedTagId) {
      const tagExists = parsed.nodes.some(n => n.id === selectedTagId && n.type === 'tag');
      if (tagExists) {
        const matchingEdges = parsed.edges.filter(e => {
          const srcId = typeof e.source === 'object' ? (e.source as any).id : e.source;
          const tgtId = typeof e.target === 'object' ? (e.target as any).id : e.target;
          return srcId === selectedTagId || tgtId === selectedTagId;
        });
        const connectedIds = new Set<string>([selectedTagId]);
        matchingEdges.forEach(e => {
          const srcId = typeof e.source === 'object' ? (e.source as any).id : e.source;
          const tgtId = typeof e.target === 'object' ? (e.target as any).id : e.target;
          connectedIds.add(srcId);
          connectedIds.add(tgtId);
        });
        return {
          nodes: parsed.nodes.filter(n => connectedIds.has(n.id)),
          edges: matchingEdges
        };
      }
    }

    if (filterType === 'all') {
      return parsed;
    }

    if (filterType === 'page') {
      const filteredNodes = parsed.nodes.filter(n => n.id === 'root-doc-node' || n.type === 'page');
      const validNodeIds = new Set(filteredNodes.map(n => n.id));
      const filteredEdges = parsed.edges.filter(e => {
        const srcId = typeof e.source === 'object' ? (e.source as any).id : e.source;
        const tgtId = typeof e.target === 'object' ? (e.target as any).id : e.target;
        return validNodeIds.has(srcId) && validNodeIds.has(tgtId);
      });
      return { nodes: filteredNodes, edges: filteredEdges };
    }

    // filterType === 'tag': preserve connected page context and edges for every tag node
    const tagNodeIds = new Set(parsed.nodes.filter(n => n.type === 'tag').map(n => n.id));
    if (tagNodeIds.size === 0) {
      return { nodes: [], edges: [] };
    }
    const tagEdges = parsed.edges.filter(e => {
      const srcId = typeof e.source === 'object' ? (e.source as any).id : e.source;
      const tgtId = typeof e.target === 'object' ? (e.target as any).id : e.target;
      return tagNodeIds.has(srcId) || tagNodeIds.has(tgtId);
    });
    const contextIds = new Set<string>(tagNodeIds);
    tagEdges.forEach(e => {
      const srcId = typeof e.source === 'object' ? (e.source as any).id : e.source;
      const tgtId = typeof e.target === 'object' ? (e.target as any).id : e.target;
      contextIds.add(srcId);
      contextIds.add(tgtId);
    });
    return {
      nodes: parsed.nodes.filter(n => contextIds.has(n.id)),
      edges: tagEdges
    };
  }, [workspaceBlocks, pages, deletedPages, filterType, selectedTagId]);

  const handleNodeClick = (node: GraphNode) => {
    if (node.type === 'tag') {
      const tagName = node.rawName || node.id.replace(/^tag-/, '');
      setSelectedTagId(prev => (prev === node.id ? null : node.id));
      onTagSelect?.(tagName);
      return;
    }
    onNavigateToNode(node.id);
  };

  const triggerExport = (format: 'PNG' | 'SVG') => {
    const ok = format === 'PNG'
      ? Boolean(graphRef.current?.exportPNG())
      : Boolean(graphRef.current?.exportSVG());

    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
    }

    setExportFeedback(
      ok
        ? { format, status: 'success', message: `Exported ${format} successfully` }
        : { format, status: 'error', message: `Failed to export ${format}` }
    );

    exportTimerRef.current = window.setTimeout(() => {
      setExportFeedback(null);
      exportTimerRef.current = null;
    }, 3000);
  };

  const handleExportPNG = () => {
    triggerExport('PNG');
  };

  const handleExportSVG = () => {
    triggerExport('SVG');
  };

  const selectedTagNode = selectedTagId ? nodes.find(n => n.id === selectedTagId) : null;
  const isEmpty = nodes.length === 0;

  return (
    <div className="flex flex-col gap-4 h-full p-4">
      {/* Header bar and stats */}
      <div className="flex items-center justify-between px-2 flex-wrap gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
            <Network className="w-5 h-5 text-primary" />
            Knowledge Graph Visualizer
          </h1>
          <p className="text-xs text-muted-foreground">
            Bidirectional page link connections extracted dynamically from document blocks.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {selectedTagNode && (
            <button
              type="button"
              onClick={() => setSelectedTagId(null)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-border bg-card text-xs font-medium text-foreground hover:bg-muted transition-colors"
              aria-label="Clear tag filter"
            >
              <span>#{selectedTagNode.rawName || selectedTagNode.id.replace(/^tag-/, '')}</span>
              <X className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          )}

          {/* Filters */}
          <div className="flex items-center bg-card rounded-xl border border-border p-1 text-xs">
            <Filter className="w-3.5 h-3.5 mx-2 text-muted-foreground" />
            <button
              type="button"
              onClick={() => handleFilterChange('all')}
              className={`px-2 py-1 rounded-lg transition-colors ${filterType === 'all' ? 'bg-muted font-medium text-foreground' : 'hover:bg-muted/50 text-muted-foreground'}`}
              aria-label="Filter all nodes"
              aria-pressed={filterType === 'all'}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange('page')}
              className={`px-2 py-1 rounded-lg transition-colors ${filterType === 'page' ? 'bg-muted font-medium text-foreground' : 'hover:bg-muted/50 text-muted-foreground'}`}
              aria-label="Filter page nodes"
              aria-pressed={filterType === 'page'}
            >
              Pages
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange('tag')}
              className={`px-2 py-1 rounded-lg transition-colors ${filterType === 'tag' ? 'bg-muted font-medium text-foreground' : 'hover:bg-muted/50 text-muted-foreground'}`}
              aria-label="Filter tag nodes"
              aria-pressed={filterType === 'tag'}
            >
              Tags
            </button>
          </div>

          {/* Stats */}
          <div className="flex items-center gap-4 bg-card px-4 py-2 rounded-xl border border-border text-xs">
            <div>
              <span className="text-muted-foreground">Nodes: </span>
              <span className="font-semibold">{nodes.length}</span>
            </div>
            <div className="h-4 w-px bg-border"></div>
            <div>
              <span className="text-muted-foreground">Edges: </span>
              <span className="font-semibold">{edges.length}</span>
            </div>
          </div>

          {/* Export Buttons */}
          <div className="flex items-center gap-1 bg-card p-1 rounded-xl border border-border text-xs">
            <button
              type="button"
              onClick={handleExportPNG}
              className="flex items-center gap-1 px-2 py-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition-colors"
              title="Export as PNG"
              aria-label="Export graph as PNG"
            >
              <Download className="w-3.5 h-3.5" />
              PNG
            </button>
            <div className="h-4 w-px bg-border"></div>
            <button
              type="button"
              onClick={handleExportSVG}
              className="flex items-center gap-1 px-2 py-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition-colors"
              title="Export as SVG"
              aria-label="Export graph as SVG"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
          </div>

          {exportFeedback && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium ${
                exportFeedback.status === 'success'
                  ? 'bg-muted border-success/40 text-success'
                  : 'bg-destructive border-destructive-border text-destructive-foreground'
              }`}
            >
              {exportFeedback.status === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{exportFeedback.message}</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Canvas Force Graph */}
      <div className="flex-1 relative min-h-[400px]">
        <ForceGraph
          ref={graphRef}
          nodes={nodes}
          edges={edges}
          onNodeClick={handleNodeClick}
          activeNodeId={selectedTagId || activePageId}
        />

        {/* Info Overlay */}
        {!isEmpty && (
          <div className="absolute bottom-4 left-4 p-3 bg-card/95 border border-border rounded-xl shadow-sm max-w-xs text-[10px] text-muted-foreground pointer-events-none flex gap-2">
            <Info className="w-4 h-4 shrink-0 text-primary" />
            <p>
              Drag nodes to change structure. Use scroll to zoom. Click a page node to open it, or click a tag node to focus its connected pages.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
