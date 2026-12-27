'use client';

// Solar-system stage: an orrery seen from above its rim, under a painted sky.
// Each world is a button; selecting one lists the megaprojects that live there
// and lets the player jump to the worlds that have a surface view. Planets
// advance with game time, and turn on themselves.

import { useTranslations } from 'next-intl';
import { useMemo, useState, type CSSProperties } from 'react';
import {
  COSMOS_PROJECTS,
  getProjectStatus,
  type CosmosBodyId,
  type CosmosProjectStatus,
} from '@aurion/engine';

import { cn } from '../../lib/cn';
import { portraitOf } from '../../lib/globe/portrait';
import { useGameStore, type MapView } from '../../lib/store';
import { Heavens } from './Heavens';
import css from './system.module.css';

type OrreryBody = {
  id: string;
  /** Megaproject bodies shown under this world. */
  bodies: CosmosBodyId[];
  /** Orbit diameter, % of the stage. */
  orbit: number;
  /** Disc diameter in px on a stage 700 px wide; smaller stages shrink it. */
  size: number;
  /** Orbital period in game weeks (0 = fixed). */
  period: number;
  /** Starting angle, degrees. */
  phase: number;
  texture?: string;
  view?: MapView;
};

const BODIES: readonly OrreryBody[] = [
  {
    id: 'sun',
    bodies: ['sun'],
    orbit: 0,
    size: 104,
    period: 0,
    phase: 0,
    texture: '/textures/sun.jpg',
  },
  {
    id: 'mercury',
    bodies: [],
    orbit: 23,
    size: 30,
    period: 12.5,
    phase: 40,
    texture: '/textures/mercury.jpg',
  },
  {
    id: 'venus',
    bodies: [],
    orbit: 32,
    size: 30,
    period: 32,
    phase: 200,
    texture: '/textures/venus.jpg',
  },
  {
    id: 'earth',
    bodies: ['earth', 'orbit'],
    orbit: 42,
    size: 52,
    period: 52,
    phase: 310,
    texture: '/textures/earth_day.jpg',
    view: 'earth',
  },
  {
    id: 'mars',
    bodies: ['mars'],
    orbit: 52,
    size: 26,
    period: 98,
    phase: 130,
    texture: '/textures/mars.jpg',
    view: 'mars',
  },
  { id: 'belt', bodies: ['belt'], orbit: 63, size: 18, period: 240, phase: 250 },
  {
    id: 'jupiter',
    bodies: ['jupiter'],
    orbit: 76,
    size: 66,
    period: 617,
    phase: 20,
    texture: '/textures/jupiter.jpg',
  },
  {
    id: 'saturn',
    bodies: ['saturn'],
    orbit: 93,
    size: 52,
    period: 1532,
    phase: 165,
    texture: '/textures/saturn.jpg',
  },
];

/** The belt's rocks, scattered along its orbit once and for all. */
const ROCKS = Array.from({ length: 260 }, (_, i) => {
  const a = i * 2.39996;
  const spread = Math.sin(i * 12.9898) * 43758.5453;
  const r = 31.5 + ((spread - Math.floor(spread)) * 2 - 1) * 1.9;
  return `M${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}h0`;
});

/** Pieces of the wake a planet leaves on its orbit, brightest first. */
const WAKE = 14;

type BodySummary = { done: number; building: number; total: number };

