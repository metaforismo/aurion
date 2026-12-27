'use client';

// The instruments round the planet: stores along the top, the great dial of
// time at the bottom, goals and warnings to the left.

import {
  CHAPTERS,
  WEEKS,
  goals,
  storeLimit,
  troubles,
  type LogEntry,
  type StockId,
  type World,
} from '@aurion/engine/genesis';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Coins,
  Crosshair,
  Landmark,
  Layers,
  Menu,
  Orbit,
  Pause,
  Play,
  Rocket,
  ScrollText,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
} from '../icons';
import { useTranslations } from 'next-intl';
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { cn } from '../../lib/cn';
import { LENSES, PAGES, useWorld, type LensId, type PageId } from '../../lib/world/store';
import { useAudioOptional, useSfx } from '../Audio';
import { Bar, IconAct, RES_ICON, useNumbers, type ResId } from './kit';
import css from '../ui/astrolabe.module.css';

export const PAGE_ICON = {
  science: Sparkles,
  council: Landmark,
  powers: Swords,
  treasury: Coins,
  sky: Rocket,
  log: ScrollText,
} as const;

// ---------------------------------------------------------------------------
// Stores
// ---------------------------------------------------------------------------

type Tone = 'good' | 'bad' | 'dim';
const INK: Record<Tone, string> = {
  good: 'var(--good)',
  bad: 'var(--bad)',
  dim: 'var(--paper-faint)',
};
/** What a store shows when it is pointed at. */
interface Reading {
  id: ResId;
  rows: { name: string; value: string; tone?: Tone }[];
}

/** An icon set in a ring that fills with what it measures. */
function Gauge({ id, fill, tone }: { id: ResId; fill?: number; tone?: Tone }) {
  const Icon = RES_ICON[id];
  const r = 16;
  const round = Math.PI * 2 * r;
  const v = Math.max(0, Math.min(1, fill ?? 0));
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center">
      <svg viewBox="0 0 36 36" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="18" cy="18" r={r} fill="rgba(6,9,18,.55)" stroke="#e6bd72" strokeOpacity=".2" />
        {fill !== undefined ? (
          <circle
            cx="18"
            cy="18"
            r={r}
            fill="none"
            stroke={tone === 'bad' ? 'var(--bad)' : 'var(--lamp)'}
            strokeWidth="2.2"
            strokeDasharray={`${v * round} ${round}`}
            className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
          />
        ) : null}
      </svg>
      <Icon
        aria-hidden
        className="relative h-[19px] w-[19px] text-[color:var(--brass)] transition-colors group-hover:text-[color:var(--lamp)]"
      />
    </span>
  );
}

