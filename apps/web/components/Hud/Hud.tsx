'use client';

// Top bar of the play screen. Left to right it answers, in order: when is
// it, how much can I spend, do people still back me, how far has my
// civilisation climbed, what am I aiming for — then the clock controls.

import { Pause, Play } from '../icons';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { cn } from '../../lib/cn';
import { money, signed } from '../../lib/format';
import {
  selectActiveDifficulty,
  selectIronMan,
  selectPlayerCountry,
  useGameStore,
  type Speed,
} from '../../lib/store';
import { useTicker } from '../../lib/ticker';
import { useSfx } from '../Audio';
import { incomeBreakdown } from '../Panels/economy/model';
import css from '../ui/deck.module.css';

import { AudioVolumeButton } from './AudioVolumeButton';
import { EraBadge } from './EraBadge';
import { Gauge } from './Gauge';
import { GoalChip } from './GoalChip';
import { IronManBadge } from './IronManBadge';
import { KardashevBadge } from './KardashevBadge';
import { MenuButton } from './MenuButton';
import { ReputationBadges } from './ReputationBadges';
import { VictoryCounter } from './VictoryCounter';

export type HudProps = {
  onNotify?: (message: string) => void;
};

const MONTH_KEYS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const;

/** Calendar year a real-world scenario opens in; fictional worlds count from 1. */
const SCENARIO_BASE_YEAR: Readonly<Record<string, number>> = {
  'mondo-contemporaneo': 2025,
  'guerra-fredda': 1950,
};

const PLAY_SPEEDS: readonly Speed[] = [1, 2, 4];

export function Hud({ onNotify }: HudProps) {
  const ticker = useTicker();
  const ironMan = useGameStore(selectIronMan);
  const mode = useGameStore((s) => s.state?.gameMode ?? 'classic');
  const tApp = useTranslations('app');
  const t = useTranslations('hud');
  const sfx = useSfx();
  // Save / export confirmations when no parent notifier is wired.
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Spacebar: pause / resume, unless the player is typing.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      if (ticker.speed === 0) {
        sfx('sfx.resume');
        ticker.resume();
      } else {
        sfx('sfx.pause');
        ticker.setSpeed(0);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [ticker, sfx]);

  return (
    <header
      className={cn(
        css.above,
        'pointer-events-auto z-20 flex shrink-0 items-start justify-between gap-1 px-1 text-sm lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4 lg:px-3',
      )}
    >
      <div className="flex min-w-0 items-start gap-0.5 lg:gap-3">
        <div className="mr-2 mt-1 hidden flex-col leading-none 2xl:flex">
          <span
            aria-label={tApp('name')}
            className="select-none font-display text-[27px] font-normal leading-none text-accent-strong [font-size-adjust:none] [text-shadow:0_2px_6px_rgba(0,0,0,0.7)]"
          >
            {tApp('name')}
          </span>
          <span className="mt-1.5 text-[13px] font-medium text-fg-muted" data-testid="hud-mode">
            {t(`mode.${mode}`)}
          </span>
        </div>
        <TreasuryReadout />
        <PopularityReadout />
        <div className="hidden md:contents">
          <KardashevBadge />
        </div>
      </div>

      <div className={css.clock}>
        <DateReadout />
        <SpeedControl />
      </div>

      <div className="flex min-w-0 items-start justify-end gap-1 lg:gap-2">
        <div className="hidden pt-1 xl:block">
          <ReputationBadges />
        </div>
        {ironMan ? <IronManBadge /> : null}
        <div className="hidden pt-2 sm:contents">
          <VictoryCounter />
        </div>
        <GoalChip />
        <div className="flex items-center gap-0.5 pt-1">
          <div className="hidden sm:block">
            <AudioVolumeButton />
          </div>
          <MenuButton onNotify={onNotify ?? setToast} />
        </div>
      </div>

      {ticker.isAutoPaused ? (
        <span
          role="status"
          aria-live="polite"
          title={t('autoPausedHint')}
          className="absolute left-1/2 top-full z-10 mt-14 hidden -translate-x-1/2 items-center gap-2 rounded-sm border border-warning/60 bg-[rgba(20,16,10,0.88)] px-3 py-1 text-[13px] font-bold text-warning sm:flex"
        >
          <span
            aria-label={t('autoPausedDotLabel')}
            className="inline-block h-2 w-2 rounded-full bg-warning motion-safe:animate-pulse"
          />
          {t('autoPaused')}
        </span>
      ) : null}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="glass-panel pointer-events-none absolute right-2 top-full z-50 mt-2 rounded-xl px-4 py-2.5 text-sm text-fg"
        >
          {toast}
        </div>
      ) : null}
    </header>
  );
}

function DateReadout() {
  const tick = useGameStore((s) => s.state?.tick ?? 0);
  const scenarioId = useGameStore((s) => s.scenario?.id);
  const t = useTranslations('hud');
  const yearIndex = Math.floor(tick / 52);
  const week = (tick % 52) + 1;
  const month = MONTH_KEYS[Math.min(11, Math.floor(((week - 1) / 52) * 12))] ?? 'jan';
  const base = scenarioId ? SCENARIO_BASE_YEAR[scenarioId] : undefined;
  const yearLabel =
    base !== undefined ? String(base + yearIndex) : t('dateFictional', { year: yearIndex + 1 });

  return (
    <div className="flex flex-col leading-none" title={t('dateTooltip', { week })}>
      <span className="sr-only">{t('dateLabel')}</span>
      <span
        className="whitespace-nowrap font-display text-[16px] text-fg [font-size-adjust:none] lg:text-[21px]"
        aria-hidden
      >
        <span className="hidden sm:inline">{t(`monthsLong.${month}`)} </span>
        <span>{yearLabel}</span>
      </span>
      {/* The long form screen readers (and the e2e tick parser) rely on. */}
      <span className="sr-only">{t('dateValue', { week, year: yearIndex + 1 })}</span>
      <span
        aria-hidden
        className="mt-1.5 block h-[3px] w-full min-w-12 overflow-hidden rounded-full bg-white/15"
      >
        <span
          className="block h-full bg-accent shadow-[0_0_8px_var(--color-accent)]"
          style={{ width: `${(week / 52) * 100}%` }}
        />
      </span>
      <EraBadge />
    </div>
  );
}

