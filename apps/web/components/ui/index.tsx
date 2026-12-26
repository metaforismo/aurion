'use client';

// Aurion UI kit — the only primitives screens should be built from.
// Night ink, engraved brass, lamplight: the same instruments as the living
// world (`astrolabe.module.css`), cut to the denser Atlas consoles. Cool blue
// is kept for space and intelligence, green/amber/red for state. Numbers are
// always tabular mono. See docs/DESIGN.md.

import { Loader2, type Glyph } from '../icons';
import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type ComponentType,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SVGProps,
} from 'react';

import { cn } from '../../lib/cn';
import css from './astrolabe.module.css';

export type Tone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';
type IconType = Glyph | ComponentType<SVGProps<SVGSVGElement>>;

const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-fg',
  accent: 'text-accent',
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};

const TONE_SOFT: Record<Tone, string> = {
  neutral: 'border-accent/20 bg-white/[0.035]',
  accent: 'border-accent/30 bg-accent/[0.08]',
  info: 'border-info/30 bg-info/[0.07]',
  success: 'border-success/30 bg-success/[0.07]',
  warning: 'border-warning/35 bg-warning/[0.08]',
  danger: 'border-danger/35 bg-danger/[0.08]',
};

const TONE_FILL: Record<Tone, string> = {
  neutral: 'bg-white/70',
  accent: 'bg-accent',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: IconType;
  iconRight?: IconType;
  loading?: boolean;
  block?: boolean;
};

const BUTTON_VARIANT: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: cn(css.button, css.primary),
  secondary: css.button!,
  ghost:
    'rounded-lg text-fg-muted hover:bg-accent/10 hover:text-accent-strong disabled:text-fg-faint disabled:hover:bg-transparent',
  danger: cn(css.button, css.danger),
};

const BUTTON_SIZE: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-8 gap-1.5 px-3 py-1 text-xs',
  md: 'min-h-10 gap-2 px-4 py-1.5 text-sm',
  lg: 'min-h-12 gap-2.5 px-6 py-2 text-base',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    icon: Icon,
    iconRight: IconRight,
    loading,
    block,
    className,
    children,
    disabled,
    type,
    ...rest
  },
  ref,
) {
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-bold transition-colors disabled:cursor-not-allowed',
        FOCUS,
        BUTTON_VARIANT[variant],
        BUTTON_SIZE[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 aria-hidden className={cn(iconSize, 'animate-spin')} />
      ) : Icon ? (
        <Icon aria-hidden className={iconSize} />
      ) : null}
      {children}
      {IconRight ? <IconRight aria-hidden className={iconSize} /> : null}
    </button>
  );
});