function Store({
  value,
  note,
  tone,
  fill,
  detail,
  reading,
  onOpen,
  onPoint,
}: {
  value: string;
  note?: string;
  tone?: Tone;
  fill?: number;
  detail: string;
  reading: Reading;
  onOpen?: () => void;
  onPoint: (reading: Reading | null, el?: HTMLElement) => void;
}) {
  const t = useTranslations('world.hud');
  const { id } = reading;
  return (
    <button
      type="button"
      aria-label={`${t(id as 'coins')}: ${value}. ${detail}`}
      onClick={onOpen}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onPoint(reading, e.currentTarget)}
      onPointerLeave={() => onPoint(null)}
      onFocus={(e) =>
        e.currentTarget.matches(':focus-visible') && onPoint(reading, e.currentTarget)
      }
      onBlur={() => onPoint(null)}
      data-testid={`store-${id}`}
      className="group flex h-[54px] shrink-0 items-center gap-2 px-2 transition-colors first:pl-3 last:pr-4 hover:bg-[linear-gradient(180deg,rgba(230,189,114,0.18),transparent)]"
    >
      <Gauge id={id} fill={fill} tone={tone} />
      <span className="min-w-[34px] text-left leading-none">
        <span className="block font-mono text-[17px] font-bold">{value}</span>
        {note ? (
          <span
            className="mt-[3px] block font-mono text-[14px] font-medium"
            style={{ color: INK[tone ?? 'dim'] }}
          >
            {note}
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function Ribbon({ world }: { world: World }) {
  const t = useTranslations('world.hud');
  const { short, delta, percent } = useNumbers();
  const set = useWorld((s) => s.set);
  const frame = useRef<HTMLDivElement | null>(null);
  const [tip, setTip] = useState<{ id: ResId; x: number } | null>(null);
  const n = world.nations[0]!;
  const f = n.flow;
  const lean = (d: number): Tone => (d < -0.05 ? 'bad' : d > 0.05 ? 'good' : 'dim');
  const point = (r: Reading | null, el?: HTMLElement) => {
    if (!r || !el || !frame.current) return setTip(null);
    const box = el.getBoundingClientRect();
    setTip({ id: r.id, x: box.left + box.width / 2 - frame.current.getBoundingClientRect().left });
  };
  const weekly = (d: number) => ({ name: t('weekly'), value: delta(d), tone: lean(d) });
  const flow = (id: 'power' | 'water', have: number, need: number) => ({
    value: `${short(need)}/${short(have)}`,
    note: delta(have - need),
    tone: (have < need ? 'bad' : 'good') as Tone,
    fill: have > 0 ? need / have : need > 0 ? 1 : 0,
    detail: t('usedOf', { used: short(need), total: short(have) }),
    onOpen: () => set({ page: 'treasury' }),
    reading: {
      id,
      rows: [
        { name: t('made'), value: short(have) },
        { name: t('needed'), value: short(need) },
      ],
    },
  });
  const groups: Omit<Parameters<typeof Store>[0], 'onPoint'>[][] = [
    [
      {
        value: short(n.coins),
        note: delta(f.coins),
        tone: f.coins < 0 ? 'bad' : 'good',
        detail: t('perWeek', { n: delta(f.coins) }),
        onOpen: () => set({ page: 'treasury' }),
        reading: { id: 'coins', rows: [weekly(f.coins)] },
      },
      ...(['food', 'materials', 'goods', 'ore'] as const).map((id: StockId) => {
        const limit = storeLimit(world, n, id);
        return {
          value: short(n.stocks[id]),
          note: delta(f[id]),
          tone: lean(f[id]),
          fill: n.stocks[id] / limit,
          detail: t('storeOf', { now: short(n.stocks[id]), limit: short(limit) }),
          onOpen: () => set({ page: 'treasury' }),
          reading: {
            id,
            rows: [
              { name: t('stock'), value: `${short(n.stocks[id])}/${short(limit)}` },
              weekly(f[id]),
            ],
          },
        };
      }),
    ],
    [
      flow('power', f.power, f.powerNeed),
      flow('water', f.water, f.waterNeed),
      {
        value: short(f.knowledge),
        detail: t('perWeek', { n: delta(f.knowledge) }),
        onOpen: () => set({ page: 'science' }),
        reading: { id: 'knowledge', rows: [weekly(f.knowledge)] },
      },
    ],
    [
      {
        value: t('thousand', { n: Math.round(f.pop) }),
        fill: f.homes > 0 ? f.pop / f.homes : 0,
        detail: `${short(f.pop)}/${short(f.homes)}`,
        reading: {
          id: 'people',
          rows: [{ name: t('housed'), value: `${short(f.pop)}/${short(f.homes)}` }],
        },
      },
      {
        value: percent(f.morale),
        fill: f.morale,
        tone: f.morale < 0.4 ? 'bad' : undefined,
        detail: t('morale'),
        onOpen: () => set({ page: 'council' }),
        reading: { id: 'morale', rows: [] },
      },
    ],
  ];
  // Looked up again each week, so that an open reading stays true.
  const told = tip && groups.flat().find((s) => s.reading.id === tip.id)?.reading;
  return (
    <div ref={frame} className="pointer-events-auto relative max-w-full">
      <div className={css.plate}>
        <div
          role="group"
          aria-label={t('resources')}
          className={cn(css.noscroll, 'flex max-w-full items-center overflow-x-auto')}
        >
          {groups.map((g, i) => (
            <Fragment key={i}>
              {i > 0 ? (
                <span
                  aria-hidden
                  className="mx-1 h-8 w-px shrink-0 bg-[linear-gradient(180deg,transparent,rgba(230,189,114,0.5),transparent)]"
                />
              ) : null}
              {g.map((s) => (
                <Store key={s.reading.id} {...s} onPoint={point} />
              ))}
            </Fragment>
          ))}
        </div>
      </div>
      {told && tip ? (
        <div
          aria-hidden
          className="pointer-events-none absolute top-[calc(100%+8px)] z-30"
          style={{ left: tip.x }}
        >
          <div
            className={cn(css.plate, css.fade, '-translate-x-1/2 px-4 py-3 !duration-150')}
            style={{ animationDuration: '140ms' }}
          >
            <p className={cn(css.display, 'whitespace-nowrap text-[19px] leading-none')}>
              {t(told.id as 'coins')}
            </p>
            {told.rows.length ? (
              <dl className="mt-2 min-w-[168px]">
                {told.rows.map((r) => (
                  <div key={r.name} className="flex justify-between gap-6 whitespace-nowrap py-0.5">
                    <dt className="text-[16px] text-[color:var(--paper-dim)]">{r.name}</dt>
                    <dd
                      className="font-mono text-[16px] font-bold"
                      style={r.tone ? { color: INK[r.tone] } : undefined}
                    >
                      {r.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The dial
// ---------------------------------------------------------------------------

const SEASONS = [
  { id: 'spring', color: '#e79ab8' },
  { id: 'summer', color: '#f2c65e' },
  { id: 'autumn', color: '#dc7b42' },
  { id: 'winter', color: '#a9cde8' },
] as const;

const polar = (r: number, turn: number): [number, number] => {
  const a = turn * Math.PI * 2 - Math.PI / 2;
  return [80 + Math.cos(a) * r, 80 + Math.sin(a) * r];
};
const arcPath = (r: number, from: number, to: number) => {
  const [x0, y0] = polar(r, from);
  const [x1, y1] = polar(r, to);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

export function Dial({ world }: { world: World }) {
  const t = useTranslations('world.hud');
  const speed = useWorld((s) => s.speed);
  const setSpeed = useWorld((s) => s.setSpeed);
  const toggle = useWorld((s) => s.togglePause);
  const sfx = useSfx();
  const week = world.tick % WEEKS;
  const turn = week / WEEKS;
  const season = SEASONS[Math.floor(turn * 4)]!;
  const light = Math.max(0, Math.min(1, (world.nations[0]!.light - 0.3) / 0.7));
  const [hx, hy] = polar(67, turn);
  return (
    <div className="pointer-events-auto flex items-end gap-1">
      <div className="relative h-[132px] w-[132px] sm:h-[156px] sm:w-[156px]">
        <svg
          viewBox="0 0 160 160"
          aria-hidden
          className="absolute inset-0 h-full w-full drop-shadow-[0_10px_26px_rgba(0,0,0,0.6)]"
        >
          <defs>
            <radialGradient id="dial-ink" cx="50%" cy="38%">
              <stop offset="0%" stopColor="#1b2747" />
              <stop offset="100%" stopColor="#080c18" />
            </radialGradient>
            <linearGradient id="dial-rim" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="#fff0c8" />
              <stop offset="45%" stopColor="#b98a3f" />
              <stop offset="70%" stopColor="#6e4f22" />
              <stop offset="100%" stopColor="#dcb067" />
            </linearGradient>
          </defs>
          <circle
            cx="80"
            cy="80"
            r="78"
            fill="url(#dial-ink)"
            stroke="#e6bd72"
            strokeOpacity="0.55"
          />
          <circle cx="80" cy="80" r="76" fill="none" stroke="url(#dial-rim)" strokeWidth="3.4" />
          <circle cx="80" cy="80" r="72.5" fill="none" stroke="#e6bd72" strokeOpacity="0.3" />
          <circle cx="80" cy="80" r="44" fill="none" stroke="#e6bd72" strokeOpacity="0.2" />
          {[0, 1, 2, 3].map((i) => {
            const [x, y] = polar(67, i / 4);
            return (
              <path
                key={i}
                d="M0 -5.5L3.4 0L0 5.5L-3.4 0Z"
                transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${i * 90})`}
                fill="#e6bd72"
              />
            );
          })}
          {SEASONS.map((s, i) => (
            <path
              key={s.id}
              d={arcPath(67, i / 4 + 0.008, (i + 1) / 4 - 0.008)}
              fill="none"
              stroke={s.color}
              strokeWidth="4"
              strokeOpacity={s.id === season.id ? 1 : 0.32}
            />
          ))}
          {Array.from({ length: WEEKS }, (_, i) => {
            const [a, b] = polar(61, i / WEEKS);
            const [c, d] = polar(i % 4 === 0 ? 56 : 59, i / WEEKS);
            return (
              <line
                key={i}
                x1={a.toFixed(2)}
                y1={b.toFixed(2)}
                x2={c.toFixed(2)}
                y2={d.toFixed(2)}
                stroke="#f4ecdc"
                strokeOpacity={i <= week ? 0.75 : 0.22}
              />
            );
          })}
          {/* The light of the nation, filling the inner ring. */}
          <circle
            cx="80"
            cy="80"
            r="50"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.09"
            strokeWidth="3.5"
          />
          {light > 0.004 ? (
            <path
              d={arcPath(50, 0, Math.min(0.9999, light))}
              fill="none"
              stroke="#ffd98f"
              strokeWidth="3.5"
              strokeLinecap="round"
              style={{ filter: 'drop-shadow(0 0 4px rgba(255,217,143,.9))' }}
            />
          ) : null}
          <line
            x1={polar(45, turn)[0].toFixed(2)}
            y1={polar(45, turn)[1].toFixed(2)}
            x2={hx.toFixed(2)}
            y2={hy.toFixed(2)}
            stroke="#e6bd72"
            strokeOpacity="0.8"
            strokeWidth="1.6"
          />
          <circle
            cx={hx.toFixed(2)}
            cy={hy.toFixed(2)}
            r="5"
            fill="#fff3d2"
            stroke="#080c18"
            strokeWidth="1.5"
          />
        </svg>
        <button
          type="button"
          onClick={() => {
            sfx(speed === 0 ? 'sfx.resume' : 'sfx.pause');
            toggle();
          }}
          aria-label={speed === 0 ? t('play') : t('pause')}
          data-testid="dial-play"
          className="absolute inset-[23%] flex flex-col items-center justify-center rounded-full text-center transition-colors hover:bg-white/[0.06]"
        >
          <span
            className={cn(css.display, 'text-[19px] leading-none sm:text-[19px]')}
            data-testid="dial-year"
          >
            {t('year', { n: Math.floor(world.tick / WEEKS) + 1 })}
          </span>
          <span className="mt-1 text-[14px] font-bold leading-none" style={{ color: season.color }}>
            {t(season.id)}
          </span>
          {speed === 0 ? (
            <Play
              aria-hidden
              className="mt-1.5 h-4 w-4 fill-[color:var(--lamp)] text-[color:var(--lamp)]"
            />
          ) : (
            <Pause aria-hidden className="mt-1.5 h-4 w-4 text-[color:var(--paper-dim)]" />
          )}
        </button>
      </div>
      <div
        className={cn(css.plate, css.slip, 'mb-2 flex flex-col')}
        role="group"
        aria-label={t('speed', { n: speed })}
      >
        {([3, 2, 1] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            aria-label={t('speed', { n: s })}
            title={t('speed', { n: s })}
            onClick={() => {
              sfx('sfx.tick');
              setSpeed(s);
            }}
            className={cn(css.icon, '!h-8 !w-8')}
          >
            <span aria-hidden className="flex -space-x-1">
              {Array.from({ length: s }, (_, i) => (
                <Play key={i} className="h-2.5 w-2.5 fill-current" />
              ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pages and lenses
// ---------------------------------------------------------------------------

export function PageDock() {
  const t = useTranslations('world');
  const page = useWorld((s) => s.page);
  const set = useWorld((s) => s.set);
  const sfx = useSfx();
  return (
    <nav aria-label={t('hud.pages')} className={cn(css.plate, 'pointer-events-auto flex')}>
      {PAGES.map((id, i) => {
        const Icon = PAGE_ICON[id as PageId];
        return (
          <button
            key={id}
            type="button"
            aria-current={page === id ? 'page' : undefined}
            title={`${t(`page.${id}`)} · ${i + 1}`}
            data-testid={`page-${id}`}
            onClick={() => {
              sfx('sfx.panel-open');
              set({ page: page === id ? null : id });
            }}
            className={cn(
              css.icon,
              '!h-[62px] !w-auto min-w-[46px] px-1.5 first:rounded-l-[9px] last:rounded-r-[9px] sm:min-w-[78px]',
            )}
          >
            <span className="flex flex-col items-center gap-1">
              <Icon aria-hidden className="h-[25px] w-[25px]" strokeWidth={1.4} />
              <span className="sr-only text-[14px] font-medium leading-none sm:not-sr-only">
                {t(`page.${id}`)}
              </span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

const LENS_TINT: Record<LensId, string> = {
  none: '#8fbf6a',
  light: '#ffd98f',
  water: '#7fc86a',
  riches: '#e08a5a',
  wind: '#8fd0d6',
  ways: '#3fd0a0',
  powers: '#c65a6a',
};

export function LensDock({ home }: { home: number }) {
  const t = useTranslations('world');
  const lens = useWorld((s) => s.lens);
  const set = useWorld((s) => s.set);
  const fly = useWorld((s) => s.fly);
  const [open, setOpen] = useState(false);
  const sfx = useSfx();
  return (
    <div className="pointer-events-auto relative flex">
      {open ? (
        <div
          className={cn(
            css.plate,
            css.rise,
            'absolute bottom-[calc(100%+8px)] left-0 z-10 w-52 p-1.5',
          )}
          role="group"
          aria-label={t('hud.lens')}
        >
          {LENSES.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={lens === id}
              data-testid={`lens-${id}`}
              onClick={() => {
                sfx('sfx.tab');
                set({ lens: id });
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-[16px] transition-colors hover:bg-white/[0.07]',
                lens === id && 'bg-[rgba(230,189,114,0.16)]',
              )}
            >
              <span
                aria-hidden
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: LENS_TINT[id] }}
              />
              {t(`lens.${id}`)}
            </button>
          ))}
        </div>
      ) : null}
      <div className={cn(css.plate, 'flex')}>
        <IconAct
          icon={Layers}
          label={t('hud.lens')}
          aria-expanded={open}
          aria-pressed={lens !== 'none'}
          onClick={() => setOpen((v) => !v)}
          className="!h-[62px] !w-[50px]"
          data-testid="lens-toggle"
        />
        <IconAct
          icon={Crosshair}
          label={t('hud.home')}
          onClick={() => fly(home, 40)}
          className="!h-[62px] !w-[50px]"
        />
        <IconAct
          icon={Orbit}
          label={t('hud.orbit')}
          onClick={() => fly(home, 235)}
          className="!hidden !h-[62px] !w-[50px] sm:!grid"
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Goals and warnings
// ---------------------------------------------------------------------------

export function Goals({ world }: { world: World }) {
  const t = useTranslations('world');
  const planet = useWorld((s) => s.planet)!;
  const [open, setOpen] = useState(true);
  const { short } = useNumbers();
  const chapter = CHAPTERS[world.story.chapter];
  if (world.mode !== 'story' || !chapter) return null;
  const list = goals(world, planet);
  const done = list.filter((g) => g.now >= g.target).length;
  return (
    <section
      className={cn(css.plate, 'pointer-events-auto w-[min(290px,calc(100vw-24px))] px-4 py-3')}
      aria-label={t('hud.goals')}
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={open}
        aria-label={open ? t('hud.hideGoals') : t('hud.showGoals')}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="min-w-0">
          <span className={cn(css.caps, 'block')}>
            {t('hud.chapter', { n: world.story.chapter + 1 })}
          </span>
          <span
            className={cn(css.display, 'block truncate text-[19px] leading-snug')}
            data-testid="chapter-name"
          >
            {t(`chapter.${chapter.id}.name`)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[14px] text-[color:var(--paper-dim)]">
          {done}/{list.length}
          {open ? (
            <ChevronUp aria-hidden className="h-4 w-4" />
          ) : (
            <ChevronDown aria-hidden className="h-4 w-4" />
          )}
        </span>
      </button>
      {open ? (
        <ul className="mt-2.5 space-y-2.5">
          {list.map((g) => {
            const ok = g.now >= g.target;
            return (
              <li
                key={g.id}
                className={cn('text-[15px] leading-snug', ok && 'text-[color:var(--paper-faint)]')}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn(ok && 'line-through decoration-[color:var(--brass)]')}>
                    {t(`goal.${g.id}`)}
                  </span>
                  <span className="font-mono text-[14px] tabular-nums">
                    {ok ? '✓' : `${short(g.now)}/${short(g.target)}`}
                  </span>
                </span>
                {!ok && g.target > 1 ? (
                  <div className="mt-1">
                    <Bar value={g.now / g.target} tone="brass" />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

const TROUBLE_PAGE: Partial<Record<string, PageId>> = {
  debt: 'treasury',
  losses: 'treasury',
  idle: 'science',
};

export function Advisor({ world }: { world: World }) {
  const t = useTranslations('world');
  const set = useWorld((s) => s.set);
  const select = useWorld((s) => s.select);
  const fly = useWorld((s) => s.fly);
  const list = useMemo(() => troubles(world).slice(0, 3), [world]);
  if (list.length === 0) return null;
  return (
    <ul
      className="pointer-events-auto flex flex-col items-start gap-1.5"
      aria-label={t('hud.advisor')}
    >
      {list.map((x) => (
        <li key={x.id}>
          <button
            type="button"
            onClick={() => {
              const page = TROUBLE_PAGE[x.id];
              if (page) set({ page });
              else if (x.cell !== undefined) {
                select(x.cell);
                fly(x.cell);
              } else {
                select(world.nations[0]!.capital);
                fly(world.nations[0]!.capital);
              }
            }}
            className={cn(css.plate, css.slip, 'flex items-center gap-2 px-3 py-1.5 text-[15px] ')}
          >
            <AlertTriangle aria-hidden className="h-3.5 w-3.5 text-[color:var(--warn)]" />
            {t(`trouble.${x.id}`)}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// News
// ---------------------------------------------------------------------------

/** One line of the chronicle, in words. */
export function useTelling() {
  const t = useTranslations('world');
  return (world: World, e: LogEntry): string => {
    const place = world.districts.find((d) => d.cell === e.cell)?.name ?? t('event.wilds');
    const nation =
      e.nation !== undefined ? t(`nation.${world.nations[e.nation]?.key ?? 'aurion'}`) : '';
    switch (e.kind) {
      case 'discovery':
        return t('event.discovery', { what: t(`tech.${e.ref}.name`) });
      case 'law':
      case 'lawFailed':
        return t(`event.${e.kind}`, { what: t(`law.${e.ref}.name`) });
      case 'hazard':
        return t('event.hazard', { what: t(`hazard.${e.ref}`), place });
      case 'chapter':
        return t('event.chapter', { what: t(`chapter.${e.ref}.name`) });
      case 'pact':
        return t('event.pact', { nation, what: t(`powers.pact.${e.ref}`) });
      case 'raid':
        return t(e.ref === 'held' ? 'event.raidHeld' : 'event.raidHit', { nation, place });
      case 'orbit':
        return t('event.orbit', { what: t(`sky.${e.ref}.name`) });
      case 'spy':
        return t(e.ref?.endsWith('ok') ? 'event.spyOk' : 'event.spyNo', { nation });
      case 'left':
      case 'joined':
        return t(`event.${e.kind}`, { place, nation });
      case 'founded':
      case 'built':
      case 'enlarged':
      case 'linked':
      case 'healed':
        return t(`event.${e.kind}`, { place });
      default:
        return t('event.ruin');
    }
  };
}

const GRAVE = new Set<LogEntry['kind']>(['hazard', 'left', 'lawFailed']);

export function Toasts({ world }: { world: World }) {
  const toasts = useWorld((s) => s.toasts);
  const dismiss = useWorld((s) => s.dismissToast);
  const fly = useWorld((s) => s.fly);
  const t = useTranslations('world.hud');
  const tell = useTelling();
  const first = toasts[0]?.id;
  useEffect(() => {
    if (first === undefined) return;
    const timer = setTimeout(() => dismiss(first), 5200);
    return () => clearTimeout(timer);
  }, [first, dismiss]);
  return (
    <div aria-live="polite" className="pointer-events-none flex flex-col items-center gap-1.5">
      {toasts.map(({ id, entry }) => {
        const bad =
          GRAVE.has(entry.kind) ||
          (entry.kind === 'raid' && entry.ref === 'hit') ||
          entry.ref?.endsWith('.no');
        return (
          <div
            key={id}
            className={cn(
              css.plate,
              css.slip,
              css.rise,
              'pointer-events-auto flex max-w-[92vw] items-center gap-1 pl-3.5 text-[15px]',
            )}
            style={{ borderColor: bad ? 'rgba(255,141,120,.6)' : undefined } as CSSProperties}
          >
            <button
              type="button"
              disabled={entry.cell === undefined}
              onClick={() => entry.cell !== undefined && fly(entry.cell, 40)}
              className="py-2 text-left enabled:hover:text-[color:var(--lamp)]"
            >
              {tell(world, entry)}
            </button>
            <IconAct
              icon={X}
              label={t('close')}
              onClick={() => dismiss(id)}
              className="!h-8 !w-8"
            />
          </div>
        );
      })}
    </div>
  );
}

export function CornerButtons() {
  const t = useTranslations('world.hud');
  const set = useWorld((s) => s.set);
  const audio = useAudioOptional();
  const muted = audio ? audio.mutes.music && audio.mutes.sfx : true;
  return (
    <div className={cn(css.plate, 'pointer-events-auto flex')}>
      {audio ? (
        <IconAct
          icon={muted ? VolumeX : Volume2}
          label={muted ? t('soundOn') : t('soundOff')}
          onClick={() => {
            audio.setCategoryMuted('music', !muted);
            audio.setCategoryMuted('sfx', !muted);
          }}
          className="!hidden !h-[54px] !w-[50px] sm:!grid"
        />
      ) : null}
      <IconAct
        icon={Menu}
        label={t('menu')}
        onClick={() => set({ menu: true })}
        className="!h-[54px] !w-[50px]"
        data-testid="world-menu"
      />
    </div>
  );
}
