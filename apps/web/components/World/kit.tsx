'use client';

// Small parts shared by every instrument of the living planet.

import {
  Anchor,
  Atom,
  BookOpen,
  Building2,
  Chest,
  Coins,
  Droplets,
  Factory,
  Flame,
  FlaskConical,
  Gem,
  HeartPulse,
  Home,
  Leaf,
  Lightbulb,
  Package,
  Pickaxe,
  Rocket,
  Shield,
  Smile,
  Sun,
  Trees,
  Users,
  Wheat,
  Wind,
  X,
  Zap,
  type Glyph,
} from '../icons';
import type { DistrictKind } from '@aurion/engine/genesis';
import { useFormatter } from 'next-intl';
import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';

import { cn } from '../../lib/cn';
import css from '../ui/astrolabe.module.css';

export const KIND_ICON: Record<DistrictKind, Glyph> = {
  city: Building2,
  farm: Wheat,
  spring: Droplets,
  mine: Pickaxe,
  forge: Flame,
  works: Factory,
  wind: Wind,
  solar: Sun,
  reactor: Atom,
  campus: BookOpen,
  clinic: HeartPulse,
  grove: Trees,
  harbor: Anchor,
  spaceport: Rocket,
  bastion: Shield,
};
export const RES_ICON = {
  coins: Coins,
  food: Wheat,
  ore: Gem,
  materials: Package,
  goods: Chest,
  power: Zap,
  water: Droplets,
  knowledge: FlaskConical,
  people: Users,
  morale: Smile,
  light: Lightbulb,
  homes: Home,
  nature: Leaf,
} as const;
export type ResId = keyof typeof RES_ICON;

/** What a vocation gives, as a key of `world.district.units`. */
export const YIELDS: Partial<
  Record<
    DistrictKind,
    | 'power'
    | 'food'
    | 'water'
    | 'ore'
    | 'materials'
    | 'goods'
    | 'knowledge'
    | 'care'
    | 'trade'
    | 'homes'
  >
> = {
  city: 'homes',
  farm: 'food',
  spring: 'water',
  mine: 'ore',
  forge: 'materials',
  works: 'goods',
  wind: 'power',
  solar: 'power',
  reactor: 'power',
  campus: 'knowledge',
  clinic: 'care',
  harbor: 'trade',
};

export function useNumbers() {
  const f = useFormatter();
  return {
    whole: (n: number) =>
      f.number(Math.round(n), { notation: Math.abs(n) >= 100000 ? 'compact' : 'standard' }),
    short: (n: number) =>
      f.number(n, {
        notation: Math.abs(n) >= 10000 ? 'compact' : 'standard',
        maximumFractionDigits: Math.abs(n) < 10 ? 1 : 0,
      }),
    delta: (n: number) =>
      f.number(n, {
        signDisplay: 'exceptZero',
        maximumFractionDigits: Math.abs(n) < 10 ? 1 : 0,
        notation: Math.abs(n) >= 10000 ? 'compact' : 'standard',
      }),
    percent: (n: number) => f.number(n, { style: 'percent', maximumFractionDigits: 0 }),
  };
}

export function Act({
  tone,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'danger' }) {
  return (
    <button
      type="button"
      className={cn(
        css.button,
        tone === 'primary' && css.primary,
        tone === 'danger' && css.danger,
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconAct({
  icon: Icon,
  label,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: Glyph; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(css.icon, className)}
      {...rest}
    >
      <Icon aria-hidden className="h-[21px] w-[21px]" />
    </button>
  );
}

const TONES = {
  good: 'var(--good)',
  bad: 'var(--bad)',
  warn: 'var(--warn)',
  brass: 'var(--brass)',
  auto: '',
} as const;

export function Bar({
  value,
  tone = 'auto',
  label,
}: {
  value: number;
  tone?: keyof typeof TONES;
  label?: string;
}) {
  const v = Math.max(0, Math.min(1, value));
  const color =
    tone === 'auto' ? (v > 0.66 ? TONES.good : v > 0.38 ? TONES.warn : TONES.bad) : TONES[tone];
  return (
    <div
      className={css.bar}
      role={label ? 'meter' : undefined}
      aria-label={label}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-valuenow={label ? Math.round(v * 100) : undefined}
    >
      <span style={{ width: `${v * 100}%`, background: color }} />
    </div>
  );
}

/** Five small lamps: how good a site is. */
export function Lamps({ value, label }: { value: number; label: string }) {
  const lit = Math.max(0, Math.min(5, Math.round((value / 1.4) * 5)));
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={`${label}: ${lit}/5`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          aria-hidden
          className="h-1.5 w-1.5 rounded-full"
          style={
            i < lit
              ? { background: 'var(--lamp)', boxShadow: '0 0 6px rgba(255,217,143,.7)' }
              : { background: 'rgba(255,255,255,.16)' }
          }
        />
      ))}
    </span>
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Focus goes in, stays in, and comes back; Escape closes. */
export function useModal(ref: RefObject<HTMLElement | null>, onClose?: () => void): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current;
    (el?.querySelector<HTMLElement>('[data-autofocus]') ?? el)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && close.current) {
        e.preventDefault();
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab' && el) {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
          (x) => x.offsetParent !== null,
        );
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (!el.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
          return;
        }
        if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    // On the window, because focus falls back to the page when the button
    // that held it goes away.
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      before?.focus?.();
    };
  }, [ref]);
}

export function CloseAct({ onClick, label }: { onClick: () => void; label: string }) {
  return <IconAct icon={X} label={label} onClick={onClick} />;
}

export function Fact({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-[16px]">
      <span className="text-[color:var(--paper-dim)]">{name}</span>
      <span className="font-mono text-[15px] tabular-nums">{children}</span>
    </div>
  );
}
