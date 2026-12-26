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
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';

import { cn } from '../../lib/cn';
import { LENSES, PAGES, useWorld, type LensId, type PageId } from '../../lib/world/store';
import { useAudioOptional, useSfx } from '../Audio';
import { Bar, IconAct, RES_ICON, useNumbers, type ResId } from './kit';
import css from './world.module.css';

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

function Store({
  id,
  value,
  note,
  noteTone,
  detail,
  onOpen,
}: {
  id: ResId;
  value: string;
  note?: string;
  noteTone?: 'good' | 'bad' | 'dim';
  detail: string;
  onOpen?: () => void;
}) {
  const t = useTranslations('world.hud');
  const Icon = RES_ICON[id];
  return (
    <button
      type="button"
      title={`${t(id as 'coins')} — ${detail}`}
      aria-label={`${t(id as 'coins')}: ${value}. ${detail}`}
      onClick={onOpen}
      data-testid={`store-${id}`}
      className="group flex h-12 shrink-0 items-center gap-2 px-2.5 transition-colors hover:bg-[rgba(230,189,114,0.1)] sm:px-3"
    >
      <Icon aria-hidden className="h-[18px] w-[18px] text-[color:var(--brass)]" strokeWidth={1.8} />
      <span className="text-left leading-tight">
        <span className="block font-mono text-[14px] font-semibold tabular-nums">{value}</span>
        {note ? (
          <span
            className="block font-mono text-[11px] tabular-nums"
            style={{
              color:
                noteTone === 'good'
                  ? 'var(--good)'
                  : noteTone === 'bad'
                    ? 'var(--bad)'
                    : 'var(--paper-faint)',
            }}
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
  const { short, delta } = useNumbers();
  const set = useWorld((s) => s.set);
  const n = world.nations[0]!;
  const f = n.flow;
  const stock = (id: StockId) => {
    const d = f[id];
    return (
      <Store
        key={id}
        id={id}
        value={short(n.stocks[id])}
        note={delta(d)}
        noteTone={d < -0.05 ? 'bad' : d > 0.05 ? 'good' : 'dim'}
        detail={t('storeOf', { now: short(n.stocks[id]), limit: short(storeLimit(world, n, id)) })}
        onOpen={() => set({ page: 'treasury' })}
      />
    );
  };
  const flow = (id: 'power' | 'water', have: number, need: number) => (
    <Store
      id={id}
      value={`${short(need)}/${short(have)}`}
      note={delta(have - need)}
      noteTone={have < need ? 'bad' : 'good'}
      detail={t('usedOf', { used: short(need), total: short(have) })}
      onOpen={() => set({ page: 'treasury' })}
    />
  );
  return (
    <div
      role="group"
      aria-label={t('resources')}
      className={cn(
        css.plate,
        css.noscroll,
        'pointer-events-auto flex max-w-full items-center overflow-x-auto',
      )}
    >
      <Store
        id="coins"
        value={short(n.coins)}
        note={delta(f.coins)}
        noteTone={f.coins < 0 ? 'bad' : 'good'}
        detail={t('perWeek', { n: delta(f.coins) })}
        onOpen={() => set({ page: 'treasury' })}
      />
      {(['food', 'materials', 'goods', 'ore'] as const).map(stock)}
      <span aria-hidden className="h-7 w-px shrink-0 bg-[rgba(230,189,114,0.25)]" />
      {flow('power', f.power, f.powerNeed)}
      {flow('water', f.water, f.waterNeed)}
      <Store
        id="knowledge"
        value={short(f.knowledge)}
        detail={t('perWeek', { n: delta(f.knowledge) })}
        onOpen={() => set({ page: 'science' })}
      />
      <span aria-hidden className="h-7 w-px shrink-0 bg-[rgba(230,189,114,0.25)]" />
      <Store
        id="people"
        value={t('thousand', { n: Math.round(f.pop) })}
        detail={`${short(f.pop)}/${short(f.homes)}`}
      />
      <Store
        id="morale"
        value={`${Math.round(f.morale * 100)}%`}
        detail={t('morale')}
        onOpen={() => set({ page: 'council' })}
      />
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
          </defs>
          <circle
            cx="80"
            cy="80"
            r="78"
            fill="url(#dial-ink)"
            stroke="#e6bd72"
            strokeOpacity="0.55"
          />
          <circle cx="80" cy="80" r="74" fill="none" stroke="#e6bd72" strokeOpacity="0.16" />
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
            x1="80"
            y1="80"
            x2={hx.toFixed(2)}
            y2={hy.toFixed(2)}
            stroke="#e6bd72"
            strokeOpacity="0.35"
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
          className="absolute inset-[21%] flex flex-col items-center justify-center rounded-full text-center transition-colors hover:bg-white/[0.06]"
        >
          <span
            className={cn(css.display, 'text-[17px] leading-none sm:text-[19px]')}
            data-testid="dial-year"
          >
            {t('year', { n: Math.floor(world.tick / WEEKS) + 1 })}
          </span>
          <span className="mt-1 text-[11px] leading-none" style={{ color: season.color }}>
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
        className={cn(css.plate, 'mb-2 flex flex-col')}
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
            className={cn(css.icon, '!h-[52px] !w-auto min-w-[46px] px-1.5 sm:min-w-[74px]')}
          >
            <span className="flex flex-col items-center gap-1">
              <Icon aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.8} />
              <span className="sr-only text-[11px] leading-none sm:not-sr-only">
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
                'flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-sm transition-colors hover:bg-white/[0.07]',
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
          className="!h-[52px] !w-[46px]"
          data-testid="lens-toggle"
        />
        <IconAct
          icon={Crosshair}
          label={t('hud.home')}
          onClick={() => fly(home, 40)}
          className="!h-[52px] !w-[46px]"
        />
        <IconAct
          icon={Orbit}
          label={t('hud.orbit')}
          onClick={() => fly(home, 235)}
          className="!hidden !h-[52px] !w-[46px] sm:!grid"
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
      className={cn(css.plate, 'pointer-events-auto w-[min(272px,calc(100vw-24px))] px-4 py-3')}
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
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-xs text-[color:var(--paper-dim)]">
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
                className={cn('text-[13px] leading-snug', ok && 'text-[color:var(--paper-faint)]')}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn(ok && 'line-through decoration-[color:var(--brass)]')}>
                    {t(`goal.${g.id}`)}
                  </span>
                  <span className="font-mono text-xs tabular-nums">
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
            className={cn(
              css.plate,
              'flex items-center gap-2 px-3 py-1.5 text-[13px] transition-colors hover:bg-[rgba(255,196,107,0.16)]',
            )}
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
              css.rise,
              'pointer-events-auto flex max-w-[92vw] items-center gap-1 pl-3.5 text-[13px]',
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
          className="!hidden !h-12 sm:!grid"
        />
      ) : null}
      <IconAct
        icon={Menu}
        label={t('menu')}
        onClick={() => set({ menu: true })}
        className="!h-12 !w-12"
        data-testid="world-menu"
      />
    </div>
  );
}
