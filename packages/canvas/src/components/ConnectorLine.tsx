import React, { useId, useRef } from 'react';

interface ConnectorLineProps {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  label?: string;
  type?: 'straight' | 'bezier' | 'stepped' | 'orthogonal';
  arrowStart?: boolean;
  arrowEnd?: boolean;
  color?: string;
  borderStyle?: 'solid' | 'dashed' | 'none';
  opacity?: number;
  isSelected?: boolean;
  onClick?: (e: React.MouseEvent | React.PointerEvent) => void;
  forceShowLabel?: boolean;
  isBroken?: boolean;
}

export const ConnectorLine: React.FC<ConnectorLineProps> = ({
  startX,
  startY,
  endX,
  endY,
  label,
  type = 'bezier',
  arrowStart = false,
  arrowEnd = false,
  isSelected = false,
  onClick,
  forceShowLabel = false,
  isBroken = false,
  color,
  borderStyle = 'solid',
  opacity = 1,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const arrowId = `arrow-${uid}`;
  const brokenArrowId = `broken-arrow-${uid}`;
  const pointerHandledRef = useRef(false);
  const stroke = !isBroken && color ? color : undefined;

  let path = '';
  if (type === 'straight') {
    path = `M ${startX} ${startY} L ${endX} ${endY}`;
  } else if (type === 'stepped' || type === 'orthogonal') {
    const isHorizontal = Math.abs(endX - startX) > Math.abs(endY - startY);
    if (isHorizontal) {
      const midX = (startX + endX) / 2;
      path = `M ${startX} ${startY} L ${midX} ${startY} L ${midX} ${endY} L ${endX} ${endY}`;
    } else {
      const midY = (startY + endY) / 2;
      path = `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
    }
  } else {
    // Use a softer cubic bezier curve
    // Sign-aware control offsets so leftward connectors (endX < startX) curve correctly
    const dx = (endX - startX) * 0.6;
    const isHorizontal = Math.abs(endX - startX) > Math.abs(endY - startY);
    if (isHorizontal) {
      path = `M ${startX} ${startY} C ${startX + dx} ${startY}, ${endX - dx} ${endY}, ${endX} ${endY}`;
    } else {
      const vy = (endY - startY) * 0.5;
      path = `M ${startX} ${startY} C ${startX} ${startY + vy}, ${endX} ${endY - vy}, ${endX} ${endY}`;
    }
  }

  const dashArray = isBroken
    ? '4,4'
    : borderStyle === 'dashed'
      ? '6,4'
      : borderStyle === 'none'
        ? '2,4'
        : undefined;

  return (
    <svg
      style={{ opacity }}
      className="absolute inset-0 pointer-events-none w-full h-full overflow-visible z-0 group"
    >
      <defs>
        <marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" fill={stroke || 'currentColor'} className={stroke ? undefined : 'text-primary'} />
        </marker>
        <marker id={brokenArrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" className="fill-danger" />
        </marker>
      </defs>

      {/* Selection highlight glow */}
      {isSelected && (
        <path
          d={path}
          fill="none"
          className="stroke-primary/25 pointer-events-none"
          strokeWidth="8"
        />
      )}

      {/* Invisible thicker path for easier hover targeting */}
      <path
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth="16"
        className="pointer-events-auto cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (onClick) onClick(e as any);
          }
        }}
        onPointerDown={(e) => {
          pointerHandledRef.current = true;
          e.stopPropagation();
          if (onClick) onClick(e);
        }}
        onMouseDown={(e) => {
          if (pointerHandledRef.current) {
            pointerHandledRef.current = false;
            e.stopPropagation();
            return;
          }
          e.stopPropagation();
          if (onClick) onClick(e);
        }}
        style={{ touchAction: 'none' }}
      />

      {/* Main connector path */}
      <path
        d={path}
        fill="none"
        className={isBroken
          ? 'stroke-danger/85 hover:stroke-danger transition-colors'
          : stroke ? 'transition-colors' : `${
              isSelected
                ? 'stroke-primary'
                : 'stroke-primary/60 hover:stroke-primary'
            } transition-colors`
        }
        stroke={stroke}
        strokeDasharray={dashArray}
        strokeWidth={isSelected ? '3' : '2.5'}
        markerStart={arrowStart ? (isBroken ? `url(#${brokenArrowId})` : `url(#${arrowId})`) : undefined}
        markerEnd={arrowEnd ? (isBroken ? `url(#${brokenArrowId})` : `url(#${arrowId})`) : undefined}
      />

      {label && (
        <text
          x={(startX + endX) / 2}
          y={(startY + endY) / 2 - 18}
          className={isBroken
            ? 'fill-danger font-semibold text-[10px] tracking-wide pointer-events-none opacity-100'
            : `fill-primary font-medium text-[10px] tracking-wide transition-opacity duration-200 pointer-events-none ${
                forceShowLabel ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
              }`
          }
          textAnchor="middle"
          style={{ paintOrder: 'stroke', stroke: 'hsl(var(--background))', strokeWidth: 3, strokeLinejoin: 'round' }}
        >
          {label}
        </text>
      )}
    </svg>
  );
};
