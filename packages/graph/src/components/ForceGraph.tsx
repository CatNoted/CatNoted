import React, { useRef, useEffect, useImperativeHandle, forwardRef, useCallback } from 'react';
import { GraphNode, GraphEdge } from '@catnoted/shared';
import { Ghost } from 'lucide-react';

export interface ForceGraphRef {
  exportPNG: () => boolean;
  exportSVG: () => boolean;
}

export interface ForceGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onNodeClick: (node: GraphNode) => void;
  activeNodeId?: string;
}

interface PhysNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

const POSITIONS_STORAGE_KEY = 'catnoted:graph-positions';

export const ForceGraph = forwardRef<ForceGraphRef, ForceGraphProps>(({
  nodes: inputNodes,
  edges,
  onNodeClick,
  activeNodeId
}, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<PhysNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>(edges);
  const onNodeClickRef = useRef(onNodeClick);
  const activeNodeIdRef = useRef(activeNodeId);

  const dragNodeRef = useRef<PhysNode | null>(null);
  const dragStartCoords = useRef({ x: 0, y: 0 });
  const hasDraggedRef = useRef(false);

  // Use refs for rapidly changing values to prevent re-renders and animation loop restarts
  const sizeRef = useRef({ width: 800, height: 600, dpr: 1 });
  const hasCenteredRef = useRef(false);
  const prevNodeCountRef = useRef(0);
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const panRef = useRef({ x: 400, y: 300 });
  const scaleRef = useRef(1);
  const hoverNodeRef = useRef<PhysNode | null>(null);

  // RAF loop & settle tracking
  const animIdRef = useRef<number | null>(null);
  const isRunningRef = useRef(false);
  const needsPhysicsRef = useRef(true);
  const settledFramesRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const lastSaveTimeRef = useRef(0);

  // Keep track of all known positions even if filtered out
  const knownPositionsRef = useRef<Record<string, { x: number; y: number }>>({});

  useEffect(() => {
    onNodeClickRef.current = onNodeClick;
  }, [onNodeClick]);

  const setPan = (val: { x: number; y: number } | ((prev: { x: number; y: number }) => { x: number; y: number })) => {
    panRef.current = typeof val === 'function' ? val(panRef.current) : val;
  };

  const setScale = (val: number | ((prev: number) => number)) => {
    const nextScale = typeof val === 'function' ? val(scaleRef.current) : val;
    scaleRef.current = Math.max(0.1, Math.min(4, nextScale));
  };

  const savePositions = useCallback(() => {
    nodesRef.current.forEach(n => {
      knownPositionsRef.current[n.id] = { x: n.x, y: n.y };
    });
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(POSITIONS_STORAGE_KEY, JSON.stringify(knownPositionsRef.current));
      }
    } catch {
      // Ignore storage quota or private-browsing errors
    }
  }, []);

  // Initialize known positions from localStorage only once
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const persistedStr = window.localStorage.getItem(POSITIONS_STORAGE_KEY);
        if (persistedStr) {
          const persisted = JSON.parse(persistedStr);
          if (persisted && typeof persisted === 'object') {
            knownPositionsRef.current = { ...persisted, ...knownPositionsRef.current };
          }
        }
      }
    } catch {
      // ignore invalid JSON or inaccessible storage
    }
  }, []);

  const drawAndStep = useCallback((timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      isRunningRef.current = false;
      animIdRef.current = null;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      isRunningRef.current = false;
      animIdRef.current = null;
      return;
    }

    const pNodes = nodesRef.current;
    const currentEdges = edgesRef.current;
    const nodeMap = new Map(pNodes.map(n => [n.id, n]));

    if (needsPhysicsRef.current && pNodes.length > 0) {
      const rawDt = lastFrameTimeRef.current ? (timestamp - lastFrameTimeRef.current) / 16.67 : 1;
      const dt = Math.min(2, Math.max(0.5, rawDt));
      lastFrameTimeRef.current = timestamp;

      // 1. Physics: Repulsion (anti-collision)
      for (let i = 0; i < pNodes.length; i++) {
        for (let j = i + 1; j < pNodes.length; j++) {
          const nA = pNodes[i];
          const nB = pNodes[j];
          const dx = nB.x - nA.x;
          const dy = nB.y - nA.y;
          const distSq = dx * dx + dy * dy;
          const minDist = 180;
          if (distSq < minDist * minDist && distSq > 0) {
            const dist = Math.sqrt(distSq);
            const force = (minDist - dist) * 0.05 * dt;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            nB.vx += fx;
            nB.vy += fy;
            nA.vx -= fx;
            nA.vy -= fy;
          }
        }
      }

      // 2. Physics: Attraction along links
      currentEdges.forEach(edge => {
        const sourceId = typeof edge.source === 'object' ? (edge.source as any).id : edge.source;
        const targetId = typeof edge.target === 'object' ? (edge.target as any).id : edge.target;

        const startNode = nodeMap.get(sourceId);
        const endNode = nodeMap.get(targetId);

        if (startNode && endNode) {
          const dx = endNode.x - startNode.x;
          const dy = endNode.y - startNode.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const restLength = 150;
          const force = (dist - restLength) * 0.015 * dt;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          endNode.vx -= fx;
          endNode.vy -= fy;
          startNode.vx += fx;
          startNode.vy += fy;
        }
      });

      let totalMovement = 0;

      // 3. Physics: Center pulling gravity and updating positions
      const damping = Math.pow(0.85, dt);
      pNodes.forEach(node => {
        if (node === dragNodeRef.current) return;

        // Gravity to origin (0,0) which is visual center via pan
        node.vx -= node.x * 0.003 * dt;
        node.vy -= node.y * 0.003 * dt;

        // Friction / damping
        node.vx *= damping;
        node.vy *= damping;

        node.x += node.vx * dt;
        node.y += node.vy * dt;

        totalMovement += Math.abs(node.vx) + Math.abs(node.vy);
      });

      const settleThreshold = Math.max(0.05, pNodes.length * 0.02);
      if (!dragNodeRef.current && totalMovement < settleThreshold) {
        settledFramesRef.current += 1;
        if (settledFramesRef.current >= 15) {
          pNodes.forEach(node => {
            node.vx = 0;
            node.vy = 0;
          });
          savePositions();
          lastSaveTimeRef.current = timestamp;
          needsPhysicsRef.current = false;
        }
      } else {
        settledFramesRef.current = 0;
        if (timestamp - lastSaveTimeRef.current > 2000 && totalMovement < pNodes.length * 0.1) {
          savePositions();
          lastSaveTimeRef.current = timestamp;
        }
      }
    }

    // 4. DRAWING
    const { dpr } = sizeRef.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (pNodes.length > 0) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(panRef.current.x, panRef.current.y);
      ctx.scale(scaleRef.current, scaleRef.current);

      const isDark = document.documentElement.classList.contains('dark');
      const currentActiveNodeId = activeNodeIdRef.current;
      const hoverNode = hoverNodeRef.current;

      // Draw Edges
      currentEdges.forEach(edge => {
        const sourceId = typeof edge.source === 'object' ? (edge.source as any).id : edge.source;
        const targetId = typeof edge.target === 'object' ? (edge.target as any).id : edge.target;

        const start = nodeMap.get(sourceId);
        const end = nodeMap.get(targetId);

        if (start && end) {
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);

          const isRelatedToHover = hoverNode && (start.id === hoverNode.id || end.id === hoverNode.id);

          if (isRelatedToHover) {
            ctx.strokeStyle = isDark ? 'rgba(129, 140, 248, 0.9)' : 'rgba(99, 102, 241, 0.9)';
            ctx.lineWidth = 2;
          } else {
            ctx.strokeStyle = isDark ? 'rgba(161, 161, 170, 0.5)' : 'rgba(113, 113, 122, 0.5)';
            ctx.lineWidth = 1.25;
          }
          ctx.stroke();
        }
      });

      // Draw Nodes
      pNodes.forEach(node => {
        const isHovered = hoverNode && hoverNode.id === node.id;
        const isRoot = node.id === 'root-doc-node';
        const isConnectedToHover = hoverNode && currentEdges.some(e => {
          const sid = typeof e.source === 'object' ? (e.source as any).id : e.source;
          const tid = typeof e.target === 'object' ? (e.target as any).id : e.target;
          return (sid === hoverNode.id && tid === node.id) || (tid === hoverNode.id && sid === node.id);
        });
        const isActiveNode = Boolean(currentActiveNodeId && node.id === currentActiveNodeId);

        const active = Boolean(isHovered || isConnectedToHover || isActiveNode);

        ctx.beginPath();
        const r = node.radius + (isHovered ? 3 : (isConnectedToHover ? 1 : (isActiveNode ? 2 : 0)));
        ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);

        if (isRoot) {
          ctx.fillStyle = isDark ? '#c084fc' : '#7c3aed';
        } else if (node.type === 'tag') {
          ctx.fillStyle = isDark ? '#34d399' : '#10b981';
        } else {
          ctx.fillStyle = isDark ? '#a1a1aa' : '#71717a';
        }

        if (active) {
          ctx.fillStyle = isDark ? '#818cf8' : '#4f46e5';
        }

        ctx.fill();

        if (active) {
          ctx.strokeStyle = isDark ? 'rgba(129, 140, 248, 0.4)' : 'rgba(99, 102, 241, 0.4)';
          ctx.lineWidth = 6;
          ctx.stroke();
        }

        if (active || isRoot || scaleRef.current > 1.2) {
          ctx.fillStyle = active
            ? (isDark ? '#ffffff' : '#17171a')
            : (isDark ? '#d4d4d8' : '#52525b');

          ctx.font = `${active ? 'bold' : 'normal'} ${10 / scaleRef.current}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(node.label, node.x, node.y - r - (6 / scaleRef.current));
        }
      });

      ctx.restore();
    }

    if (pNodes.length > 0 && (needsPhysicsRef.current || dragNodeRef.current || isPanningRef.current)) {
      animIdRef.current = requestAnimationFrame(drawAndStep);
    } else {
      isRunningRef.current = false;
      animIdRef.current = null;
    }
  }, [savePositions]);

  const scheduleDraw = useCallback((runPhysics: boolean) => {
    if (runPhysics) {
      needsPhysicsRef.current = true;
      settledFramesRef.current = 0;
    }
    if (!isRunningRef.current) {
      isRunningRef.current = true;
      lastFrameTimeRef.current = 0;
      animIdRef.current = requestAnimationFrame(drawAndStep);
    }
  }, [drawAndStep]);

  // Cleanup RAF on unmount
  useEffect(() => {
    return () => {
      if (animIdRef.current !== null) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = null;
      }
      isRunningRef.current = false;
      savePositions();
    };
  }, [savePositions]);

  // Measure container & apply DPR sizing
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const measuredW = Math.round(rect.width || container.clientWidth || 0);
      const measuredH = Math.round(rect.height || container.clientHeight || 0);
      const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;

      if (measuredW > 0 && measuredH > 0) {
        const prev = sizeRef.current;
        const targetPixelW = Math.round(measuredW * dpr);
        const targetPixelH = Math.round(measuredH * dpr);

        if (canvas.width !== targetPixelW) canvas.width = targetPixelW;
        if (canvas.height !== targetPixelH) canvas.height = targetPixelH;

        if (!hasCenteredRef.current) {
          panRef.current = { x: measuredW / 2, y: measuredH / 2 };
          hasCenteredRef.current = true;
        } else if (prev.width !== measuredW || prev.height !== measuredH) {
          panRef.current = {
            x: panRef.current.x + (measuredW - prev.width) / 2,
            y: panRef.current.y + (measuredH - prev.height) / 2,
          };
        }

        sizeRef.current = { width: measuredW, height: measuredH, dpr };
        scheduleDraw(false);
      } else if (canvas.width !== Math.round(sizeRef.current.width * dpr)) {
        canvas.width = Math.round(sizeRef.current.width * dpr);
        canvas.height = Math.round(sizeRef.current.height * dpr);
        sizeRef.current.dpr = dpr;
      }
    };

    syncCanvasSize();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        syncCanvasSize();
      });
      observer.observe(container);
    }
    window.addEventListener('resize', syncCanvasSize);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, [scheduleDraw]);

  // Redraw when document dark/light class toggles even if simulation settled
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      scheduleDraw(false);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [scheduleDraw]);

  // Sync activeNodeId without restarting physics
  useEffect(() => {
    activeNodeIdRef.current = activeNodeId;
    scheduleDraw(false);
  }, [activeNodeId, scheduleDraw]);

  // Sync input nodes to physics simulation references
  useEffect(() => {
    const existing = new Map(nodesRef.current.map(n => [n.id, n]));

    nodesRef.current = inputNodes.map((n) => {
      const prev = existing.get(n.id);
      if (prev) {
        return {
          ...prev,
          label: n.label,
          type: n.type,
          rawName: n.rawName,
          icon: n.icon
        };
      }

      const saved = knownPositionsRef.current[n.id];
      const startX = saved && Number.isFinite(saved.x) ? saved.x : (Math.random() - 0.5) * 150;
      const startY = saved && Number.isFinite(saved.y) ? saved.y : (Math.random() - 0.5) * 150;

      return {
        ...n,
        x: startX,
        y: startY,
        vx: 0,
        vy: 0,
        radius: n.type === 'page' ? 8 : 6
      };
    });

    if (inputNodes.length === 0) {
      hoverNodeRef.current = null;
      dragNodeRef.current = null;
      isPanningRef.current = false;
      hasCenteredRef.current = false;
    } else if (prevNodeCountRef.current === 0) {
      setPan({
        x: sizeRef.current.width / 2,
        y: sizeRef.current.height / 2
      });
      hasCenteredRef.current = true;
    }
    prevNodeCountRef.current = inputNodes.length;

    scheduleDraw(true);
  }, [inputNodes, scheduleDraw]);

  // Sync edges and wake physics simulation
  useEffect(() => {
    edgesRef.current = edges;
    scheduleDraw(true);
  }, [edges, scheduleDraw]);

  // Keyboard navigation listener (always mounted on persistent canvas)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const PAN_AMT = 30;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setPan(p => ({ ...p, y: p.y + PAN_AMT }));
        scheduleDraw(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setPan(p => ({ ...p, y: p.y - PAN_AMT }));
        scheduleDraw(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPan(p => ({ ...p, x: p.x + PAN_AMT }));
        scheduleDraw(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPan(p => ({ ...p, x: p.x - PAN_AMT }));
        scheduleDraw(false);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setScale(s => Math.min(4, s + 0.1));
        scheduleDraw(false);
      } else if (e.key === '-') {
        e.preventDefault();
        setScale(s => Math.max(0.1, s - 0.1));
        scheduleDraw(false);
      }
    };

    canvas.addEventListener('keydown', handleKeyDown);
    return () => canvas.removeEventListener('keydown', handleKeyDown);
  }, [scheduleDraw]);

  // Non-passive wheel listener for smooth zoom toward pointer without scrolling container
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheelRaw = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const pointerX = rect.width > 0 ? e.clientX - rect.left : sizeRef.current.width / 2;
      const pointerY = rect.height > 0 ? e.clientY - rect.top : sizeRef.current.height / 2;

      const oldScale = scaleRef.current;
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      const newScale = Math.max(0.1, Math.min(4, oldScale * factor));

      panRef.current = {
        x: pointerX - ((pointerX - panRef.current.x) / oldScale) * newScale,
        y: pointerY - ((pointerY - panRef.current.y) / oldScale) * newScale
      };
      scaleRef.current = newScale;
      scheduleDraw(false);
    };

    canvas.addEventListener('wheel', onWheelRaw, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheelRaw);
  }, [scheduleDraw]);

  useImperativeHandle(ref, () => ({
    exportPNG: () => {
      const canvas = canvasRef.current;
      if (!canvas || nodesRef.current.length === 0) return false;
      try {
        const isDark = document.documentElement.classList.contains('dark');
        const bgColor = isDark ? '#18181b' : '#ffffff';

        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = canvas.width;
        exportCanvas.height = canvas.height;
        const exportCtx = exportCanvas.getContext('2d');

        let dataUrl: string;
        if (exportCtx && typeof exportCtx.fillRect === 'function' && typeof exportCtx.drawImage === 'function') {
          exportCtx.fillStyle = bgColor;
          exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
          exportCtx.drawImage(canvas, 0, 0);
          dataUrl = exportCanvas.toDataURL('image/png');
        } else {
          dataUrl = canvas.toDataURL('image/png');
        }

        if (!dataUrl) return false;
        const link = document.createElement('a');
        link.download = 'graph.png';
        link.href = dataUrl;
        link.click();
        return true;
      } catch {
        return false;
      }
    },
    exportSVG: () => {
      const canvas = canvasRef.current;
      if (!canvas || nodesRef.current.length === 0) return false;
      try {
        const width = sizeRef.current.width || canvas.clientWidth || 800;
        const height = sizeRef.current.height || canvas.clientHeight || 600;
        const isDark = document.documentElement.classList.contains('dark');
        const bgColor = isDark ? '#18181b' : '#ffffff';
        const strokeColor = isDark ? 'rgba(161, 161, 170, 0.5)' : 'rgba(113, 113, 122, 0.5)';

        const nodeMap = new Map(nodesRef.current.map(n => [n.id, n]));

        const svgEdges = edgesRef.current.map(edge => {
          const sourceId = typeof edge.source === 'object' ? (edge.source as any).id : edge.source;
          const targetId = typeof edge.target === 'object' ? (edge.target as any).id : edge.target;
          const start = nodeMap.get(sourceId);
          const end = nodeMap.get(targetId);
          if (!start || !end) return '';

          return `<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="${strokeColor}" stroke-width="1.25" />`;
        }).filter(Boolean).join('\n');

        const escapeXml = (str: string) =>
          str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

        const svgNodes = nodesRef.current.map(node => {
          let fill = isDark ? '#818cf8' : '#4f46e5';
          if (node.id === 'root-doc-node') {
            fill = isDark ? '#c084fc' : '#7c3aed';
          } else if (node.type === 'tag') {
            fill = isDark ? '#34d399' : '#10b981';
          } else {
            fill = isDark ? '#a1a1aa' : '#71717a';
          }

          const labelFill = isDark ? '#d4d4d8' : '#52525b';

          return `
            <g>
              <circle cx="${node.x}" cy="${node.y}" r="${node.radius}" fill="${fill}" />
              <text x="${node.x}" y="${node.y - node.radius - 6}" font-family="sans-serif" font-size="10px" fill="${labelFill}" text-anchor="middle">${escapeXml(node.label)}</text>
            </g>
          `;
        }).join('\n');

        const svgContent = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
            <rect width="100%" height="100%" fill="${bgColor}" />
            <g transform="translate(${panRef.current.x}, ${panRef.current.y}) scale(${scaleRef.current})">
              ${svgEdges}
              ${svgNodes}
            </g>
          </svg>
        `.trim();

        const blob = new Blob([svgContent], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = 'graph.svg';
        link.href = url;
        link.click();
        URL.revokeObjectURL(url);
        return true;
      } catch {
        return false;
      }
    }
  }));

  // Handle pointer coordinates projection taking pan & scale into account (CSS pixels)
  const getCanvasCoordsFromClient = (clientXPos: number, clientYPos: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = clientXPos - rect.left;
    const clientY = clientYPos - rect.top;
    return {
      x: (clientX - panRef.current.x) / scaleRef.current,
      y: (clientY - panRef.current.y) / scaleRef.current
    };
  };

  const detectNode = (coords: { x: number; y: number }) => {
    return nodesRef.current.find(node => {
      const dx = node.x - coords.x;
      const dy = node.y - coords.y;
      return Math.sqrt(dx * dx + dy * dy) < node.radius + 15 / scaleRef.current;
    }) || null;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoordsFromClient(e.clientX, e.clientY);
    const hit = detectNode(coords);

    hasDraggedRef.current = false;
    dragStartCoords.current = { x: e.clientX, y: e.clientY };

    if (hit) {
      dragNodeRef.current = hit;
      scheduleDraw(true);
    } else {
      isPanningRef.current = true;
      panStartRef.current = { x: e.clientX - panRef.current.x, y: e.clientY - panRef.current.y };
      scheduleDraw(false);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoordsFromClient(e.clientX, e.clientY);

    if (!hasDraggedRef.current) {
      const dx = e.clientX - dragStartCoords.current.x;
      const dy = e.clientY - dragStartCoords.current.y;
      if (Math.sqrt(dx * dx + dy * dy) > 3) {
        hasDraggedRef.current = true;
      }
    }

    if (dragNodeRef.current) {
      dragNodeRef.current.x = coords.x;
      dragNodeRef.current.y = coords.y;
      dragNodeRef.current.vx = 0;
      dragNodeRef.current.vy = 0;
      scheduleDraw(true);
      return;
    }

    if (isPanningRef.current) {
      panRef.current = {
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y
      };
      scheduleDraw(false);
      return;
    }

    const hit = detectNode(coords);
    const prevHoverId = hoverNodeRef.current?.id ?? null;
    const nextHoverId = hit?.id ?? null;
    hoverNodeRef.current = hit;
    if (canvasRef.current) {
      canvasRef.current.style.cursor = hit ? 'pointer' : 'grab';
    }
    if (prevHoverId !== nextHoverId) {
      scheduleDraw(false);
    }
  };

  const handleMouseUp = (_e: React.MouseEvent<HTMLCanvasElement>) => {
    const draggedNode = dragNodeRef.current;
    const wasDraggingNode = Boolean(draggedNode);
    if (draggedNode && !hasDraggedRef.current) {
      onNodeClickRef.current(draggedNode);
    }
    dragNodeRef.current = null;
    isPanningRef.current = false;
    savePositions();
    if (wasDraggingNode) {
      scheduleDraw(true);
    }
  };

  const handleMouseLeave = () => {
    const hadInteraction = Boolean(dragNodeRef.current || isPanningRef.current);
    const hadHover = Boolean(hoverNodeRef.current);
    dragNodeRef.current = null;
    isPanningRef.current = false;
    hasDraggedRef.current = false;
    hoverNodeRef.current = null;
    if (canvasRef.current) {
      canvasRef.current.style.cursor = 'grab';
    }
    if (hadInteraction) {
      savePositions();
    }
    if (hadHover || hadInteraction) {
      scheduleDraw(hadInteraction);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const coords = getCanvasCoordsFromClient(touch.clientX, touch.clientY);
    const hit = detectNode(coords);

    hasDraggedRef.current = false;
    dragStartCoords.current = { x: touch.clientX, y: touch.clientY };

    if (hit) {
      dragNodeRef.current = hit;
      scheduleDraw(true);
    } else {
      isPanningRef.current = true;
      panStartRef.current = { x: touch.clientX - panRef.current.x, y: touch.clientY - panRef.current.y };
      scheduleDraw(false);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const coords = getCanvasCoordsFromClient(touch.clientX, touch.clientY);

    if (!hasDraggedRef.current) {
      const dx = touch.clientX - dragStartCoords.current.x;
      const dy = touch.clientY - dragStartCoords.current.y;
      if (Math.sqrt(dx * dx + dy * dy) > 5) {
        hasDraggedRef.current = true;
      }
    }

    if (dragNodeRef.current) {
      dragNodeRef.current.x = coords.x;
      dragNodeRef.current.y = coords.y;
      dragNodeRef.current.vx = 0;
      dragNodeRef.current.vy = 0;
      scheduleDraw(true);
    } else if (isPanningRef.current) {
      panRef.current = {
        x: touch.clientX - panStartRef.current.x,
        y: touch.clientY - panStartRef.current.y
      };
      scheduleDraw(false);
    }
  };

  const handleTouchEnd = () => {
    const draggedNode = dragNodeRef.current;
    const wasDraggingNode = Boolean(draggedNode);
    if (draggedNode && !hasDraggedRef.current) {
      onNodeClickRef.current(draggedNode);
    }
    dragNodeRef.current = null;
    isPanningRef.current = false;
    savePositions();
    if (wasDraggingNode) {
      scheduleDraw(true);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Knowledge graph canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleMouseLeave}
        className="w-full h-full bg-muted/30 border border-border rounded-2xl shadow-inner cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-ring block"
        style={{ width: '100%', height: '100%', touchAction: 'none' }}
      />
      {inputNodes.length === 0 && (
        <div className="absolute inset-0 bg-muted/30 border border-border rounded-2xl flex flex-col items-center justify-center text-muted-foreground p-4 text-center pointer-events-none">
          <Ghost className="w-12 h-12 mb-4 text-muted-foreground/40" />
          <p className="text-sm">Graph is empty.</p>
          <p className="text-xs mt-2 opacity-75">Add wiki-links [[like this]] to your documents to see connections.</p>
        </div>
      )}
    </div>
  );
});

ForceGraph.displayName = 'ForceGraph';
