import React, { useRef, useEffect, useCallback } from 'react';
import { CanvasElement } from '@catnoted/shared';

interface MinimapProps {
  elements: Record<string, CanvasElement>;
  pan: { x: number; y: number };
  scale: number;
  onPanChange: (pan: { x: number; y: number }) => void;
  viewportWidth?: number;
  viewportHeight?: number;
}

function getFallbackDimensions(el: CanvasElement): { width: number; height: number } {
  if (el.type === 'card') {
    return { width: el.width || 240, height: el.height || 120 };
  }
  if (el.type === 'frame') {
    return { width: el.width || 480, height: el.height || 360 };
  }
  if (el.type === 'note') {
    return { width: el.width || 180, height: el.height || 180 };
  }
  return { width: el.width || 200, height: el.height || 100 };
}

export const Minimap: React.FC<MinimapProps> = ({
  elements,
  pan,
  scale,
  onPanChange,
  viewportWidth = 900,
  viewportHeight = 500
}) => {
  const minimapRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const pointerHandledRef = useRef(false);

  // Constants for minimap container dimensions
  const minimapWidth = 160;
  const minimapHeight = 100;

  // Render all spatial elements (cards, shapes, notes, frames); exclude connectors
  const elementList = React.useMemo(
    () => Object.values(elements).filter((el) => el.type !== 'connector'),
    [elements]
  );

  const bounds = React.useMemo(() => {
    let minX = -200;
    let maxX = 1200;
    let minY = -200;
    let maxY = 800;

    for (let i = 0; i < elementList.length; i++) {
      const el = elementList[i];
      const dims = getFallbackDimensions(el);
      if (el.x < minX) minX = el.x;
      if (el.x + dims.width > maxX) maxX = el.x + dims.width;
      if (el.y < minY) minY = el.y;
      if (el.y + dims.height > maxY) maxY = el.y + dims.height;
    }

    const boundsMinX = minX - 200;
    const boundsMaxX = maxX + 200;
    const boundsMinY = minY - 200;
    const boundsMaxY = maxY + 200;

    return {
      boundsMinX,
      boundsMaxX,
      boundsMinY,
      boundsMaxY,
      boundsWidth: boundsMaxX - boundsMinX,
      boundsHeight: boundsMaxY - boundsMinY
    };
  }, [elementList]);

  const { boundsMinX, boundsMinY, boundsWidth, boundsHeight } = bounds;

  // Map canvas coordinate to minimap scale
  const scaleX = (x: number) => ((x - boundsMinX) / boundsWidth) * minimapWidth;
  const scaleY = (y: number) => ((y - boundsMinY) / boundsHeight) * minimapHeight;

  // Current viewport bounds in canvas space
  const safeScale = scale || 1;
  const visibleLeft = -pan.x / safeScale;
  const visibleTop = -pan.y / safeScale;
  const visibleWidth = viewportWidth / safeScale;
  const visibleHeight = viewportHeight / safeScale;

  // Map and strictly clamp viewport indicator box inside minimap bounds
  const rawLeft = scaleX(visibleLeft);
  const rawTop = scaleY(visibleTop);
  const rawRight = scaleX(visibleLeft + visibleWidth);
  const rawBottom = scaleY(visibleTop + visibleHeight);

  const viewX = Math.max(0, Math.min(minimapWidth - 10, rawLeft));
  const viewY = Math.max(0, Math.min(minimapHeight - 10, rawTop));
  const clampedRight = Math.max(viewX + 10, Math.min(minimapWidth, rawRight));
  const clampedBottom = Math.max(viewY + 10, Math.min(minimapHeight, rawBottom));
  const viewWidth = Math.max(10, Math.min(minimapWidth - viewX, clampedRight - viewX));
  const viewHeight = Math.max(10, Math.min(minimapHeight - viewY, clampedBottom - viewY));

  const handleDragUpdate = useCallback(
    (clientX: number, clientY: number) => {
      if (!minimapRef.current) return;
      const rect = minimapRef.current.getBoundingClientRect();
      const width = rect.width || minimapWidth;
      const height = rect.height || minimapHeight;
      const x = Math.max(0, Math.min(width, clientX - rect.left));
      const y = Math.max(0, Math.min(height, clientY - rect.top));

      const targetCenterX = (x / width) * boundsWidth + boundsMinX;
      const targetCenterY = (y / height) * boundsHeight + boundsMinY;

      onPanChange({
        x: viewportWidth / 2 - targetCenterX * safeScale,
        y: viewportHeight / 2 - targetCenterY * safeScale
      });
    },
    [boundsMinX, boundsWidth, boundsMinY, boundsHeight, viewportWidth, viewportHeight, safeScale, onPanChange]
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    pointerHandledRef.current = true;
    e.stopPropagation();
    isDraggingRef.current = true;
    handleDragUpdate(e.clientX, e.clientY);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (pointerHandledRef.current) {
      pointerHandledRef.current = false;
      return;
    }
    e.preventDefault();
    isDraggingRef.current = true;
    handleDragUpdate(e.clientX, e.clientY);
  };

  useEffect(() => {
    const handleMove = (e: MouseEvent | PointerEvent) => {
      if (!isDraggingRef.current) return;
      handleDragUpdate(e.clientX, e.clientY);
    };

    const handleUp = () => {
      isDraggingRef.current = false;
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [handleDragUpdate]);

  return (
    <div className="flex flex-col gap-1.5 items-end">
      <span className="text-[9px] font-mono font-semibold text-muted-foreground/80 uppercase tracking-widest">
        Minimap navigation
      </span>
      <div
        ref={minimapRef}
        onPointerDown={handlePointerDown}
        onMouseDown={handleMouseDown}
        style={{ width: minimapWidth, height: minimapHeight, touchAction: 'none' }}
        className="bg-card/70 border border-border rounded-2xl relative overflow-hidden shadow-lg shadow-border/5 cursor-crosshair select-none backdrop-blur-md touch-none"
      >
        {/* Dynamic mini representations of all spatial canvas elements */}
        {elementList.map((el) => {
          const dims = getFallbackDimensions(el);
          const mx = scaleX(el.x);
          const my = scaleY(el.y);
          const mw = (dims.width / boundsWidth) * minimapWidth;
          const mh = (dims.height / boundsHeight) * minimapHeight;

          let typeClass = 'bg-primary/15 border border-primary/30 rounded-sm';
          if (el.type === 'frame') {
            typeClass = 'bg-transparent border border-dashed border-muted-foreground/50 rounded-sm';
          } else if (el.type === 'note') {
            typeClass = 'bg-warning/25 border border-warning/40 rounded-sm';
          } else if (el.type === 'shape') {
            typeClass =
              el.shapeType === 'circle'
                ? 'bg-secondary border border-border rounded-full'
                : 'bg-secondary border border-border rounded-sm';
          }

          return (
            <div
              key={`mini-${el.id}`}
              data-minimap-element={el.id}
              data-minimap-type={el.type}
              style={{
                left: mx,
                top: my,
                width: Math.max(6, mw),
                height: Math.max(4, mh),
              }}
              className={`absolute ${typeClass}`}
            />
          );
        })}

        {/* Viewport Overlay Box */}
        <div
          data-testid="minimap-viewport"
          style={{
            left: viewX,
            top: viewY,
            width: viewWidth,
            height: viewHeight,
          }}
          className="absolute border-2 border-primary/80 bg-primary/10 rounded-md pointer-events-none transition-[left,top,width,height] duration-75 shadow-[0_0_0_9999px_rgba(0,0,0,0.1)] dark:shadow-[0_0_0_9999px_rgba(0,0,0,0.3)]"
        />
      </div>
    </div>
  );
};
