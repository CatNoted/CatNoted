import React from 'react';
import { CanvasElement, ConnectorInfo } from '@catnoted/shared';
import {
  Palette,
  Square,
  CircleDashed,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUpToLine,
  Layers,
  Lock,
  Unlock,
} from 'lucide-react';
import { CANVAS_FILL_COLORS, CONNECTOR_COLORS } from '../utils/styles.js';

interface CanvasPropertiesProps {
  selectedElements: CanvasElement[];
  onUpdateElement: (id: string, updates: Partial<CanvasElement>) => void;
  elements: Record<string, CanvasElement>;
}

const PANEL_CLASSES =
  'absolute top-16 left-3 right-3 sm:left-auto sm:top-4 sm:right-4 z-40 bg-card/90 backdrop-blur-md border border-border/60 rounded-2xl p-3.5 sm:p-4 flex flex-col gap-4 sm:gap-5 shadow-xl shadow-border/5 sm:w-64 max-h-[calc(100%-15rem)] xl:max-h-[calc(100%-10.5rem)] overflow-y-auto animate-in fade-in slide-in-from-right-4 duration-200';

export const CanvasProperties: React.FC<CanvasPropertiesProps> = ({
  selectedElements,
  onUpdateElement,
  elements,
}) => {
  if (selectedElements.length === 0) return null;

  const element = selectedElements[0];
  const allLocked = selectedElements.every((el) => Boolean(el.locked));
  const isLocked = Boolean(element.locked);

  const handleUpdate = (updates: Partial<CanvasElement>) => {
    selectedElements.forEach((el) => onUpdateElement(el.id, updates));
  };

  const handleUpdateConnector = (updates: Partial<ConnectorInfo>) => {
    selectedElements.forEach((el) => {
      if (el.connector) {
        onUpdateElement(el.id, {
          connector: {
            ...el.connector,
            ...updates,
          },
        });
      }
    });
  };

  const handleBringToFront = () => {
    let maxZ = -Infinity;
    let hasElements = false;
    for (const key in elements) {
      hasElements = true;
      const z = elements[key].zIndex || 0;
      if (z > maxZ) maxZ = z;
    }
    if (!hasElements) maxZ = 0;
    handleUpdate({ zIndex: maxZ + 1 });
  };

  const handleSendToBack = () => {
    let minZ = Infinity;
    let hasElements = false;
    for (const key in elements) {
      hasElements = true;
      const z = elements[key].zIndex || 0;
      if (z < minZ) minZ = z;
    }
    if (!hasElements) minZ = 0;
    handleUpdate({ zIndex: minZ - 1 });
  };

  const handleToggleLock = () => {
    const nextLocked = !allLocked;
    selectedElements.forEach((el) => onUpdateElement(el.id, { locked: nextLocked }));
  };

  const handleNudge = (dx: number, dy: number) => {
    selectedElements.forEach((el) => {
      if (!el.locked) {
        onUpdateElement(el.id, { x: el.x + dx, y: el.y + dy });
      }
    });
  };

  if (element.type === 'connector') {
    const conn = element.connector;
    if (!conn) return null;

    const curveType = conn.type || 'bezier';
    const arrowStart = conn.arrowStart || false;
    const arrowEnd = conn.arrowEnd || false;
    const labelVal = conn.label || '';
    const activeColor = conn.color || '';
    const activeBorder = element.borderStyle || 'solid';

    return (
      <div
        className={PANEL_CLASSES}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-widest border-b border-border pb-2 flex items-center justify-between">
          <span>Properties</span>
          <span className="bg-muted text-primary px-1.5 py-0.5 rounded text-[9px]">connector</span>
        </div>

        {/* Connector Color */}
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5" /> Color
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CONNECTOR_COLORS.map((c) => {
              const isActive = activeColor === c.value;
              return (
                <button
                  key={c.label}
                  onClick={() => handleUpdateConnector({ color: c.value })}
                  style={c.value ? { backgroundColor: c.value } : undefined}
                  className={`w-6 h-6 rounded-md border border-border hover:scale-110 transition-transform ${
                    !c.value ? 'bg-primary' : ''
                  } ${isActive ? 'ring-2 ring-primary ring-offset-1 ring-offset-background' : ''}`}
                  title={c.label}
                  aria-label={`Set connector color to ${c.label}`}
                  aria-pressed={isActive}
                  type="button"
                />
              );
            })}
          </div>
        </div>

        {/* Curve Type */}
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" /> Curve Style
          </span>
          <div className="grid grid-cols-3 gap-1 bg-muted/50 p-1 rounded-lg">
            <button
              onClick={() => handleUpdateConnector({ type: 'bezier' })}
              className={`py-1 text-[10px] font-semibold rounded-md transition-colors ${
                curveType === 'bezier'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-pressed={curveType === 'bezier'}
              type="button"
            >
              Bezier
            </button>
            <button
              onClick={() => handleUpdateConnector({ type: 'straight' })}
              className={`py-1 text-[10px] font-semibold rounded-md transition-colors ${
                curveType === 'straight'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-pressed={curveType === 'straight'}
              type="button"
            >
              Straight
            </button>
            <button
              onClick={() => handleUpdateConnector({ type: 'stepped' })}
              className={`py-1 text-[10px] font-semibold rounded-md transition-colors ${
                curveType === 'stepped' || curveType === 'orthogonal'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-pressed={curveType === 'stepped' || curveType === 'orthogonal'}
              type="button"
            >
              Stepped
            </button>
          </div>
        </div>

        {/* Line Style */}
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <Square className="w-3.5 h-3.5" /> Border
          </span>
          <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg w-fit">
            <button
              onClick={() => handleUpdate({ borderStyle: 'solid' })}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors ${
                activeBorder === 'solid'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              type="button"
              aria-label="Solid border"
              aria-pressed={activeBorder === 'solid'}
            >
              <Square className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleUpdate({ borderStyle: 'dashed' })}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors ${
                activeBorder === 'dashed'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              type="button"
              aria-label="Dashed border"
              aria-pressed={activeBorder === 'dashed'}
            >
              <CircleDashed className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Opacity */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-medium">Opacity</span>
            <span className="text-xs font-mono text-muted-foreground/80 bg-muted px-1.5 rounded">
              {Math.round((element.opacity ?? 1) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0.1"
            max="1"
            step="0.1"
            value={element.opacity ?? 1}
            onChange={(e) => handleUpdate({ opacity: parseFloat(e.target.value) })}
            className="w-full"
            aria-label="Opacity"
          />
        </div>

        {/* Arrowheads */}
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
            <ArrowUpToLine className="w-3.5 h-3.5" /> Arrowheads
          </span>
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground/90">
              <input
                type="checkbox"
                checked={arrowStart}
                onChange={(e) => handleUpdateConnector({ arrowStart: e.target.checked })}
                className="rounded border-border text-primary focus-visible:ring-primary dark:bg-muted"
              />
              <span>Start arrow</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground/90">
              <input
                type="checkbox"
                checked={arrowEnd}
                onChange={(e) => handleUpdateConnector({ arrowEnd: e.target.checked })}
                className="rounded border-border text-primary focus-visible:ring-primary dark:bg-muted"
              />
              <span>End arrow</span>
            </label>
          </div>
        </div>

        {/* Inline Label & Lock */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-medium">Inline Label</span>
            <button
              onClick={handleToggleLock}
              className={`inline-flex items-center gap-1 text-[10px] font-semibold rounded-md border px-2 py-0.5 transition-colors ${
                allLocked
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'text-foreground/90 border-border hover:bg-muted'
              }`}
              aria-pressed={allLocked}
              type="button"
            >
              {allLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              {allLocked ? 'Unlock' : 'Lock'}
            </button>
          </div>
          <input
            type="text"
            value={labelVal}
            readOnly={isLocked}
            onChange={(e) => {
              if (!isLocked) handleUpdateConnector({ label: e.target.value });
            }}
            placeholder="No label"
            className="w-full text-xs bg-muted border border-border rounded-lg px-2.5 py-1.5 outline-none focus-visible:border-primary transition-colors text-foreground placeholder-muted-foreground/50 read-only:opacity-60"
          />
        </div>
      </div>
    );
  }

  const activeColor =
    element.color ||
    (element.type === 'note' ? 'bg-muted' : element.type === 'frame' ? 'bg-transparent' : 'bg-card');
  const activeBorder = element.borderStyle || (element.type === 'frame' ? 'dashed' : 'solid');
  const activeAlign = element.textAlign || (element.type === 'card' ? 'left' : 'center');

  return (
    <div
      className={PANEL_CLASSES}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-widest border-b border-border pb-2 flex items-center justify-between">
        <span>Properties</span>
        <span className="bg-muted text-primary px-1.5 py-0.5 rounded text-[9px]">{element.type}</span>
      </div>

      {/* Fill Color */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5" /> Fill Color
        </span>
        <div className="flex flex-wrap gap-1.5">
          {CANVAS_FILL_COLORS.map((color) => {
            const isActive = activeColor === color;
            return (
              <button
                key={color}
                onClick={() => handleUpdate({ color })}
                className={`w-6 h-6 rounded-md border border-border ${color} hover:scale-110 transition-transform ${
                  isActive ? 'ring-2 ring-primary ring-offset-1 ring-offset-background' : ''
                }`}
                title={color}
                aria-label={`Set color to ${color}`}
                aria-pressed={isActive}
                type="button"
              />
            );
          })}
        </div>
      </div>

      {/* Border Options */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
          <Square className="w-3.5 h-3.5" /> Border
        </span>
        <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg w-fit">
          <button
            onClick={() => handleUpdate({ borderStyle: 'solid' })}
            className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors ${
              activeBorder === 'solid'
                ? 'bg-background shadow-sm text-primary font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            type="button"
            aria-label="Solid border"
            aria-pressed={activeBorder === 'solid'}
          >
            <Square className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleUpdate({ borderStyle: 'dashed' })}
            className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors ${
              activeBorder === 'dashed'
                ? 'bg-background shadow-sm text-primary font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            type="button"
            aria-label="Dashed border"
            aria-pressed={activeBorder === 'dashed'}
          >
            <CircleDashed className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleUpdate({ borderStyle: 'none' })}
            className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors ${
              activeBorder === 'none'
                ? 'bg-background shadow-sm text-primary font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            type="button"
            aria-label="No border"
            aria-pressed={activeBorder === 'none'}
          >
            None
          </button>
        </div>
      </div>

      {/* Opacity */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground font-medium">Opacity</span>
          <span className="text-xs font-mono text-muted-foreground/80 bg-muted px-1.5 rounded">
            {Math.round((element.opacity ?? 1) * 100)}%
          </span>
        </div>
        <input
          type="range"
          min="0.1"
          max="1"
          step="0.1"
          value={element.opacity ?? 1}
          onChange={(e) => handleUpdate({ opacity: parseFloat(e.target.value) })}
          className="w-full"
          aria-label="Opacity"
        />
      </div>

      {/* Arrange & Lock */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
          <Layers className="w-3 h-3" /> Arrange & Lock
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={handleBringToFront}
            className="text-foreground/90 text-[10px] font-semibold rounded-md border border-border px-2 py-1 hover:bg-muted"
            type="button"
          >
            Front
          </button>
          <button
            onClick={handleSendToBack}
            className="text-foreground/90 text-[10px] font-semibold rounded-md border border-border px-2 py-1 hover:bg-muted"
            type="button"
          >
            Back
          </button>
          <button
            onClick={handleToggleLock}
            className={`inline-flex items-center gap-1 text-[10px] font-semibold rounded-md border px-2 py-1 transition-colors ${
              allLocked
                ? 'bg-primary text-primary-foreground border-primary'
                : 'text-foreground/90 border-border hover:bg-muted'
            }`}
            aria-pressed={allLocked}
            type="button"
          >
            {allLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            {allLocked ? 'Unlock' : 'Lock'}
          </button>
        </div>
      </div>

      {/* Alignment */}
      {element.type !== 'frame' && (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground font-medium">Text Align</span>
          <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg w-fit">
            <button
              onClick={() => handleUpdate({ textAlign: 'left' })}
              className={`p-1.5 rounded-md transition-colors ${
                activeAlign === 'left'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              type="button"
              aria-label="Align text left"
              aria-pressed={activeAlign === 'left'}
            >
              <AlignLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleUpdate({ textAlign: 'center' })}
              className={`p-1.5 rounded-md transition-colors ${
                activeAlign === 'center'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              type="button"
              aria-label="Align text center"
              aria-pressed={activeAlign === 'center'}
            >
              <AlignCenter className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleUpdate({ textAlign: 'right' })}
              className={`p-1.5 rounded-md transition-colors ${
                activeAlign === 'right'
                  ? 'bg-background shadow-sm text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              type="button"
              aria-label="Align text right"
              aria-pressed={activeAlign === 'right'}
            >
              <AlignRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Nudge Controls */}
      <div className="flex flex-col gap-2 pt-3 border-t border-border/80">
        <span className="text-xs text-muted-foreground font-medium">Nudge</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => handleNudge(0, -1)}
            disabled={allLocked}
            className="text-[10px] font-semibold rounded-md border border-border px-2 py-1 text-foreground/90 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
            type="button"
          >
            Up
          </button>
          <button
            onClick={() => handleNudge(0, 1)}
            disabled={allLocked}
            className="text-[10px] font-semibold rounded-md border border-border px-2 py-1 text-foreground/90 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
            type="button"
          >
            Down
          </button>
          <button
            onClick={() => handleNudge(-1, 0)}
            disabled={allLocked}
            className="text-[10px] font-semibold rounded-md border border-border px-2 py-1 text-foreground/90 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
            type="button"
          >
            Left
          </button>
          <button
            onClick={() => handleNudge(1, 0)}
            disabled={allLocked}
            className="text-[10px] font-semibold rounded-md border border-border px-2 py-1 text-foreground/90 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
            type="button"
          >
            Right
          </button>
        </div>
      </div>
    </div>
  );
};
