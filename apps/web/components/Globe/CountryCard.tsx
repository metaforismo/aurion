'use client';

// Selection card for the country the player clicked on the globe: who they
// are, how they stand toward you, and one-tap routes into the systems that
// act on them.

import { X } from '../icons';
import { useFormatter, useTranslations } from 'next-intl';

import { cn } from '../../lib/cn';
import type { ScenarioId } from '../../lib/scenarios';
import { useGameStore, type PanelId } from '../../lib/store';
import { useScenarioMessages } from '../Panels/shared/useScenarioMessages';
import { Emblem } from '../ui/Emblem';

export default function CountryCard() {
  const t = useTranslations('globe.country');
  const fmt = useFormatter();
  const state = useGameStore((s) => s.state);
  const scenario = useGameStore((s) => s.scenario);
  const selectedCountryId = useGameStore((s) => s.selectedCountryId);
  const selectCountry = useGameStore((s) => s.selectCountry);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);
  const { t: tScenario } = useScenarioMessages((scenario?.id as ScenarioId | undefined) ?? null);

  const country = state && selectedCountryId ? state.countries[selectedCountryId] : undefined;
  if (!state || !country) return null;

  const isPlayer = country.id === state.playerCountryId;
  const key = isPlayer
    ? null
    : country.id < state.playerCountryId
      ? `${country.id}::${state.playerCountryId}`
      : `${state.playerCountryId}::${country.id}`;
  const rel = key ? state.relations[key as keyof typeof state.relations] : undefined;
  const intel = isPlayer
    ? 'full'
    : (state.countries[state.playerCountryId]?.intelligence.knownIntel[country.id] ?? 'none');
  const knows = intel === 'full' || intel === 'partial';
  const compact = (n: number) => fmt.number(n, { notation: 'compact', maximumFractionDigits: 1 });
  const spaceDone = isPlayer
    ? (state.cosmos?.completed.length ?? 0)
    : (state.cosmos?.rivals[country.id]?.completed.length ?? 0);

  const status = isPlayer
    ? { label: t('you'), cls: 'border-accent/50 bg-accent/15 text-accent' }
    : rel?.atWar
      ? { label: t('status.war'), cls: 'border-danger/50 bg-danger/15 text-danger' }
      : rel?.treaties.includes('alliance')
        ? { label: t('status.ally'), cls: 'border-success/50 bg-success/15 text-success' }
        : rel?.treaties.includes('sanctions')
          ? { label: t('status.sanctions'), cls: 'border-warning/50 bg-warning/15 text-warning' }
          : rel?.treaties.includes('tradeDeal')
            ? {
                label: t('status.trade'),
                cls: 'border-info/50 bg-info/15 text-info',
              }
            : { label: t('status.neutral'), cls: 'border-accent/20 bg-white/5 text-fg-muted' };

  const actions: { panel: PanelId; label: string; emblem: string }[] = isPlayer
    ? [
        { panel: 'economy', label: t('actions.economy'), emblem: 'coins' },
        { panel: 'politics', label: t('actions.politics'), emblem: 'temple' },
        { panel: 'military', label: t('actions.military'), emblem: 'shield' },
      ]
    : [
        { panel: 'diplomacy', label: t('actions.diplomacy'), emblem: 'flags' },
        { panel: 'spies', label: t('actions.spies'), emblem: 'spyglass' },
        { panel: 'military', label: t('actions.military'), emblem: 'shield' },
      ];

  const name = tScenario(country.nameKey);
  const capital = tScenario(country.capitalKey);

  return (
    <section
      key={country.id}
      data-testid="country-card"
      aria-label={name}
      className="glass-panel pointer-events-auto w-[min(27rem,calc(100vw-2rem))] rounded-2xl p-3.5"
      style={{ animation: 'rise-in 260ms cubic-bezier(0.2, 0.8, 0.2, 1) both' }}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="mt-0.5 h-9 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: isPlayer ? 'var(--color-accent)' : country.color }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-display font-normal [font-size-adjust:none] text-[25px] leading-tight text-fg">
              {name}
            </h3>
            <span
              className={cn(
                'shrink-0 rounded-full border px-2 py-0.5 text-[13px] font-semibold',
                status.cls,
              )}
            >
              {status.label}
            </span>
          </div>
          <p className="truncate text-[13px] text-fg-faint">{capital}</p>
        </div>
        <button
          type="button"
          onClick={() => selectCountry(null)}
          aria-label={t('close')}
          title={t('close')}
          className="-mr-1 -mt-1 rounded-lg p-1.5 text-fg-faint transition-colors hover:bg-white/10 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
        {[
          { label: t('gdp'), value: knows ? compact(country.economy.gdp) : '?' },
          { label: t('army'), value: knows ? compact(country.military.armySize) : '?' },
          {
            label: t('attitude'),
            value: isPlayer
              ? '—'
              : rel
                ? `${rel.attitude > 0 ? '+' : ''}${Math.round(rel.attitude)}`
                : '0',
          },
          { label: t('space'), value: String(spaceDone) },
        ].map((s) => (
          <div key={s.label} className="rounded-lg bg-white/[0.05] px-1 py-1.5">
            <dt className="truncate text-[14px] text-fg-muted">{s.label}</dt>
            <dd className="numeric-tabular text-[18px] font-extrabold leading-tight text-fg">
              {s.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {actions.map((a) => (
          <button
            key={a.panel}
            type="button"
            onClick={() => setSelectedPanel(a.panel)}
            className="flex items-center justify-center gap-1.5 rounded-md border border-accent/30 bg-white/[0.04] py-1 pl-1 pr-2 text-[15px] font-bold text-fg transition-colors hover:border-accent/50 hover:bg-accent/10 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Emblem name={a.emblem} className="h-8 w-8" />
            {a.label}
          </button>
        ))}
      </div>
    </section>
  );
}