export default function SystemView() {
  const t = useTranslations('globe');
  const tCosmos = useTranslations('cosmos');
  const state = useGameStore((s) => s.state);
  const scenario = useGameStore((s) => s.scenario);
  const setMapView = useGameStore((s) => s.setMapView);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);
  const [selected, setSelected] = useState<string>('earth');

  const techCatalog = useMemo(() => scenario?.techTree ?? [], [scenario]);
  const statusById = useMemo(() => {
    const out = new Map<string, CosmosProjectStatus>();
    if (!state) return out;
    for (const def of COSMOS_PROJECTS) out.set(def.id, getProjectStatus(state, def, techCatalog));
    return out;
  }, [state, techCatalog]);

  const summaryFor = (bodies: readonly CosmosBodyId[]): BodySummary => {
    const list = COSMOS_PROJECTS.filter((p) => bodies.includes(p.body));
    return {
      total: list.length,
      done: list.filter((p) => statusById.get(p.id)?.status === 'done').length,
      building: list.filter((p) => statusById.get(p.id)?.status === 'building').length,
    };
  };

  if (!state) return null;
  const tick = state.tick;
  const home = state.atlas ? portraitOf(state.atlas) : '/textures/earth_day.jpg';

  const all = [
    ...BODIES,
    // The Moon rides with Earth; Proxima sits outside the orrery.
    {
      id: 'moon',
      bodies: ['moon'] as CosmosBodyId[],
      orbit: 0,
      size: 13,
      period: 0,
      phase: 0,
      texture: '/textures/moon.jpg',
      view: 'moon' as MapView,
    },
    {
      id: 'centauri',
      bodies: ['centauri'] as CosmosBodyId[],
      orbit: 0,
      size: 30,
      period: 0,
      phase: 0,
    },
  ];
  const selectedBody = all.find((b) => b.id === selected) ?? all[0]!;
  const selectedProjects = COSMOS_PROJECTS.filter((p) => selectedBody.bodies.includes(p.body));
  const selectedSummary = summaryFor(selectedBody.bodies);

  const angleOf = (b: OrreryBody) => (b.period > 0 ? b.phase + (tick / b.period) * 360 : b.phase);
  const posOf = (b: OrreryBody) => {
    const a = (angleOf(b) * Math.PI) / 180;
    return { left: 50 + (b.orbit / 2) * Math.cos(a), top: 50 + (b.orbit / 2) * Math.sin(a) };
  };
  const earth = BODIES.find((b) => b.id === 'earth')!;
  const earthPos = posOf(earth);

  const ring = (s: BodySummary) =>
    s.done > 0
      ? 'outline outline-2 outline-offset-2 outline-success/80'
      : s.building > 0
        ? 'outline outline-2 outline-offset-2 outline-info/80'
        : '';

  /** A lit ball: its surface turning, and the shade on the side away from the sun. */
  const disc = (b: OrreryBody, s: BodySummary) => {
    const size = `calc(var(--u) * ${b.size})`;
    if (b.id === 'sun') return <span className={css.sun} style={{ width: size, height: size }} />;
    const a = (angleOf(b.id === 'moon' ? earth : b) * Math.PI) / 180;
    const texture = b.id === 'earth' ? home : b.texture;
    return (
      <span
        className={cn(
          css.world,
          ring(s),
          selected === b.id &&
            'shadow-[0_0_0_3px_rgba(255,217,143,0.95),0_0_26px_4px_rgba(255,205,120,0.5)]',
        )}
        style={{ width: size, height: size }}
      >
        {texture ? (
          <span
            className={css.surface}
            style={{ backgroundImage: `url(${texture})`, animationDuration: `${20 + b.size}s` }}
          />
        ) : (
          <span className={css.rock} />
        )}
        <span
          className={css.shade}
          style={
            {
              '--x': `${50 - Math.cos(a) * 34}%`,
              '--y': `${46 - Math.sin(a) * 24}%`,
            } as CSSProperties
          }
        />
      </span>
    );
  };

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#03050d]" data-testid="system-view">
      <Heavens />
      <div
        className={cn(
          css.stage,
          'absolute inset-x-4 bottom-72 top-36 grid place-items-center lg:bottom-72 lg:left-[29rem] lg:right-[21.5rem] lg:top-32',
        )}
      >
        <div className={css.board}>
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            fill="none"
          >
            {/* The instrument's rim, graduated like an astrolabe. */}
            <g stroke="#e6bd72" vectorEffect="non-scaling-stroke">
              <circle
                cx="50"
                cy="50"
                r="50.500"
                strokeOpacity="0.4"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx="50"
                cy="50"
                r="51.600"
                strokeOpacity="0.55"
                strokeWidth="7"
                strokeDasharray="1 9"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx="50"
                cy="50"
                r="52.700"
                strokeOpacity="0.25"
                vectorEffect="non-scaling-stroke"
              />
            </g>
            <path
              d={ROCKS.join('')}
              stroke="#c9b79c"
              strokeOpacity="0.75"
              strokeWidth="2"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {BODIES.filter((b) => b.orbit > 0 && b.id !== 'belt').map((b) => {
              const r = b.orbit / 2;
              const now = selected === b.id;
              return (
                <g key={b.id}>
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    stroke="#e6bd72"
                    strokeOpacity={now ? 0.55 : 0.2}
                    vectorEffect="non-scaling-stroke"
                  />
                  <g className={css.wake} style={{ transform: `rotate(${angleOf(b)}deg)` }}>
                    {Array.from({ length: WAKE }, (_, i) => {
                      const from = (-i * 5 * Math.PI) / 180;
                      const to = (-(i + 1) * 5 * Math.PI) / 180;
                      return (
                        <path
                          key={i}
                          d={`M${50 + Math.cos(from) * r} ${50 + Math.sin(from) * r}A${r} ${r} 0 0 0 ${50 + Math.cos(to) * r} ${50 + Math.sin(to) * r}`}
                          stroke="#ffd98f"
                          strokeOpacity={0.75 * (1 - i / WAKE) ** 1.6}
                          strokeWidth="2"
                          vectorEffect="non-scaling-stroke"
                        />
                      );
                    })}
                  </g>
                </g>
              );
            })}
          </svg>

          {BODIES.map((b) => {
            const s = summaryFor(b.bodies);
            const pos = posOf(b);
            const name = tCosmos(`bodies.${b.id}`);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelected(b.id)}
                aria-pressed={selected === b.id}
                aria-label={name}
                data-testid={`system-body-${b.id}`}
                className="group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-full transition-[left,top] duration-1000 ease-linear focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none"
                style={{ left: `${pos.left}%`, top: `${pos.top}%`, zIndex: Math.round(pos.top) }}
              >
                <span className="relative">
                  {disc(b, s)}
                  {b.id === 'saturn' ? <span aria-hidden className={css.rings} /> : null}
                </span>
                <span
                  className={cn(
                    'absolute top-full z-10 mt-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[14px] font-semibold',
                    selected === b.id
                      ? 'bg-[linear-gradient(180deg,#ffe3a6,#dba650)] text-[#211603]'
                      : 'text-white/85 [text-shadow:0_1px_4px_#000,0_0_10px_#000] group-hover:text-white',
                  )}
                >
                  {name}
                </span>
              </button>
            );
          })}

          {/* The Moon, parked just off Earth. */}
          <button
            type="button"
            onClick={() => setSelected('moon')}
            aria-pressed={selected === 'moon'}
            aria-label={tCosmos('bodies.moon')}
            data-testid="system-body-moon"
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left,top] duration-1000 ease-linear focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none"
            style={{
              left: `calc(${earthPos.left}% + var(--u) * 32)`,
              top: `calc(${earthPos.top}% - var(--u) * 18)`,
              zIndex: Math.round(earthPos.top) + 1,
            }}
          >
            {disc(all.find((b) => b.id === 'moon')!, summaryFor(['moon']))}
          </button>
        </div>
      </div>

      {/* Proxima — the destination beyond the frame. */}
      <button
        type="button"
        onClick={() => setSelected('centauri')}
        aria-pressed={selected === 'centauri'}
        data-testid="system-body-centauri"
        className={cn(
          'absolute right-6 top-24 flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium backdrop-blur-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent lg:right-[22rem]',
          selected === 'centauri'
            ? 'border-accent bg-accent/15 text-accent'
            : 'border-accent/20 bg-black/40 text-white/75 hover:text-white',
        )}
      >
        <span className="h-2 w-2 rounded-full bg-[#ffb48a] shadow-[0_0_10px_3px_rgba(255,150,100,0.7)]" />
        {tCosmos('bodies.centauri')} · 4,2 al
      </button>

      {/* Selected world card */}
      <section
        aria-live="polite"
        className="glass-panel absolute bottom-[5.75rem] z-10 w-[min(30rem,calc(100%-2rem))] lg:max-w-[var(--stage-width,30rem)] -translate-x-1/2 rounded-2xl p-4 lg:bottom-[7rem]"
        style={{ left: 'var(--stage-center, 50%)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[14px] font-semibold text-fg-muted">{t('system.title')}</p>
            <h3 className="font-display font-normal [font-size-adjust:none] text-[21px] leading-tight text-fg">
              {tCosmos(`bodies.${selectedBody.id}`)}
            </h3>
            <p className="text-[13px] text-fg-muted">
              {selectedSummary.total === 0
                ? tCosmos('bodyStatus.noProjects')
                : selectedSummary.done === 0 && selectedSummary.building === 0
                  ? tCosmos('bodyStatus.untouched')
                  : tCosmos('bodyStatus.settled', {
                      done: selectedSummary.done,
                      total: selectedSummary.total,
                    })}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            {selectedBody.view ? (
              <button
                type="button"
                onClick={() => setMapView(selectedBody.view!)}
                className="rounded-lg border border-accent/20 px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:border-accent/60 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              >
                {t('system.open')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setSelectedPanel('cosmos')}
              className="rounded-lg bg-[linear-gradient(180deg,#ffe3a6,#dba650)] px-3 py-1.5 text-xs font-bold text-[#211603] transition-[filter] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {t('system.projects')}
            </button>
          </div>
        </div>
        {selectedProjects.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {selectedProjects.map((p) => {
              const st = statusById.get(p.id)?.status ?? 'locked';
              return (
                <li
                  key={p.id}
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[13px]',
                    st === 'done' && 'border-success/40 bg-success/10 text-success',
                    st === 'building' && 'border-info/40 bg-info/10 text-info',
                    st === 'available' && 'border-accent/40 text-accent',
                    st === 'locked' && 'border-accent/20 text-fg-faint',
                  )}
                >
                  {tCosmos(`projects.${p.id}.name`)}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-fg-faint">{t('system.hint')}</p>
        )}
      </section>
    </div>
  );
}
