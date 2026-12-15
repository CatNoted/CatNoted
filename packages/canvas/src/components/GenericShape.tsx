import React from 'react';
import { CanvasElement } from '@catnoted/shared';
import { ResizeHandles } from './ResizeHandles.js';
import { getContrastTextClasses } from '../utils/styles.js';

type PtrEvt = React.MouseEvent | React.PointerEvent;

interface GenericShapeProps {
  element: CanvasElement;
  isSelected: boolean;
  onSelectToggle: (e: PtrEvt, id: string) => void;
  onDragStart: (e: PtrEvt, id: string) => void;
  onResizeStart: (e: PtrEvt, handle: string, id: string) => void;
  onStartConnector?: (e: PtrEvt, fromId: string) => void;
  onTextChange: (id: string, text: string) => void;
}

export const GenericShape: React.FC<GenericShapeProps> = ({
  element,
  isSelected,
  onSelectToggle,
  onDragStart,
  onResizeStart,
  onStartConnector,
  onTextChange
}) => {
  const width = element.width || 200;
  const height = element.height || 100;
  const isLocked = Boolean(element.locked);
  const handledRef = React.useRef(false);

  const portPointerHandledRef = React.useRef(false);

  let shapeClass = 'absolute shadow-sm flex items-center p-3 ';

  // Base classes and Colors
  if (element.type === 'note') {
    shapeClass += `${element.color && element.color !== 'bg-card' ? element.color : 'bg-muted'} rounded `;
  } else if (element.type === 'frame') {
    shapeClass += `${element.color && element.color !== 'bg-card' ? element.color : 'bg-transparent'} rounded-xl `;
  } else {
    shapeClass += (element.color || 'bg-card') + ' ';
    if (element.shapeType === 'circle') shapeClass += 'rounded-full ';
    else shapeClass += 'rounded-xl ';
  }

  const contrast = getContrastTextClasses(element.color);
  const isLightFill =
    element.color === 'bg-white' || (Boolean(element.color) && /-(50|100|200)$/.test(element.color || ''));
  const borderColorClass = isLightFill ? 'border-zinc-300' : 'border-border';

  // Border Style (overrides default frame border if specified)
  if (element.borderStyle === 'dashed') {
    shapeClass += `border-2 border-dashed ${borderColorClass} `;
  } else if (element.borderStyle === 'solid') {
    shapeClass += `border ${borderColorClass} `;
  } else if (element.borderStyle === 'none') {
    shapeClass += 'border-0 border-transparent ';
  } else if (element.type !== 'frame') {
    // Default for non-frames
    shapeClass += `border ${borderColorClass} `;
  } else {
    // Default for frames
    shapeClass += `border-2 border-dashed ${borderColorClass} `;
  }

  // Alignment
  let alignClass = 'text-center';
  if (element.textAlign === 'left') alignClass = 'text-left';
  if (element.textAlign === 'right') alignClass = 'text-right';

  const handleDown = (e: PtrEvt) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'TEXTAREA' && isSelected) return;
    if (target.closest('button')) return;
    onSelectToggle(e, element.id);
    if (!isLocked) onDragStart(e, element.id);
  };

  const handleConnectorPress = (e: PtrEvt) => {
    e.stopPropagation();
    if (onStartConnector) onStartConnector(e, element.id);
  };

  return (
    <div
      data-element-id={element.id}
      style={{
        touchAction: 'none',
        left: element.x,
        top: element.y,
        width,
        height,
        zIndex: element.zIndex || 10,
        transform: `rotate(${element.rotation || 0}deg)`,
        opacity: element.opacity ?? 1,
      }}
      className={`absolute group ${isSelected ? 'ring-2 ring-primary ring-offset-1 ring-offset-transparent' : ''}`}
      onPointerDown={(e) => {
        handledRef.current = true;
        handleDown(e);
      }}
      onMouseDown={(e) => {
        if (handledRef.current) {
          handledRef.current = false;
          if ((e.target as HTMLElement).tagName !== 'TEXTAREA' || !isSelected) {
            e.stopPropagation();
          }
          return;
        }
        handleDown(e);
      }}
    >
      <div className={`${shapeClass} w-full h-full relative overflow-hidden group justify-center transition-shadow ${isSelected ? 'shadow-md shadow-primary/5' : ''}`}>
        {element.type === 'frame' ? (
          <span
            className={`absolute top-2 left-3 text-[10px] font-mono font-medium px-1.5 py-0.5 rounded shadow-sm z-10 ${
              isLightFill ? 'bg-black/10 text-zinc-900' : 'bg-card/80 text-muted-foreground'
            }`}
          >
            Frame
          </span>
        ) : null}

        {isSelected && !isLocked && (
          <div
            data-drag-rim="true"
            className="absolute top-0 left-0 right-0 h-3 cursor-move bg-primary/10 z-10"
            aria-label="Drag shape"
          />
        )}

        {element.type !== 'frame' && (
          <textarea
            value={element.text || ''}
            readOnly={isLocked}
            onChange={(e) => {
              if (!isLocked) onTextChange(element.id, e.target.value);
            }}
            className={`w-full h-full bg-transparent resize-none ${alignClass} outline-none focus:ring-0 p-1 flex flex-col justify-center text-sm ${contrast.text} ${contrast.placeholder}`}
            placeholder="Type..."
            style={{
              pointerEvents: isSelected ? 'auto' : 'none',
            }}
          />
        )}
      </div>

      {onStartConnector && element.type !== 'frame' && (
        <button
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            portPointerHandledRef.current = true;
            handleConnectorPress(e);
          }}
          onMouseDown={(e) => {
            if (portPointerHandledRef.current) {
              portPointerHandledRef.current = false;
              e.stopPropagation();
              return;
            }
            handleConnectorPress(e);
          }}
          className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-primary bg-background hover:bg-primary hover:scale-125 transition-all cursor-crosshair z-20 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary touch-none ${
            isSelected && !isLocked
              ? 'right-[-18px] opacity-100'
              : isSelected
                ? 'right-[-8px] opacity-100'
                : 'right-[-8px] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
          title="Drag to connect"
          aria-label={`Drag connector from this shape`}
          type="button"
        >
          <div className="w-1.5 h-1.5 rounded-full bg-primary hover:bg-background" />
        </button>
      )}

      {isSelected && !isLocked && (
        <ResizeHandles
          width={width}
          height={height}
          onResizeStart={(e, handle) => onResizeStart(e, handle, element.id)}
        />
      )}
    </div>
  );
};
