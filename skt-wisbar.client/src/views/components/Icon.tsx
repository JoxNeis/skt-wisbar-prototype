import type { CSSProperties } from 'react';
import { ICON_PATHS, type IconName } from './icons';

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  title?: string;
  style?: CSSProperties;
}

/** Material Symbols Outlined, drawn from its SVG path; the colour follows currentColor. */
export function Icon({ name, size = 20, className, title, style }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" className={className} style={{ flex: 'none', ...style }}
      role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      {title && <title>{title}</title>}
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

export type { IconName };
