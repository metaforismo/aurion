'use client';

// Map lenses: what the political layer is coloured by, and the control that
// switches between them.

import { Eye, Flame, Handshake, Layers, Shapes } from '../icons';
import type { ActiveBlocId, CountryId, GameState, IntelLevel } from '@aurion/engine';

import { cn } from '../../lib/cn';

export type OverlayMode = 'none' | 'tension' | 'alliances' | 'intel' | 'blocs';
export type BlocColorKey = ActiveBlocId | 'unaligned';

export const BLOC_HEX: Readonly<Record<BlocColorKey, string>> = {
  western: '#4d8dff',
  eastern: '#ff5d4d',
  'non-aligned': '#5fe0a0',
  unaligned: '#9aa3b2',
};

const ICONS = {
  none: Layers,
  tension: Flame,
  alliances: Handshake,
  intel: Eye,
  blocs: Shapes,
} as const;
const ORDER: readonly OverlayMode[] = ['none', 'tension', 'alliances', 'intel', 'blocs'];

/** What the player knows about every country (their own is always full). */
export function computeIntelMask(state: GameState): Map<CountryId, IntelLevel> {
  const out = new Map<CountryId, IntelLevel>();
  const player = state.countries[state.playerCountryId];
  if (!player) return out;
  for (const id of Object.keys(state.countries)) {
    out.set(id, id === player.id ? 'full' : (player.intelligence.knownIntel[id] ?? 'none'));
  }
  return out;
}

export function OverlaySwitch({
  mode,
  onChange,
  label,
  labels,
  blocsDisabledReason,
  blocLabels,
  blocGroupLabel,
}: {
  mode: OverlayMode;
  onChange: (mode: OverlayMode) => void;
  /** Accessible name of the control. */
  label: string;
  labels: Record<OverlayMode, string>;
  /** Set when the scenario has no blocs; shown as the option's tooltip. */
  blocsDisabledReason?: string;
  blocLabels: Record<BlocColorKey, string>;
  blocGroupLabel: string;
}) {
  return (
    <div className="pointer-events-auto flex flex-col items-end gap-2">
      {mode === 'blocs' ? (
        <ul
          aria-label={blocGroupLabel}
          className="glass-panel flex flex-col gap-1 rounded-lg px-3 py-2 text-[14px] text-fg-muted"
        >
          {(Object.keys(BLOC_HEX) as BlocColorKey[]).map((key) => (
            <li key={key} className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: BLOC_HEX[key] }}
              />
              {blocLabels[key]}
            </li>
          ))}
        </ul>
      ) : null}
      <div
        role="radiogroup"
        aria-label={label}
        className="glass-panel flex flex-col rounded-lg p-0.5 lg:flex-row"
        data-testid="map-overlay-switch"
      >
        {ORDER.map((m) => {
          const Icon = ICONS[m];
          const disabled = m === 'blocs' && blocsDisabledReason !== undefined;
          const active = m === mode;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              title={disabled ? blocsDisabledReason : labels[m]}
              onClick={() => onChange(m)}
              className={cn(
                'flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-sm px-2 text-[14px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-35',
                active
                  ? 'bg-[linear-gradient(180deg,#ffe3a6,#dba650)] text-[#211603]'
                  : 'text-[#ddd5c3] hover:bg-accent/15 hover:text-accent-strong',
              )}
            >
              <Icon aria-hidden className="h-[18px] w-[18px]" />
              <span className={active ? 'hidden xl:inline' : 'sr-only'}>{labels[m]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
