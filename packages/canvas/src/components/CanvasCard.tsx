import React, { useRef } from 'react';
import { Lock } from 'lucide-react';
import { BlockNode, CanvasElement } from '@catnoted/shared';
import { useDocumentStore } from '@catnoted/editor';
import { ResizeHandles } from './ResizeHandles.js';
import { getContrastTextClasses, isLightFillColor } from '../utils/styles.js';

interface CanvasCardProps {
  block: BlockNode;
  canvasElem: CanvasElement;
  activePage?: string;
  onDragStart: (e: React.MouseEvent | React.PointerEvent, id: string) => void;
  onResizeStart?: (e: React.MouseEvent | React.PointerEvent, handle: string, id: string) => void;
  onStartConnector: (e: React.MouseEvent | React.PointerEvent, fromId: string) => void;
  isSelected?: boolean;
  onSelectToggle?: (e: React.MouseEvent | React.PointerEvent, id: string) => void;
}

const CanvasCardBase: React.FC<CanvasCardProps> = ({
  block,
  canvasElem,
  activePage = 'root-doc-node',
  onDragStart,
  onResizeStart,
  onStartConnector,
  isSelected = false,
  onSelectToggle,
}) => {
  const { updateBlockContent } = useDocumentStore(activePage || 'root-doc-node');
  const cardPointerHandledRef = useRef(false);
  const headerPointerHandledRef = useRef(false);
  const portPointerHandledRef = useRef(false);

  const cardWidth = canvasElem.width || 240;
  const cardHeight = canvasElem.height || 120;
  const isLocked = Boolean(canvasElem.locked);

  const bgClass = canvasElem.color && canvasElem.color !== 'bg-card'
    ? canvasElem.color
    : 'bg-card/90 backdrop-blur-sm';
  const contrast = getContrastTextClasses(canvasElem.color);
  const isLightFill = isLightFillColor(canvasElem.color);

  let borderClass = 'border ';
  if (canvasElem.borderStyle === 'dashed') {
    borderClass = 'border-2 border-dashed ';
  } else if (canvasElem.borderStyle === 'none') {
    borderClass = isSelected ? 'border border-transparent ' : 'border-0 border-transparent ';
  }

  let alignClass = 'text-left';
  if (canvasElem.textAlign === 'center') alignClass = 'text-center';
  else if (canvasElem.textAlign === 'right') alignClass = 'text-right';

  const handleCardSelect = (e: React.MouseEvent | React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea')) return;
    if (onSelectToggle) {
      onSelectToggle(e, block.id);
    }
  };

  const handleHeaderDrag = (e: React.MouseEvent | React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea')) return;
    onDragStart(e, block.id);
  };

  const handleConnectorPress = (e: React.MouseEvent | React.PointerEvent) => {
    e.stopPropagation();
    onStartConnector(e, block.id);
  };

  return (
    <div
      data-element-id={block.id}
      style={{
        left: canvasElem.x,
        top: canvasElem.y,
        width: cardWidth,
        height: cardHeight,
        zIndex: canvasElem.zIndex || 10,
        transform: `rotate(${canvasElem.rotation || 0}deg)`,
        opacity: canvasElem.opacity ?? 1,
      }}
      onPointerDown={(e) => {
        cardPointerHandledRef.current = true;
        handleCardSelect(e);
      }}
      onMouseDown={(e) => {
        if (cardPointerHandledRef.current) {
          cardPointerHandledRef.current = false;
          return;
        }
        handleCardSelect(e);
      }}
      className={`group absolute ${bgClass} ${borderClass} rounded-xl shadow-[0_2px_8px_rgba(0,0,0,0.06)] dark:shadow-none hover:shadow-md transition-all select-none flex flex-col ${
        isSelected
          ? 'border-primary/60 ring-2 ring-primary/25 shadow-primary/5'
          : canvasElem.borderStyle === 'none'
            ? ''
            : isLightFill
              ? 'border-zinc-300'
              : 'border-border'
      }`}
    >
      {/* Drag Handle Header */}
      <div
        onPointerDown={(e) => {
          headerPointerHandledRef.current = true;
          handleHeaderDrag(e);
        }}
        onMouseDown={(e) => {
          if (headerPointerHandledRef.current) {
            headerPointerHandledRef.current = false;
            e.stopPropagation();
            return;
          }
          handleHeaderDrag(e);
        }}
        style={{ touchAction: 'none' }}
        className={`h-7 shrink-0 ${
          isLocked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
        } border-b ${
          isLightFill ? 'border-zinc-300/80 bg-black/5' : 'border-border/80 bg-muted/50'
        } rounded-t-xl flex items-center px-3 justify-between touch-none`}
      >
        <span className={`text-[9px] font-medium uppercase tracking-widest ${contrast.muted}`}>
          {block.type}
        </span>
        <div className="flex items-center gap-1.5">
          {isLocked && (
            <Lock
              className={`w-3 h-3 ${contrast.muted}`}
              aria-label="Locked"
            />
          )}
          {isSelected && (
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          )}
          <div className={`w-1.5 h-1.5 rounded-full ${isLightFill ? 'bg-zinc-400' : 'bg-border'}`} />
        </div>
      </div>

      {/* Editable Block Content Area */}
      <div className="p-3 flex-1 min-h-0 overflow-hidden flex flex-col">
        {block.type === 'heading' ? (
          <textarea
            value={block.content}
            readOnly={isLocked}
            onChange={(e) => {
              if (!isLocked) updateBlockContent(block.id, e.target.value);
            }}
            rows={1}
            className={`w-full h-full bg-transparent resize-none font-bold border-none outline-none focus:ring-0 p-0 text-base leading-tight ${contrast.text} ${contrast.placeholder} ${alignClass}`}
            placeholder="Heading..."
          />
        ) : block.type === 'widget' ? (
          <div className={`py-2 flex-1 flex flex-col items-center justify-center ${alignClass}`}>
            <span className="text-xl mb-1">🤖</span>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                isLightFill ? 'bg-black/10 text-zinc-900' : 'bg-muted text-primary'
              }`}
            >
              {block.properties?.widgetId || 'AI Sandbox'}
            </span>
          </div>
        ) : (
          <textarea
            value={block.content}
            readOnly={isLocked}
            onChange={(e) => {
              if (!isLocked) updateBlockContent(block.id, e.target.value);
            }}
            className={`w-full h-full bg-transparent resize-none border-none outline-none focus:ring-0 p-0 text-xs leading-relaxed ${contrast.text} ${contrast.placeholder} ${alignClass}`}
            placeholder="Write card content..."
            rows={3}
          />
        )}
      </div>

      {/* Connector Handle Port - Right Side */}
      <button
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
        style={{ touchAction: 'none' }}
        className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-primary bg-background hover:bg-primary hover:scale-125 transition-all cursor-crosshair z-20 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary touch-none ${
          isSelected && !isLocked && onResizeStart
            ? 'right-[-18px] opacity-100'
            : isSelected
              ? 'right-[-8px] opacity-100'
              : 'right-[-8px] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
        }`}
        title="Drag to connect"
        aria-label={`Drag connector from ${block.content || 'this card'}`}
        type="button"
      >
        <div className="w-1.5 h-1.5 rounded-full bg-primary hover:bg-background" />
      </button>

      {/* Connector Handle Port - Left Side (Target node port / helpful visual aid) */}
      <div
        className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-primary/30 bg-background z-20 flex items-center justify-center pointer-events-none transition-opacity ${
          isSelected
            ? 'left-[-18px] opacity-100'
            : 'left-[-8px] opacity-0 group-hover:opacity-100 focus-within:opacity-100'
        }`}
        aria-hidden="true"
      >
        <div className="w-1.5 h-1.5 rounded-full bg-primary/30" />
      </div>

      {isSelected && !isLocked && onResizeStart && (
        <ResizeHandles
          width={cardWidth}
          height={cardHeight}
          onResizeStart={(e, handle) => onResizeStart(e, handle, block.id)}
        />
      )}
    </div>
  );
};

export const CanvasCard = React.memo(CanvasCardBase);

