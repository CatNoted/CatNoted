import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useDocumentStore, ydoc, yblocks } from '@catnoted/editor';
import { BlockNode, CanvasElement } from '@catnoted/shared';
import { useCanvasViewport } from '../hooks/useCanvasViewport.js';
import { CanvasCard } from './CanvasCard.js';
import { ConnectorLine } from './ConnectorLine.js';
import { Minimap } from './Minimap.js';
import { Trash2 } from 'lucide-react';
import { GenericShape } from './GenericShape.js';
import { CanvasToolbar } from './CanvasToolbar.js';
import { CanvasProperties } from './CanvasProperties.js';

export const ycanvas = ydoc.getMap<CanvasElement>('canvas');

export interface InfiniteCanvasProps {
  activePage?: string;
}

type PtrEvt = React.MouseEvent | React.PointerEvent;

let uniqueIdCounter = 0;
function createUniqueCanvasId(prefix: string): string {
  uniqueIdCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${uniqueIdCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

function getElementSize(elem: CanvasElement): { width: number; height: number } {
  if (elem.type === 'card') {
    return { width: elem.width || 240, height: elem.height || 120 };
  }
  if (elem.type === 'frame') {
    return { width: elem.width || 480, height: elem.height || 360 };
  }
  if (elem.type === 'note') {
    return { width: elem.width || 180, height: elem.height || 180 };
  }
  return { width: elem.width || 200, height: elem.height || 100 };
}

function getIntersectionPoint(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  rectX: number,
  rectY: number,
  rectW: number,
  rectH: number
): { x: number; y: number } {
  const cx = rectX + rectW / 2;
  const cy = rectY + rectH / 2;
  const dx = toX - fromX;
  const dy = toY - fromY;

  if (dx === 0 && dy === 0) return { x: fromX, y: fromY };

  const hW = rectW / 2;
  const hH = rectH / 2;

  const rectRatio = hH / hW;
  const lineRatio = Math.abs(dy / dx);

  if (lineRatio <= rectRatio) {
    const signX = dx > 0 ? 1 : -1;
    const x = cx + signX * hW;
    const y = cy + (signX * hW * dy) / dx;
    return { x, y };
  } else {
    const signY = dy > 0 ? 1 : -1;
    const y = cy + signY * hH;
    const x = cx + (signY * hH * dx) / dy;
    return { x, y };
  }
}

export const InfiniteCanvas: React.FC<InfiniteCanvasProps> = ({
  activePage = 'root-doc-node',
}) => {
  const effectivePageId = activePage || 'root-doc-node';
  const { blocks, addBlock, deleteBlock } = useDocumentStore(effectivePageId);
  const [elements, setElements] = useState<Record<string, CanvasElement>>({});

  // Measured container viewport size for Minimap
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 500 });

  // Selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Custom connector drawing states
  const [activeConnectorStart, setActiveConnectorStart] = useState<string | null>(null);
  const [connectorMousePos, setConnectorMousePos] = useState<{ x: number; y: number } | null>(null);

  // Help overlay state
  const [isHelpActive, setIsHelpActive] = useState(false);

  // Undo / Restore states for deleted elements and blocks
  const [undoToast, setUndoToast] = useState<{
    elements: CanvasElement[];
    blocks: BlockNode[];
  } | null>(null);

  // Marquee selection states
  const [marqueeStart, setMarqueeStart] = useState<{ x: number; y: number } | null>(null);
  const [marqueeEnd, setMarqueeEnd] = useState<{ x: number; y: number } | null>(null);
  const [snapToGrid, setSnapToGrid] = useState(false);

  // Drag states
  const activeDragId = useRef<string | null>(null);
  const dragStartCoords = useRef<Record<string, { x: number; y: number }>>({});
  const dragStartMouse = useRef({ x: 0, y: 0 });

  // Resize states
  const activeResizeHandle = useRef<{ handle: string; id: string } | null>(null);
  const resizeStartRect = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  // Pointer vs mouse deduplication guards on root canvas container
  const downPointerHandledRef = useRef(false);
  const movePointerHandledRef = useRef(false);
  const upPointerHandledRef = useRef(false);

  const {
    pan,
    scale,
    panRef,
    scaleRef,
    setPan,
    zoomToCenter,
    resetViewport,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleWheel,
    transformStyle,
    containerRef,
    isSpacePan,
  } = useCanvasViewport();

  const clientToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      const offsetX = rect ? rect.left : 0;
      const offsetY = rect ? rect.top : 0;
      return {
        x: (clientX - offsetX - panRef.current.x) / scaleRef.current,
        y: (clientY - offsetY - panRef.current.y) / scaleRef.current,
      };
    },
    [containerRef, panRef, scaleRef]
  );

  // Measure canvas container dimensions for Minimap via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const width = el.clientWidth || Math.round(rect.width);
      const height = el.clientHeight || Math.round(rect.height);
      if (width > 0 && height > 0) {
        setViewportSize((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height }
        );
      }
    };

    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        updateSize();
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [containerRef]);

  // Attach native wheel event for zooming/panning
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [containerRef, handleWheel]);

  // Sync elements map from Yjs
  useEffect(() => {
    const updateElements = () => {
      const currentMap: Record<string, CanvasElement> = {};
      Array.from(ycanvas.keys()).forEach((key) => {
        const val = ycanvas.get(key);
        if (val) currentMap[key] = val;
      });
      setElements(currentMap);
    };

    updateElements();
    ycanvas.observe(updateElements);
    return () => {
      ycanvas.unobserve(updateElements);
    };
  }, []);

  // Clean up stale ycanvas card entries whose backing blocks were deleted from yblocks
  const cleanupStaleCards = useCallback(() => {
    const existingBlockIds = new Set(
      yblocks
        .toArray()
        .map((b) => b?.id)
        .filter((id): id is string => Boolean(id))
    );

    const keysToDelete: string[] = [];
    for (const key of Array.from(ycanvas.keys())) {
      const elem = ycanvas.get(key);
      if (elem && elem.type === 'card') {
        const targetBlockId = elem.blockId || elem.id;
        if (!existingBlockIds.has(targetBlockId)) {
          keysToDelete.push(key);
        }
      }
    }

    if (keysToDelete.length > 0) {
      ydoc.transact(() => {
        keysToDelete.forEach((key) => ycanvas.delete(key));
      });
    }
  }, []);

  // Prepopulate coordinates for activePage blocks and remove stale card entries
  useEffect(() => {
    cleanupStaleCards();
    ydoc.transact(() => {
      blocks.forEach((block, index) => {
        if (!ycanvas.has(block.id)) {
          ycanvas.set(block.id, {
            id: block.id,
            type: 'card',
            x: 80 + index * 120,
            y: 80 + (index % 2) * 160,
            width: 240,
            height: 120,
            zIndex: 10,
            rotation: 0,
            blockId: block.id,
          });
        }
      });
    });
  }, [blocks, cleanupStaleCards]);

  useEffect(() => {
    yblocks.observe(cleanupStaleCards);
    return () => {
      yblocks.unobserve(cleanupStaleCards);
    };
  }, [cleanupStaleCards]);

  // Clear transient selection/interaction state when switching activePage
  useEffect(() => {
    setSelectedIds([]);
    setActiveConnectorStart(null);
    setConnectorMousePos(null);
    setMarqueeStart(null);
    setMarqueeEnd(null);
  }, [effectivePageId]);

  // Handle keyboard Delete / Backspace, Escape, Grid Snap, Lock, and Z-order
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      if (
        activeElement &&
        (activeElement.tagName === 'INPUT' ||
          activeElement.tagName === 'TEXTAREA' ||
          activeElement.getAttribute('contenteditable') === 'true')
      ) {
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          const deletableIds = selectedIds.filter((id) => {
            const elem = ycanvas.get(id);
            return elem && !elem.locked;
          });

          if (deletableIds.length === 0) {
            return;
          }

          const containsCard = deletableIds.some((id) => {
            const elem = ycanvas.get(id);
            return elem && elem.type === 'card';
          });

          if (containsCard) {
            const confirmDelete = window.confirm(
              'Are you sure you want to delete the selected card(s)? This will also remove their backing document blocks.'
            );
            if (!confirmDelete) return;
          }

          const elementsToSave: CanvasElement[] = [];
          const blocksToSave: BlockNode[] = [];
          const blocksMap = new Map(blocks.map((b) => [b.id, b]));

          ydoc.transact(() => {
            deletableIds.forEach((id) => {
              if (ycanvas.has(id)) {
                const elem = ycanvas.get(id);
                if (elem && !elem.locked) {
                  elementsToSave.push(elem);
                  if (elem.type === 'card' && elem.blockId) {
                    const blockData = blocksMap.get(elem.blockId);
                    if (blockData) {
                      blocksToSave.push(blockData);
                    }
                    deleteBlock(elem.blockId);
                  }
                  ycanvas.delete(id);
                }
              }
            });
          });

          if (elementsToSave.length > 0) {
            setUndoToast({
              elements: elementsToSave,
              blocks: blocksToSave,
            });
            setTimeout(() => {
              setUndoToast((prev) => {
                if (prev && prev.elements === elementsToSave) {
                  return null;
                }
                return prev;
              });
            }, 8000);
          }

          setSelectedIds((prev) => prev.filter((id) => !deletableIds.includes(id)));
        }
      } else if (e.key === 'Escape') {
        setSelectedIds([]);
        setActiveConnectorStart(null);
        setConnectorMousePos(null);
        setMarqueeStart(null);
        setMarqueeEnd(null);
      } else if (e.shiftKey && e.key.toLowerCase() === 'g') {
        setSnapToGrid((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (selectedIds.length > 0) {
          ydoc.transact(() => {
            selectedIds.forEach((id) => {
              const elem = ycanvas.get(id);
              if (elem) {
                ycanvas.set(id, { ...elem, locked: !elem.locked });
              }
            });
          });
        }
      } else if (e.key === '[' || e.key === ']') {
        if (selectedIds.length > 0) {
          ydoc.transact(() => {
            let minZ = Infinity;
            let maxZ = -Infinity;
            let hasElements = false;
            for (const el of ycanvas.values()) {
              hasElements = true;
              const z = el.zIndex || 0;
              if (z < minZ) minZ = z;
              if (z > maxZ) maxZ = z;
            }
            if (!hasElements) {
              minZ = 0;
              maxZ = 0;
            }

            selectedIds.forEach((id) => {
              const elem = ycanvas.get(id);
              if (elem && !elem.locked) {
                ycanvas.set(id, { ...elem, zIndex: e.key === '[' ? minZ - 1 : maxZ + 1 });
              }
            });
          });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIds, blocks, deleteBlock]);

  const bringToFront = useCallback((ids: string[]) => {
    ydoc.transact(() => {
      let maxZ = 10;
      for (const el of ycanvas.values()) {
        if (el.zIndex && el.zIndex > maxZ) {
          maxZ = el.zIndex;
        }
      }

      const nextZ = maxZ + 1;
      ids.forEach((id) => {
        const current = ycanvas.get(id);
        if (current) {
          ycanvas.set(id, { ...current, zIndex: nextZ });
        }
      });
    });
  }, []);

  // Current page block ID set and page-scoped visible elements
  const currentPageBlockIds = useMemo(() => new Set(blocks.map((b) => b.id)), [blocks]);

  const visibleElements = useMemo(() => {
    const map: Record<string, CanvasElement> = {};
    for (const [key, el] of Object.entries(elements)) {
      if (el.type === 'card') {
        const targetBlockId = el.blockId || el.id;
        if (currentPageBlockIds.has(targetBlockId)) {
          map[key] = el;
        }
      } else if (el.type === 'connector' && el.connector) {
        const fromEl = elements[el.connector.from];
        const toEl = elements[el.connector.to];
        const fromIsOtherPageCard =
          fromEl?.type === 'card' && !currentPageBlockIds.has(fromEl.blockId || fromEl.id);
        const toIsOtherPageCard =
          toEl?.type === 'card' && !currentPageBlockIds.has(toEl.blockId || toEl.id);
        if (!fromIsOtherPageCard && !toIsOtherPageCard) {
          map[key] = el;
        }
      } else {
        map[key] = el;
      }
    }
    return map;
  }, [elements, currentPageBlockIds]);

  const { customConnectors, nonBlockElements } = useMemo(() => {
    const connectors: CanvasElement[] = [];
    const nonBlocks: CanvasElement[] = [];
    for (const el of Object.values(visibleElements)) {
      if (el.type === 'connector' && el.connector) {
        connectors.push(el);
      } else if (el.type !== 'card' && el.type !== 'connector') {
        nonBlocks.push(el);
      }
    }
    return { customConnectors: connectors, nonBlockElements: nonBlocks };
  }, [visibleElements]);

  const selectedElements = useMemo(
    () => selectedIds.map((id) => visibleElements[id]).filter(Boolean),
    [selectedIds, visibleElements]
  );

  // Handle starting a connection drag
  const handleStartConnector = useCallback(
    (e: PtrEvt, fromId: string) => {
      e.stopPropagation();
      setActiveConnectorStart(fromId);
      setConnectorMousePos(clientToCanvas(e.clientX, e.clientY));
    },
    [clientToCanvas]
  );

  // Drag select toggle
  const handleSelectToggle = useCallback(
    (e: PtrEvt, id: string) => {
      e.stopPropagation();
      if (e.shiftKey) {
        setSelectedIds((prev) => {
          if (prev.includes(id)) {
            return prev.filter((item) => item !== id);
          } else {
            bringToFront([...prev, id]);
            return [...prev, id];
          }
        });
      } else {
        if (!selectedIds.includes(id)) {
          bringToFront([id]);
          setSelectedIds([id]);
        } else {
          bringToFront(selectedIds);
        }
      }
    },
    [selectedIds, bringToFront]
  );

  const handleCardDragStart = useCallback(
    (e: PtrEvt, id: string) => {
      e.stopPropagation();

      let targetDragIds = [...selectedIds];
      if (!targetDragIds.includes(id)) {
        if (e.shiftKey) {
          targetDragIds = [...targetDragIds, id];
          setSelectedIds(targetDragIds);
        } else {
          targetDragIds = [id];
          setSelectedIds(targetDragIds);
        }
      }

      bringToFront(targetDragIds);

      const coords: Record<string, { x: number; y: number }> = {};
      targetDragIds.forEach((dragId) => {
        const elem = ycanvas.get(dragId) || elements[dragId];
        if (elem && !elem.locked) {
          coords[dragId] = { x: elem.x, y: elem.y };
        }
      });

      if (Object.keys(coords).length === 0) {
        activeDragId.current = null;
        dragStartCoords.current = {};
        return;
      }

      activeDragId.current = id;
      dragStartMouse.current = { x: e.clientX, y: e.clientY };
      dragStartCoords.current = coords;
    },
    [selectedIds, elements, bringToFront]
  );

  const handleResizeStart = useCallback(
    (e: PtrEvt, handle: string, id: string) => {
      e.stopPropagation();
      const elem = ycanvas.get(id) || elements[id];
      if (!elem || elem.locked) return;

      const dims = getElementSize(elem);
      activeResizeHandle.current = { handle, id };
      resizeStartRect.current = { x: elem.x, y: elem.y, w: dims.width, h: dims.height };
      dragStartMouse.current = { x: e.clientX, y: e.clientY };
      if (!selectedIds.includes(id)) {
        setSelectedIds([id]);
        bringToFront([id]);
      }
    },
    [elements, selectedIds, bringToFront]
  );

  const handleGlobalMove = useCallback(
    (e: PtrEvt) => {
      // If drawing custom connector
      if (activeConnectorStart) {
        setConnectorMousePos(clientToCanvas(e.clientX, e.clientY));
        return;
      }

      // Resize element
      if (activeResizeHandle.current && resizeStartRect.current) {
        const { handle, id } = activeResizeHandle.current;
        const start = resizeStartRect.current;
        const currentScale = scaleRef.current || 1;
        const deltaX = (e.clientX - dragStartMouse.current.x) / currentScale;
        const deltaY = (e.clientY - dragStartMouse.current.y) / currentScale;

        let newX = start.x;
        let newY = start.y;
        let newW = start.w;
        let newH = start.h;

        if (handle.includes('e')) newW = Math.max(20, start.w + deltaX);
        if (handle.includes('s')) newH = Math.max(20, start.h + deltaY);
        if (handle.includes('w')) {
          const mw = Math.max(20, start.w - deltaX);
          newX = start.x + (start.w - mw);
          newW = mw;
        }
        if (handle.includes('n')) {
          const mh = Math.max(20, start.h - deltaY);
          newY = start.y + (start.h - mh);
          newH = mh;
        }

        ydoc.transact(() => {
          const current = ycanvas.get(id);
          if (current && !current.locked) {
            ycanvas.set(id, {
              ...current,
              x: Math.round(newX),
              y: Math.round(newY),
              width: Math.round(newW),
              height: Math.round(newH),
            });
          }
        });
        return;
      }

      // If drawing marquee selection
      if (marqueeStart) {
        setMarqueeEnd(clientToCanvas(e.clientX, e.clientY));
        return;
      }

      // If dragging element(s)
      if (activeDragId.current) {
        const currentScale = scaleRef.current || 1;
        const deltaX = (e.clientX - dragStartMouse.current.x) / currentScale;
        const deltaY = (e.clientY - dragStartMouse.current.y) / currentScale;

        ydoc.transact(() => {
          Object.keys(dragStartCoords.current).forEach((id) => {
            const start = dragStartCoords.current[id];
            const current = ycanvas.get(id);
            if (current && start && !current.locked) {
              let targetX = start.x + deltaX;
              let targetY = start.y + deltaY;
              if (snapToGrid) {
                targetX = Math.round(targetX / 24) * 24;
                targetY = Math.round(targetY / 24) * 24;
              }
              ycanvas.set(id, {
                ...current,
                x: Math.round(targetX),
                y: Math.round(targetY),
              });
            }
          });
        });
        return;
      }

      // Otherwise, pan canvas
      handleMouseMove(e);
    },
    [activeConnectorStart, marqueeStart, snapToGrid, clientToCanvas, scaleRef, handleMouseMove]
  );

  const handleGlobalUp = useCallback(
    (e: PtrEvt) => {
      activeResizeHandle.current = null;
      resizeStartRect.current = null;

      // 1. If drawing custom connector
      if (activeConnectorStart) {
        const { x: canvasX, y: canvasY } = clientToCanvas(e.clientX, e.clientY);

        let targetId: string | null = null;
        let bestZ = -Infinity;

        blocks.forEach((block) => {
          const elem = visibleElements[block.id];
          if (elem && block.id !== activeConnectorStart) {
            const dims = getElementSize(elem);
            if (
              canvasX >= elem.x &&
              canvasX <= elem.x + dims.width &&
              canvasY >= elem.y &&
              canvasY <= elem.y + dims.height &&
              (elem.zIndex || 0) >= bestZ
            ) {
              targetId = block.id;
              bestZ = elem.zIndex || 0;
            }
          }
        });

        nonBlockElements.forEach((elem) => {
          if (
            elem &&
            elem.id !== activeConnectorStart &&
            elem.type !== 'connector' &&
            elem.type !== 'frame'
          ) {
            const dims = getElementSize(elem);
            if (
              canvasX >= elem.x &&
              canvasX <= elem.x + dims.width &&
              canvasY >= elem.y &&
              canvasY <= elem.y + dims.height &&
              (elem.zIndex || 0) >= bestZ
            ) {
              targetId = elem.id;
              bestZ = elem.zIndex || 0;
            }
          }
        });

        if (targetId) {
          const connId = createUniqueCanvasId(`connector-${activeConnectorStart}-${targetId}`);
          ydoc.transact(() => {
            ycanvas.set(connId, {
              id: connId,
              type: 'connector',
              x: 0,
              y: 0,
              width: 0,
              height: 0,
              zIndex: 1,
              rotation: 0,
              connector: {
                id: connId,
                from: activeConnectorStart,
                to: targetId as string,
                type: 'bezier',
              },
            });
          });
        }

        setActiveConnectorStart(null);
        setConnectorMousePos(null);
        return;
      }

      // 2. If marquee selection
      if (marqueeStart && marqueeEnd) {
        const left = Math.min(marqueeStart.x, marqueeEnd.x);
        const right = Math.max(marqueeStart.x, marqueeEnd.x);
        const top = Math.min(marqueeStart.y, marqueeEnd.y);
        const bottom = Math.max(marqueeStart.y, marqueeEnd.y);

        const newlySelected: string[] = [];

        blocks.forEach((block) => {
          const elem = visibleElements[block.id];
          if (elem) {
            const dims = getElementSize(elem);
            const cardLeft = elem.x;
            const cardRight = elem.x + dims.width;
            const cardTop = elem.y;
            const cardBottom = elem.y + dims.height;

            const isIntersecting = !(
              cardLeft > right ||
              cardRight < left ||
              cardTop > bottom ||
              cardBottom < top
            );

            if (isIntersecting) {
              newlySelected.push(block.id);
            }
          }
        });

        nonBlockElements.forEach((elem) => {
          const dims = getElementSize(elem);
          const cardLeft = elem.x;
          const cardRight = elem.x + dims.width;
          const cardTop = elem.y;
          const cardBottom = elem.y + dims.height;

          const isIntersecting = !(
            cardLeft > right ||
            cardRight < left ||
            cardTop > bottom ||
            cardBottom < top
          );

          if (isIntersecting) {
            newlySelected.push(elem.id);
          }
        });

        if (e.shiftKey) {
          setSelectedIds((prev) => Array.from(new Set([...prev, ...newlySelected])));
        } else {
          setSelectedIds(newlySelected);
        }

        setMarqueeStart(null);
        setMarqueeEnd(null);
        return;
      }

      // 3. Normal pointer/mouse up
      handleMouseUp();
      activeDragId.current = null;
      dragStartCoords.current = {};
    },
    [
      activeConnectorStart,
      marqueeStart,
      marqueeEnd,
      blocks,
      visibleElements,
      nonBlockElements,
      clientToCanvas,
      handleMouseUp,
    ]
  );

  const handleBackgroundDown = useCallback(
    (e: PtrEvt) => {
      if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('bg-repeat')) {
        if (e.shiftKey) {
          const pos = clientToCanvas(e.clientX, e.clientY);
          setMarqueeStart(pos);
          setMarqueeEnd(pos);
        } else {
          setSelectedIds([]);
          handleMouseDown(e);
        }
      }
    },
    [clientToCanvas, handleMouseDown]
  );

  const handleContainerPointerCancel = useCallback(() => {
    activeResizeHandle.current = null;
    resizeStartRect.current = null;
    activeDragId.current = null;
    dragStartCoords.current = {};
    setActiveConnectorStart(null);
    setConnectorMousePos(null);
    setMarqueeStart(null);
    setMarqueeEnd(null);
    handleMouseUp();
  }, [handleMouseUp]);

  const deleteConnector = (id: string) => {
    const elem = ycanvas.get(id);
    if (elem?.locked) return;
    ydoc.transact(() => {
      if (ycanvas.has(id)) {
        ycanvas.delete(id);
      }
    });
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const handleAddElement = useCallback(
    (type: CanvasElement['type'], shapeType?: 'rectangle' | 'circle') => {
      const rect = containerRef.current?.getBoundingClientRect();
      const containerW = rect && rect.width > 0 ? rect.width : window.innerWidth;
      const containerH = rect && rect.height > 0 ? rect.height : window.innerHeight;

      const currentPan = panRef.current;
      const currentScale = scaleRef.current || 1;
      const cx = (-currentPan.x + containerW / 2) / currentScale;
      const cy = (-currentPan.y + containerH / 2) / currentScale;

      let defaultW = 200;
      let defaultH = 100;

      if (type === 'card') {
        defaultW = 240;
        defaultH = 120;
      } else if (type === 'shape') {
        if (shapeType === 'circle') {
          defaultW = 160;
          defaultH = 160;
        } else {
          defaultW = 200;
          defaultH = 120;
        }
      } else if (type === 'note') {
        defaultW = 180;
        defaultH = 180;
      } else if (type === 'frame') {
        defaultW = 480;
        defaultH = 360;
      }

      const spawnX = Math.round(cx - defaultW / 2);
      const spawnY = Math.round(cy - defaultH / 2);

      let id: string;
      if (type === 'card') {
        if (typeof addBlock === 'function') {
          id = addBlock(null, 'text', '');
        } else {
          id = createUniqueCanvasId('block');
          ydoc.transact(() => {
            yblocks.insert(yblocks.length, [
              {
                id,
                type: 'text',
                content: '',
                properties: {},
                parentId: effectivePageId,
              },
            ]);
          }, 'catnoted-local');
        }
      } else {
        id = createUniqueCanvasId('el');
      }

      ydoc.transact(() => {
        const el: CanvasElement = {
          id,
          type,
          x: spawnX,
          y: spawnY,
          width: defaultW,
          height: defaultH,
          zIndex: 20,
          rotation: 0,
        };

        if (type === 'card') {
          el.blockId = id;
        } else if (type === 'shape') {
          el.shapeType = shapeType || 'rectangle';
          el.color = 'bg-card';
        }

        ycanvas.set(id, el);
      });

      setSelectedIds([id]);
      bringToFront([id]);
    },
    [containerRef, panRef, scaleRef, addBlock, effectivePageId, bringToFront]
  );

  const handleUpdateElement = useCallback((id: string, updates: Partial<CanvasElement>) => {
    ydoc.transact(() => {
      const current = ycanvas.get(id);
      if (current) {
        ycanvas.set(id, { ...current, ...updates });
      }
    });
  }, []);

  const handleToggleHelp = useCallback(() => {
    setIsHelpActive((prev) => !prev);
  }, []);

  // Pre-compute pair groupings so multiple connectors between the same pair separate visually
  const connectorPairInfo = useMemo(() => {
    const groups = new Map<string, string[]>();
    customConnectors.forEach((elem) => {
      const conn = elem.connector;
      if (!conn) return;
      const pairKey = [conn.from, conn.to].sort().join('::');
      const list = groups.get(pairKey) || [];
      list.push(elem.id);
      groups.set(pairKey, list);
    });
    return groups;
  }, [customConnectors]);

  const hasContent =
    blocks.length > 0 || nonBlockElements.length > 0 || customConnectors.length > 0;

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        downPointerHandledRef.current = true;
        handleBackgroundDown(e);
      }}
      onMouseDown={(e) => {
        if (downPointerHandledRef.current) {
          downPointerHandledRef.current = false;
          return;
        }
        handleBackgroundDown(e);
      }}
      onPointerMove={(e) => {
        movePointerHandledRef.current = true;
        handleGlobalMove(e);
      }}
      onMouseMove={(e) => {
        if (movePointerHandledRef.current) {
          movePointerHandledRef.current = false;
          return;
        }
        handleGlobalMove(e);
      }}
      onPointerUp={(e) => {
        upPointerHandledRef.current = true;
        handleGlobalUp(e);
      }}
      onMouseUp={(e) => {
        if (upPointerHandledRef.current) {
          upPointerHandledRef.current = false;
          return;
        }
        handleGlobalUp(e);
      }}
      onPointerCancel={handleContainerPointerCancel}
      style={{ touchAction: 'none' }}
      className="h-full w-full border border-border rounded-3xl overflow-hidden bg-muted/40 shadow-inner relative cursor-grab active:cursor-grabbing select-none touch-none"
    >
      {/* Single Theme-Aware Dot Grid Background */}
      <div
        data-testid="canvas-dot-grid"
        style={{
          backgroundPosition: `${pan.x}px ${pan.y}px`,
          backgroundSize: `${24 * scale}px ${24 * scale}px`,
          backgroundImage:
            'radial-gradient(hsl(var(--muted-foreground) / 0.35) 1.5px, transparent 1.5px)',
        }}
        className="absolute inset-0 pointer-events-none bg-repeat"
      />

      {!hasContent && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex flex-col items-center gap-4 text-muted-foreground/60 opacity-60">
            <div className="w-16 h-16 rounded-2xl border-2 border-dashed border-border flex items-center justify-center">
              <svg
                className="w-8 h-8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            </div>
            <p className="text-sm font-medium tracking-wide">Canvas is empty</p>
          </div>
        </div>
      )}

      {/* Infinite Canvas Content Viewport */}
      <div style={transformStyle} className="absolute inset-0 pointer-events-none">
        {/* Draw Custom User-dragged Connectors */}
        {customConnectors.map((elem) => {
          const conn = elem.connector;
          if (!conn) return null;
          const sourceElem = visibleElements[conn.from];
          const targetElem = visibleElements[conn.to];

          let startX = 0,
            startY = 0,
            endX = 0,
            endY = 0;
          let isBroken = false;
          let labelText = conn.label || '';

          if (sourceElem && targetElem) {
            const sourceDims = getElementSize(sourceElem);
            const targetDims = getElementSize(targetElem);

            const sourceCx = sourceElem.x + sourceDims.width / 2;
            const sourceCy = sourceElem.y + sourceDims.height / 2;
            const targetCx = targetElem.x + targetDims.width / 2;
            const targetCy = targetElem.y + targetDims.height / 2;

            const startPt = getIntersectionPoint(
              sourceCx,
              sourceCy,
              targetCx,
              targetCy,
              sourceElem.x,
              sourceElem.y,
              sourceDims.width,
              sourceDims.height
            );
            const endPt = getIntersectionPoint(
              targetCx,
              targetCy,
              sourceCx,
              sourceCy,
              targetElem.x,
              targetElem.y,
              targetDims.width,
              targetDims.height
            );

            startX = startPt.x;
            startY = startPt.y;
            endX = endPt.x;
            endY = endPt.y;

            // Visually separate parallel connectors between the same pair
            const pairKey = [conn.from, conn.to].sort().join('::');
            const pairGroup = connectorPairInfo.get(pairKey) || [];
            if (pairGroup.length > 1) {
              const idx = pairGroup.indexOf(elem.id);
              const offset = (idx - (pairGroup.length - 1) / 2) * 20;
              const ldx = endX - startX;
              const ldy = endY - startY;
              const len = Math.hypot(ldx, ldy) || 1;
              const nx = -ldy / len;
              const ny = ldx / len;
              startX += nx * offset;
              startY += ny * offset;
              endX += nx * offset;
              endY += ny * offset;
            }
          } else {
            isBroken = true;
            labelText = labelText ? `${labelText} (Broken)` : 'Broken Connection';

            if (sourceElem) {
              const sourceDims = getElementSize(sourceElem);
              startX = sourceElem.x + sourceDims.width / 2;
              startY = sourceElem.y + sourceDims.height / 2;
              endX = startX + 150;
              endY = startY + 100;
            } else if (targetElem) {
              const targetDims = getElementSize(targetElem);
              endX = targetElem.x + targetDims.width / 2;
              endY = targetElem.y + targetDims.height / 2;
              startX = endX - 150;
              startY = endY - 100;
            } else {
              startX = 200;
              startY = 200;
              endX = 350;
              endY = 300;
            }
          }

          const midX = (startX + endX) / 2;
          const midY = (startY + endY) / 2;

          return (
            <React.Fragment key={elem.id}>
              <ConnectorLine
                startX={startX}
                startY={startY}
                endX={endX}
                endY={endY}
                label={labelText}
                type={conn.type}
                arrowStart={conn.arrowStart}
                arrowEnd={conn.arrowEnd}
                color={conn.color || elem.color}
                borderStyle={elem.borderStyle}
                opacity={elem.opacity}
                isBroken={isBroken}
                isSelected={selectedIds.includes(elem.id)}
                onClick={(e) => {
                  handleSelectToggle(e, elem.id);
                }}
                forceShowLabel={selectedIds.includes(elem.id) || activeDragId.current !== null}
              />
              {/* Floating connector delete trigger */}
              {!elem.locked && (
                <div
                  style={{
                    left: midX,
                    top: midY,
                    transform: 'translate(-50%, -50%)',
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="absolute pointer-events-auto z-30"
                >
                  <button
                    onClick={() => deleteConnector(elem.id)}
                    className="w-5 h-5 rounded-full bg-danger hover:bg-danger/90 border border-background flex items-center justify-center text-white text-[10px] shadow-sm cursor-pointer transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                    title="Delete Connection"
                    aria-label="Delete this connection line"
                    type="button"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {/* Temporary connector being drawn by the user */}
        {activeConnectorStart &&
          connectorMousePos &&
          (() => {
            const sourceElem = visibleElements[activeConnectorStart];
            if (!sourceElem) return null;
            const sourceDims = getElementSize(sourceElem);
            const sourceCx = sourceElem.x + sourceDims.width / 2;
            const sourceCy = sourceElem.y + sourceDims.height / 2;

            const start = getIntersectionPoint(
              sourceCx,
              sourceCy,
              connectorMousePos.x,
              connectorMousePos.y,
              sourceElem.x,
              sourceElem.y,
              sourceDims.width,
              sourceDims.height
            );

            return (
              <ConnectorLine
                startX={start.x}
                startY={start.y}
                endX={connectorMousePos.x}
                endY={connectorMousePos.y}
                label="Connecting..."
                forceShowLabel
              />
            );
          })()}

        {/* Selection Marquee Box */}
        {marqueeStart && marqueeEnd && (
          <div
            data-testid="canvas-marquee"
            style={{
              left: Math.min(marqueeStart.x, marqueeEnd.x),
              top: Math.min(marqueeStart.y, marqueeEnd.y),
              width: Math.abs(marqueeEnd.x - marqueeStart.x),
              height: Math.abs(marqueeEnd.y - marqueeStart.y),
            }}
            className="absolute border border-primary bg-primary/10 rounded-sm pointer-events-none z-50"
          />
        )}

        {/* Draw Non-Block Elements (Notes, Shapes, Frames) */}
        {nonBlockElements.map((elem) => (
          <div
            key={elem.id}
            className={isSpacePan ? 'pointer-events-none' : 'pointer-events-auto'}
          >
            <GenericShape
              element={elem}
              isSelected={selectedIds.includes(elem.id)}
              onSelectToggle={handleSelectToggle}
              onDragStart={handleCardDragStart}
              onResizeStart={handleResizeStart}
              onStartConnector={handleStartConnector}
              onTextChange={(id, text) => handleUpdateElement(id, { text })}
            />
          </div>
        ))}

        {/* Draw Draggable Cards */}
        {blocks.map((block) => {
          const elem = visibleElements[block.id];
          if (!elem) return null;

          return (
            <div
              key={block.id}
              className={isSpacePan ? 'pointer-events-none' : 'pointer-events-auto'}
            >
              <CanvasCard
                block={block}
                canvasElem={elem}
                activePage={effectivePageId}
                onDragStart={handleCardDragStart}
                onResizeStart={handleResizeStart}
                onStartConnector={handleStartConnector}
                isSelected={selectedIds.includes(block.id)}
                onSelectToggle={handleSelectToggle}
              />
            </div>
          );
        })}
      </div>

      <CanvasToolbar
        onAddElement={handleAddElement}
        onToggleHelp={handleToggleHelp}
        isHelpActive={isHelpActive}
      />

      <CanvasProperties
        selectedElements={selectedElements}
        onUpdateElement={handleUpdateElement}
        elements={visibleElements}
      />

      {/* Minimap Navigation Widget (positioned clear of bottom-right FAB and CanvasProperties) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-24 right-4 xl:bottom-6 xl:right-24 z-40"
      >
        <Minimap
          elements={visibleElements}
          pan={pan}
          scale={scale}
          onPanChange={setPan}
          viewportWidth={viewportSize.width}
          viewportHeight={viewportSize.height}
        />
      </div>

      {/* Floating Zoom Controls (top-left on mobile/tablet, bottom-left on xl desktop) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute top-3 left-3 sm:top-4 sm:left-4 xl:top-auto xl:bottom-6 xl:left-6 z-40 bg-card/85 backdrop-blur-md border border-border/50 rounded-2xl px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-center gap-1.5 sm:gap-2 shadow-lg shadow-black/5"
      >
        <button
          onClick={() => setSnapToGrid((prev) => !prev)}
          className={`px-2 py-0.5 rounded-lg transition-colors text-[10px] font-mono font-semibold ${
            snapToGrid
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-primary hover:bg-muted'
          }`}
          title="Toggle Grid Snap (Shift+G)"
          aria-label="Toggle Grid Snap"
          type="button"
        >
          Grid Snap
        </button>
        <div className="w-[1px] h-4 bg-border mx-0.5 sm:mx-1" />
        <button
          onClick={() => zoomToCenter((s: number) => Math.max(0.1, Number((s - 0.1).toFixed(2))))}
          className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
          title="Zoom Out"
          aria-label="Zoom Out"
          type="button"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" />
          </svg>
        </button>
        <span className="text-xs font-mono font-semibold text-foreground/80 min-w-[3.25rem] text-center">
          {Math.round(scale * 100)}%
        </span>
        <button
          onClick={() => zoomToCenter((s: number) => Math.min(5.0, Number((s + 0.1).toFixed(2))))}
          className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
          title="Zoom In"
          aria-label="Zoom In"
          type="button"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
        </button>
        <div className="w-[1px] h-4 bg-border mx-0.5 sm:mx-1" />
        <button
          onClick={resetViewport}
          className="px-2 py-0.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors text-[10px] font-mono font-semibold"
          title="Reset Viewport"
          aria-label="Reset Viewport"
          type="button"
        >
          Reset
        </button>
      </div>

      {/* Help & Shortcuts Overlay */}
      {isHelpActive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-16 left-3 right-3 sm:right-auto sm:left-4 xl:top-6 xl:left-6 z-50 sm:max-w-sm bg-card/95 backdrop-blur-md border border-border rounded-2xl p-5 shadow-2xl animate-in fade-in slide-in-from-left-4 duration-200 select-text"
        >
          <div className="flex items-center justify-between border-b border-border pb-2.5 mb-3.5">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <span>💡</span> Help & Shortcuts
            </h3>
            <button
              onClick={() => setIsHelpActive(false)}
              className="text-muted-foreground hover:text-foreground text-xs transition-colors"
              aria-label="Close Help Panel"
              type="button"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-col gap-3.5 overflow-y-auto max-h-[50vh] text-xs">
            {/* Controls */}
            <div>
              <h4 className="font-semibold text-foreground/90 mb-1.5 uppercase tracking-wider text-[10px]">
                Controls & Actions
              </h4>
              <ul className="space-y-1 text-muted-foreground">
                <li className="flex justify-between items-center gap-2">
                  <span>Pan Canvas</span>
                  <span className="font-medium text-muted-foreground/90">Drag Background</span>
                </li>
                <li className="flex justify-between items-center gap-2">
                  <span>Zoom Canvas</span>
                  <span className="font-medium text-muted-foreground/90">Scroll Wheel</span>
                </li>
                <li className="flex justify-between items-center gap-2">
                  <span>Marquee Select</span>
                  <span className="font-medium text-muted-foreground/90">Shift + Drag Background</span>
                </li>
                <li className="flex justify-between items-center gap-2">
                  <span>Draw Connector</span>
                  <span className="font-medium text-muted-foreground/90">Drag right card dot</span>
                </li>
                <li className="flex justify-between items-center gap-2">
                  <span>Lock Element</span>
                  <span className="font-medium text-muted-foreground/90">Ctrl + L</span>
                </li>
                <li className="flex justify-between items-center gap-2">
                  <span>Move Depth</span>
                  <span className="font-medium text-muted-foreground/90">[ or ]</span>
                </li>
              </ul>
            </div>
            {/* Creation Shortcuts */}
            <div>
              <h4 className="font-semibold text-foreground/90 mb-1.5 uppercase tracking-wider text-[10px]">
                Toolbar Shortcuts
              </h4>
              <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted border border-border rounded text-[10px] font-mono font-bold text-foreground">
                    C
                  </kbd>
                  <span>Add Card</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted border border-border rounded text-[10px] font-mono font-bold text-foreground">
                    R
                  </kbd>
                  <span>Add Rectangle</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted border border-border rounded text-[10px] font-mono font-bold text-foreground">
                    E / O
                  </kbd>
                  <span>Add Ellipse</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted border border-border rounded text-[10px] font-mono font-bold text-foreground">
                    T
                  </kbd>
                  <span>Add Text Note</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted border border-border rounded text-[10px] font-mono font-bold text-foreground">
                    F
                  </kbd>
                  <span>Add Frame</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-muted border border-border rounded text-[10px] font-mono font-bold text-foreground">
                    Shift + G
                  </kbd>
                  <span>Grid Snap</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Undo Toast Banner */}
      {undoToast && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-16 sm:top-4 left-1/2 -translate-x-1/2 z-50 bg-primary text-primary-foreground border border-border/40 rounded-2xl px-4 py-3 flex items-center gap-4 shadow-2xl animate-in slide-in-from-top-4 duration-300 max-w-sm"
        >
          <div className="flex-1 text-xs font-medium">
            Deleted {undoToast.elements.length} element(s).
          </div>
          <button
            onClick={() => {
              ydoc.transact(() => {
                if (undoToast.blocks.length > 0) {
                  yblocks.insert(yblocks.length, undoToast.blocks);
                }
                undoToast.elements.forEach((el) => {
                  ycanvas.set(el.id, el);
                });
              });
              setUndoToast(null);
            }}
            className="text-xs font-bold text-primary-foreground/90 hover:text-primary-foreground transition-colors"
            type="button"
          >
            Undo
          </button>
          <button
            onClick={() => setUndoToast(null)}
            className="text-primary-foreground/60 hover:text-primary-foreground transition-colors text-xs"
            aria-label="Dismiss Toast"
            type="button"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
