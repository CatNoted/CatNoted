export const CANVAS_FILL_COLORS = [
  'bg-card',
  'bg-white',
  'bg-red-100',
  'bg-orange-100',
  'bg-amber-100',
  'bg-green-100',
  'bg-emerald-100',
  'bg-cyan-100',
  'bg-blue-100',
  'bg-indigo-100',
  'bg-violet-100',
  'bg-purple-100',
  'bg-fuchsia-100',
  'bg-pink-100',
  'bg-rose-100',
] as const;

export const CONNECTOR_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Blue', value: '#3b82f6' },
  { label: 'Emerald', value: '#10b981' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Rose', value: '#f43f5e' },
  { label: 'Violet', value: '#8b5cf6' },
  { label: 'Slate', value: '#64748b' },
] as const;

export function isLightFillColor(color?: string): boolean {
  if (!color) return false;
  if (color === 'bg-white') return true;
  return /-(50|100|200)$/.test(color);
}

export function getContrastTextClasses(color?: string): {
  text: string;
  placeholder: string;
  muted: string;
} {
  if (isLightFillColor(color)) {
    return {
      text: 'text-zinc-900',
      placeholder: 'placeholder:text-zinc-500',
      muted: 'text-zinc-700',
    };
  }
  return {
    text: 'text-foreground',
    placeholder: 'placeholder:text-muted-foreground/50',
    muted: 'text-muted-foreground',
  };
}
