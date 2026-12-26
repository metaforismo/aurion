'use client';

// One figure of the HUD: a small modelled object, the number, what it is, and
// a lit line underneath. No box: it floats on the world.

import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cn } from '../../lib/cn';
import css from '../ui/deck.module.css';
import { Emblem } from '../ui/Emblem';

export type GaugeProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value'> & {
  emblem: string;
  value: ReactNode;
  caption: ReactNode;
  /** 0..1; how much of the line is lit. */
  level?: number;
  /** Colour of the line. */
  glow?: string;
  spin?: boolean;
};

export function Gauge({
  emblem,
  value,
  caption,
  level = 1,
  glow = 'var(--color-accent)',
  spin,
  className,
  ...rest
}: GaugeProps) {
  return (
    <button
      type="button"
      className={cn(
        css.gauge,
        'shrink-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
        className,
      )}
      style={{ ['--glow' as string]: glow }}
      {...rest}
    >
      <Emblem
        name={emblem}
        className={cn(
          'h-6 w-6 lg:h-9 lg:w-9 max-[400px]:hidden',
          spin && 'motion-safe:animate-pulse',
        )}
      />
      <span className="flex min-w-0 flex-col">
        <span className={cn(css.figure, 'numeric-tabular')}>{value}</span>
        <span className={cn(css.caption, 'truncate')}>{caption}</span>
      </span>
      <span aria-hidden className={css.track}>
        <span style={{ width: `${Math.max(3, Math.min(1, level) * 100)}%` }} />
      </span>
    </button>
  );
}
