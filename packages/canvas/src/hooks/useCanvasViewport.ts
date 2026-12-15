import { useState, useRef, useCallback, useEffect } from 'react';

const MIN_SCALE = 0.1;
const MAX_SCALE = 5.0;

export function useCanvasViewport() {
  const [pan, setPanState] = useState({ x: 100, y: 100 });
  const [scale, setScaleState] = useState(1);
  const isDragging = useRef(false);
  const startDrag = useRef({ x: 0, y: 0 });
  const [isSpacePan, setIsSpacePan] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const scaleRef = useRef(scale);
  const panRef = useRef(pan);
  const isSpacePanRef = useRef(isSpacePan);

  useEffect(() => {
    scaleRef.current = scale;
    panRef.current = pan;
  }, [scale, pan]);

  useEffect(() => {
    isSpacePanRef.current = isSpacePan;
  }, [isSpacePan]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !e.repeat &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.getAttribute('contenteditable') !== 'true'
      ) {
        isSpacePanRef.current = true;
        setIsSpacePan(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpacePanRef.current = false;
        setIsSpacePan(false);
      }
    };
    const handleBlur = () => {
      isSpacePanRef.current = false;
      isDragging.current = false;
      setIsSpacePan(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const setPan = useCallback(
    (updater: { x: number; y: number } | ((prev: { x: number; y: number }) => { x: number; y: number })) => {
      const next = typeof updater === 'function' ? updater(panRef.current) : updater;
      panRef.current = next;
      setPanState(next);
    },
    []
  );

  const setScale = useCallback((updater: number | ((prev: number) => number)) => {
    const raw = typeof updater === 'function' ? updater(scaleRef.current) : updater;
    const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, raw));
    scaleRef.current = next;
    setScaleState(next);
  }, []);

  const zoomToCenter = useCallback((updater: number | ((prev: number) => number)) => {
    const currentScale = scaleRef.current;
    const currentPan = panRef.current;
    const raw = typeof updater === 'function' ? updater(currentScale) : updater;
    const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, raw));

    const rect = containerRef.current?.getBoundingClientRect();
    const centerX = rect && rect.width > 0 ? rect.width / 2 : 450;
    const centerY = rect && rect.height > 0 ? rect.height / 2 : 250;

    const ratio = newScale / currentScale;
    const nextPan = {
      x: centerX - (centerX - currentPan.x) * ratio,
      y: centerY - (centerY - currentPan.y) * ratio,
    };

    scaleRef.current = newScale;
    panRef.current = nextPan;
    setScaleState(newScale);
    setPanState(nextPan);
  }, []);

  const resetViewport = useCallback(() => {
    const nextPan = { x: 100, y: 100 };
    scaleRef.current = 1;
    panRef.current = nextPan;
    setScaleState(1);
    setPanState(nextPan);
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    // Prevent dragging from element clicks unless space panning
    if (!isSpacePanRef.current && e.target !== e.currentTarget) return;

    if (e.button === 0 || e.button === 1 || isSpacePanRef.current) {
      isDragging.current = true;
      startDrag.current = {
        x: e.clientX - panRef.current.x,
        y: e.clientY - panRef.current.y,
      };
    }
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent | React.PointerEvent | MouseEvent | PointerEvent) => {
    if (!isDragging.current) return;
    const nextPan = {
      x: e.clientX - startDrag.current.x,
      y: e.clientY - startDrag.current.y,
    };
    panRef.current = nextPan;
    setPanState(nextPan);
  }, []);

  const handleMouseUp = useCallback(() => {
    isDragging.current = false;
  }, []);

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const shouldZoom = e.ctrlKey || e.metaKey || (!e.shiftKey && e.deltaX === 0);

    if (shouldZoom) {
      const currentScale = scaleRef.current;
      const currentPan = panRef.current;

      // Normalize line-mode wheel ticks and clamp spikes for smooth exponential zoom
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const clampedDelta = Math.max(-200, Math.min(200, rawDelta));
      const zoomFactor = Math.exp(-clampedDelta * 0.002);
      const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, currentScale * zoomFactor));

      const target = (e.currentTarget as HTMLElement | null) || containerRef.current;
      const rect = target && typeof target.getBoundingClientRect === 'function'
        ? target.getBoundingClientRect()
        : { left: 0, top: 0 };
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const ratio = newScale / currentScale;
      const nextPan = {
        x: mouseX - (mouseX - currentPan.x) * ratio,
        y: mouseY - (mouseY - currentPan.y) * ratio,
      };

      scaleRef.current = newScale;
      panRef.current = nextPan;
      setPanState(nextPan);
      setScaleState(newScale);
    } else {
      const currentPan = panRef.current;
      const deltaX = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
      const deltaY = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
      const nextPan = {
        x: currentPan.x - deltaX,
        y: currentPan.y - deltaY,
      };
      panRef.current = nextPan;
      setPanState(nextPan);
    }
  }, []);

  return {
    containerRef,
    pan,
    scale,
    panRef,
    scaleRef,
    setPan,
    setScale,
    zoomToCenter,
    resetViewport,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handlePointerDown: handleMouseDown,
    handlePointerMove: handleMouseMove,
    handlePointerUp: handleMouseUp,
    handleWheel,
    isSpacePan,
    transformStyle: {
      transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
      transformOrigin: '0 0',
    },
  };
}