function TreasuryReadout() {
  const player = useGameStore(selectPlayerCountry);
  const state = useGameStore((s) => s.state);
  const difficulty = useGameStore(selectActiveDifficulty);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);
  const t = useTranslations('hud');
  const locale = useLocale();
  if (!player) return null;
  const { treasury } = player.economy;
  // The same sum the economy panel shows: taxes, policies and colonies.
  const weeklyIncome = state
    ? incomeBreakdown(player, state, difficulty?.modifiers.playerIncome ?? 1).net
    : player.economy.weeklyIncome;
  const negative = treasury < 0;
  return (
    <Gauge
      data-testid="hud-treasury"
      onClick={() => setSelectedPanel('economy')}
      title={t('treasuryTooltip')}
      emblem="coins"
      // The line fills with the weeks of costs, or income, put aside.
      level={
        negative
          ? 1
          : Math.min(1, treasury / Math.max(1, Math.abs(weeklyIncome) * 52 + treasury * 0.25))
      }
      glow={negative ? 'var(--color-danger)' : '#ffc95e'}
      value={
        <>
          <span className="sr-only">{t('treasury')} </span>
          <span className={negative ? 'text-danger' : 'text-fg'}>{money(treasury, locale)}</span>
        </>
      }
      caption={
        <span className={weeklyIncome >= 0 ? 'text-success' : 'text-danger'}>
          {t('weekly', { value: signed(weeklyIncome, locale) })}
          <span className="sr-only"> {t('perWeek')}</span>
        </span>
      }
    />
  );
}

function PopularityReadout() {
  const popularity = useGameStore((s) => selectPlayerCountry(s)?.politics.popularity);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);
  const t = useTranslations('hud');
  if (popularity === undefined) return null;
  const pct = Math.round(popularity);
  const tone = pct < 25 ? '#ff5d4d' : pct < 40 ? '#ffab40' : '#5fe0a0';
  return (
    <Gauge
      data-testid="hud-popularity"
      onClick={() => setSelectedPanel('politics')}
      title={t('popularityTooltip')}
      emblem="heart"
      level={pct / 100}
      glow={tone}
      value={`${pct}%`}
      caption={t('popularity')}
    />
  );
}

function SpeedControl() {
  const ticker = useTicker();
  const t = useTranslations('hud.speed');
  const sfx = useSfx();
  const paused = ticker.speed === 0;

  const select = (s: Speed) => {
    if (s === ticker.speed) return;
    sfx(s === 0 ? 'sfx.pause' : paused ? 'sfx.resume' : 'sfx.tab');
    ticker.setSpeed(s);
  };

  return (
    <div role="group" aria-label={t('label')} className="flex items-center gap-0.5">
      {/* Narrates speed changes; aria-pressed alone is not re-read reliably. */}
      <span aria-live="polite" className="sr-only">
        {paused ? t('paused') : t(`x${ticker.speed}` as 'x1' | 'x2' | 'x4')}
      </span>
      <button
        type="button"
        onClick={() => select(0)}
        aria-pressed={paused}
        aria-label={t('paused')}
        title={t('pauseHint')}
        className={cn(
          'grid h-9 w-9 place-items-center rounded-full border border-accent/40 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
          paused ? 'bg-warning/20 text-warning' : 'text-fg-muted hover:bg-white/10 hover:text-fg',
        )}
      >
        {paused ? (
          <Pause aria-hidden className="h-[18px] w-[18px]" />
        ) : (
          <Play aria-hidden className="h-[18px] w-[18px]" />
        )}
      </button>
      {/* Phones: one button that cycles 1× → 2× → 4×. */}
      <button
        type="button"
        onClick={() => select(ticker.speed === 1 ? 2 : ticker.speed === 2 ? 4 : 1)}
        aria-label={t('cycle', { n: paused ? 1 : ticker.speed })}
        className={cn(
          'numeric-tabular h-8 rounded-md px-2 text-[15px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:hidden',
          paused ? 'text-fg-muted' : 'bg-accent text-black',
        )}
      >
        {paused ? 1 : ticker.speed}×
      </button>
      <span className="hidden items-center gap-0.5 sm:flex">
        {PLAY_SPEEDS.map((s) => {
          const active = ticker.speed === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => select(s)}
              aria-pressed={active}
              aria-label={t(`x${s}` as 'x1' | 'x2' | 'x4')}
              title={t('speedHint', { n: s })}
              className={cn(
                'numeric-tabular h-8 rounded-md px-2 text-[15px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                active ? 'bg-accent text-black' : 'text-fg-muted hover:bg-white/10 hover:text-fg',
              )}
            >
              {s}×
            </button>
          );
        })}
      </span>
    </div>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export default Hud;
