import React, { useRef } from 'react';

interface ResizeHandlesProps {
  width: number;
  height: number;
  onResizeStart: (e: React.MouseEvent | React.PointerEvent, handle: string) => void;
}

export const ResizeHandles: React.FC<ResizeHandlesProps> = ({ width, height, onResizeStart }) => {
  const handleSize = 8;
  const offset = -4;
  const pointerDownHandledRef = useRef(false);

  const handles = [
    { id: 'nw', cursor: 'nwse-resize', left: offset, top: offset },
    { id: 'ne', cursor: 'nesw-resize', left: width + offset, top: offset },
    { id: 'sw', cursor: 'nesw-resize', left: offset, top: height + offset },
    { id: 'se', cursor: 'nwse-resize', left: width + offset, top: height + offset },
    { id: 'n', cursor: 'ns-resize', left: width / 2 + offset, top: offset },
    { id: 's', cursor: 'ns-resize', left: width / 2 + offset, top: height + offset },
    { id: 'w', cursor: 'ew-resize', left: offset, top: height / 2 + offset },
    { id: 'e', cursor: 'ew-resize', left: width + offset, top: height / 2 + offset },
  ];

  const triggerResizeStart = (e: React.MouseEvent | React.PointerEvent, handleId: string) => {
    e.stopPropagation();
    onResizeStart(e, handleId);
  };

  return (
    <>
      {/* Visual outline connecting handles */}
      <div className="absolute inset-0 border border-primary pointer-events-none z-30" />

      {handles.map((h) => (
        <div
          key={h.id}
          data-handle={h.id}
          role="slider"
          aria-label={`Resize ${h.id}`}
          aria-valuenow={h.id.includes('e') || h.id.includes('w') ? width : height}
          className="absolute bg-background border border-primary z-40 hover:bg-primary/20 shadow-sm touch-none rounded-[2px]"
          style={{
            width: `${handleSize}px`,
            height: `${handleSize}px`,
            left: h.left,
            top: h.top,
            cursor: h.cursor,
            touchAction: 'none',
          }}
          onPointerDown={(e) => {
            pointerDownHandledRef.current = true;
            triggerResizeStart(e, h.id);
          }}
          onMouseDown={(e) => {
            if (pointerDownHandledRef.current) {
              pointerDownHandledRef.current = false;
              e.stopPropagation();
              return;
            }
            triggerResizeStart(e, h.id);
          }}
        />
      ))}
    </>
  );
};