export function IconButton({
  icon: Icon,
  label,
  className,
  active,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: IconType;
  /** Accessible name; also shown as the native tooltip. */
  label: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        css.icon,
        'h-9 w-9 shrink-0 disabled:cursor-not-allowed disabled:opacity-40',
        active && 'bg-accent/20 text-accent-strong',
        FOCUS,
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden className="h-5 w-5" />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

/** Free-floating glass surface (dialogs, cards over the planet). */
export function Glass({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('glass-panel rounded-2xl', className)} {...rest} />;
}

/** Inset card used INSIDE a glass surface. */
export function Card({
  tone = 'neutral',
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { tone?: Tone }) {
  return (
    <div
      className={cn(
        'rounded-xl border p-3 shadow-[inset_0_1px_0_rgba(255,226,166,0.07)]',
        TONE_SOFT[tone],
        className,
      )}
      {...rest}
    />
  );
}

export function SectionTitle({
  children,
  aside,
  className,
}: {
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <h3 className="shrink-0 font-display text-[18px] font-normal leading-tight text-fg [font-size-adjust:none]">
        {children}
      </h3>
      <span aria-hidden className={cn(css.rule, 'min-w-4 flex-1')} />
      {aside ? <span className="font-mono text-[11px] text-fg-faint">{aside}</span> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Data display
// ---------------------------------------------------------------------------

export function Chip({
  tone = 'neutral',
  icon: Icon,
  className,
  children,
}: {
  tone?: Tone;
  icon?: IconType;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[13px] font-bold leading-4',
        TONE_SOFT[tone],
        tone === 'neutral' ? 'text-fg-muted' : TONE_TEXT[tone],
        className,
      )}
    >
      {Icon ? <Icon aria-hidden className="h-3 w-3" /> : null}
      {children}
    </span>
  );
}

/** Label over a big tabular number, with an optional delta line. */
export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
  size = 'md',
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  /** Secondary line under the value (delta, unit, context). */
  hint?: ReactNode;
  tone?: Tone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="truncate text-[12px] font-medium uppercase tracking-[0.12em] text-fg-faint">
        {label}
      </div>
      <div
        className={cn(
          'numeric-tabular truncate font-mono font-semibold leading-tight',
          TONE_TEXT[tone],
          size === 'lg' ? 'text-3xl' : size === 'md' ? 'text-lg' : 'text-sm',
        )}
      >
        {value}
      </div>
      {hint ? <div className="truncate text-[13px] text-fg-faint">{hint}</div> : null}
    </div>
  );
}

/** Horizontal progress / share bar. `value` is 0..1. */
export function Meter({
  value,
  tone = 'accent',
  label,
  valueLabel,
  className,
  thick,
}: {
  value: number;
  tone?: Tone;
  label?: ReactNode;
  valueLabel?: ReactNode;
  className?: string;
  thick?: boolean;
}) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={className}>
      {label || valueLabel ? (
        <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
          <span className="truncate text-fg-muted">{label}</span>
          <span className="numeric-tabular font-mono text-fg">{valueLabel}</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        className={cn(css.bar, thick ? 'h-[9px]' : 'h-[6px]')}
      >
        <span className={TONE_FILL[tone]} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon?: IconType;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/15 px-4 py-6 text-center',
        className,
      )}
    >
      {Icon ? <Icon aria-hidden className="h-5 w-5 text-fg-faint" /> : null}
      {title ? <p className="text-sm font-medium text-fg">{title}</p> : null}
      {children ? <p className="text-xs leading-relaxed text-fg-faint">{children}</p> : null}
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">
      {children}
    </kbd>
  );
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export type SegmentedOption<T extends string> = {
  value: T;
  label: ReactNode;
  icon?: IconType;
  disabled?: boolean;
  title?: string;
};

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  /** Accessible group name. */
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'inline-flex gap-0.5 rounded-lg border border-accent/25 bg-black/35 p-0.5',
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
              size === 'sm' ? 'px-2 py-1 text-[13px]' : 'px-3 py-1.5 text-xs',
              active
                ? 'bg-[linear-gradient(180deg,#ffe3a6,#dba650)] text-[#211603]'
                : 'text-fg-muted hover:bg-accent/10 hover:text-fg',
              FOCUS,
            )}
          >
            {o.icon ? <o.icon aria-hidden className="h-3.5 w-3.5" /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Slider({
  label,
  valueLabel,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode;
  valueLabel?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
        <label htmlFor={id} className="text-fg-muted">
          {label}
        </label>
        <span className="numeric-tabular font-mono text-fg">{valueLabel}</span>
      </div>
      <input id={id} type="range" className="aurion-range w-full" {...rest} />
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          'h-10 w-full rounded-lg border border-accent/30 bg-black/40 px-3 text-sm text-fg placeholder:text-fg-faint',
          'transition-colors hover:border-accent/60 focus:border-accent-strong focus:outline-none',
          className,
        )}
        {...rest}
      />
    );
  },
);

/**
 * A row that reads as "name on the left, state/action on the right" — the
 * workhorse for lists of countries, techs, operations, treaties.
 */
export function Row({
  title,
  subtitle,
  leading,
  trailing,
  onClick,
  selected,
  disabled,
  className,
  testId,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
  className?: string;
  testId?: string;
}) {
  const body = (
    <>
      {leading ? <span className="shrink-0">{leading}</span> : null}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[14px] font-bold text-fg">{title}</span>
        {subtitle ? (
          <span className="block truncate text-[13px] text-fg-faint">{subtitle}</span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
    </>
  );
  const base = cn(
    'flex w-full items-center gap-3 rounded-xl border px-3 py-2 transition-colors',
    selected ? 'border-accent bg-accent/15' : 'border-accent/15 bg-white/[0.025]',
    className,
  );
  if (!onClick) {
    return (
      <div data-testid={testId} className={base}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        base,
        'hover:border-accent/50 hover:bg-accent/[0.08] disabled:cursor-not-allowed disabled:opacity-50',
        FOCUS,
      )}
    >
      {body}
    </button>
  );
}

export { TONE_TEXT, TONE_SOFT, TONE_FILL };
