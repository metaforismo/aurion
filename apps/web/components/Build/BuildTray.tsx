'use client';

// The builder's tray, above the dock: everything that can be raised, from the
// first university to a sphere round the Sun, as illustrated cards sorted by
// place. The card you pick is told in full on the left.

import {
  COSMOS_PROJECTS,
  WORKS,
  WORK_SLOTS,
  cosmosSlots,
  effectiveProjectCost,
  getProjectStatus,
  weeksLeft,
  workProgress,
  workStatus,
  type Action,
  type CosmosProjectDef,
  type WorkDef,
} from '@aurion/engine';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';

import { STAGE_EMBLEM, WORK_ART, projectEmblem, scene, type SceneName } from '../../lib/art';
import { cn } from '../../lib/cn';
import { money } from '../../lib/format';
import { useGameStore, type MapView } from '../../lib/store';
import { Building2, Check, Clock, Coins, Hammer, Lock, X } from '../icons';
import { useEngineAction } from '../Panels/economy/useEngineAction';
import { Button, IconButton, Meter } from '../ui';
import css from '../ui/deck.module.css';
import { Emblem } from '../ui/Emblem';

import { useProjectWords, useWorkEffects } from './describe';

type State = 'open' | 'dear' | 'locked' | 'building' | 'done';
type Item = {
  id: string;
  emblem: string;
  scene: SceneName;
  name: string;
  blurb: string;
  effects: string[];
  state: State;
  /** Price and length of the next step, when there is one. */
  price: string | null;
  weeks: number | null;
  /** Why it has to wait. */
  obstacle: string | null;
  progress: number;
  level: { now: number; max: number } | null;
  start: Action;
  cancel: Action;
};

const SHELVES = ['works', 0, 1, 2, 3, 4, 5, 6] as const;
type Shelf = (typeof SHELVES)[number];
const SHELF_SCENE: Record<number, SceneName> = {
  0: 'city-far',
  1: 'spaceport',
  2: 'spaceport',
  3: 'spaceport',
  4: 'spaceport',
  5: 'solar',
  6: 'spaceport',
};
const SHELF_VIEW: Partial<Record<Shelf, MapView>> = {
  0: 'earth',
  2: 'moon',
  3: 'mars',
  4: 'system',
  5: 'system',
  6: 'system',
};

export function BuildTray({ onErrors }: { onErrors?: (errors: string[]) => void }) {
  const t = useTranslations('build');
  const tWorks = useTranslations('works');
  const tCosmos = useTranslations('cosmos');
  const locale = useLocale();
  const fmt = useFormatter();
  const state = useGameStore((s) => s.state);
  const techs = useGameStore((s) => s.scenario?.techTree);
  const setBuildOpen = useGameStore((s) => s.setBuildOpen);
  const setCapital = useGameStore((s) => s.setCapital);
  const setMapView = useGameStore((s) => s.setMapView);
  const run = useEngineAction('panelEconomy', onErrors);
  const workEffects = useWorkEffects();
  const words = useProjectWords();
  const [shelf, setShelf] = useState<Shelf>('works');
  const [picked, setPicked] = useState<string | null>(null);
  const strip = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBuildOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setBuildOpen]);

  const items = useMemo<Item[]>(() => {
    if (!state) return [];
    if (shelf === 'works') return WORKS.map((def) => workItem(def));
    return COSMOS_PROJECTS.filter((p) => p.stage === shelf).map((def) => projectItem(def));

    function workItem(def: WorkDef): Item {
      const s = workStatus(state!, def);
      const open = s.status === 'available';
      return {
        id: def.id,
        ...WORK_ART[def.id],
        name: tWorks(`items.${def.id}.name`),
        blurb: tWorks(`items.${def.id}.blurb`),
        effects: workEffects(def),
        state:
          s.status === 'maxed'
            ? 'done'
            : s.status === 'available'
              ? s.affordable && s.slotFree
                ? 'open'
                : 'dear'
              : s.status,
        price: open ? money(s.cost, locale) : null,
        weeks: open
          ? s.duration
          : s.status === 'building'
            ? weeksLeft(state!, s.build.remainingTicks)
            : null,
        obstacle:
          s.status === 'locked'
            ? tWorks('locked', {
                name: tWorks(`items.${s.requires.work}.name`),
                level: s.requires.level,
              })
            : open && !s.slotFree
              ? tCosmos('lock.noSlot')
              : open && !s.affordable
                ? tCosmos('lock.funds')
                : null,
        progress: s.status === 'building' ? workProgress(s.build) : 0,
        level: { now: s.level, max: def.maxLevel },
        start: { type: 'buildWork', workId: def.id },
        cancel: { type: 'cancelWork', workId: def.id },
      };
    }

    function projectItem(def: CosmosProjectDef): Item {
      const s = getProjectStatus(state!, def, techs ?? []);
      return {
        id: def.id,
        emblem: projectEmblem(def.id),
        scene: SHELF_SCENE[def.stage]!,
        name: tCosmos(`projects.${def.id}.name`),
        blurb: tCosmos(`projects.${def.id}.desc`),
        effects: words.effects(def),
        state: s.status === 'available' ? (s.affordable && s.slotFree ? 'open' : 'dear') : s.status,
        price:
          s.status === 'done' || s.status === 'building'
            ? null
            : fmt.number(effectiveProjectCost(state!, def), {
                notation: 'compact',
                maximumFractionDigits: 1,
              }),
        weeks:
          s.status === 'building'
            ? s.remainingTicks
            : s.status === 'done'
              ? null
              : def.durationTicks,
        obstacle: words.obstacle(s),
        progress: s.status === 'building' ? s.progress : 0,
        level: null,
        start: { type: 'startProject', projectId: def.id },
        cancel: { type: 'cancelProject', projectId: def.id },
      };
    }
    // The translators and formatters are stable for a locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, techs, shelf, locale]);

  if (!state) return null;
  const item =
    items.find((i) => i.id === picked) ??
    items.find((i) => i.state === 'building') ??
    items.find((i) => i.state === 'open') ??
    items[0];
  if (!item) return null;
  const slots =
    shelf === 'works'
      ? { used: state.works?.active.length ?? 0, total: WORK_SLOTS }
      : state.cosmos
        ? { used: state.cosmos.active.length, total: cosmosSlots(state.cosmos) }
        : null;
  const view = SHELF_VIEW[shelf];

  return (
    <section
      aria-label={t('title')}
      data-testid="build-tray"
      className="glass-panel pointer-events-auto mx-auto flex w-full max-w-[76rem] flex-col rounded-2xl"
      style={{ animation: 'rise-in 240ms cubic-bezier(0.2, 0.8, 0.2, 1) both' }}
    >
      {/* Where to build */}
      <header className="flex items-center gap-2 border-b border-accent/25 pl-4 pr-2">
        <h2 className="mr-3 hidden font-display text-[24px] font-normal leading-none text-fg [font-size-adjust:none] md:block">
          {t('title')}
        </h2>
        <div
          role="radiogroup"
          aria-label={t('where')}
          className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]"
        >
          {SHELVES.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={shelf === id}
              onClick={() => {
                setShelf(id);
                setPicked(null);
                strip.current?.scrollTo({ left: 0 });
              }}
              className={cn(
                'relative flex shrink-0 items-center gap-1.5 px-3 py-2 text-[14px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
                shelf === id
                  ? 'text-accent-strong after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-full after:bg-accent after:shadow-[0_0_10px_var(--color-accent)]'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <Emblem name={id === 'works' ? 'temple' : STAGE_EMBLEM[id]!} className="h-7 w-7" />
              {id === 'works' ? t('works') : tCosmos(`stages.${id}.name`)}
            </button>
          ))}
        </div>
        {slots ? (
          <span className="hidden shrink-0 items-center gap-1.5 text-[14px] text-fg-muted sm:flex">
            <Hammer aria-hidden className="h-4 w-4 text-accent" />
            {t('slots', slots)}
          </span>
        ) : null}
        <IconButton icon={X} label={t('close')} onClick={() => setBuildOpen(false)} />
      </header>

      <div className="flex min-h-0 flex-col gap-3 p-3 md:flex-row">
        {/* The one picked */}
        <article
          data-testid="build-detail"
          className="flex shrink-0 gap-3 md:w-[25rem]"
          aria-live="polite"
        >
          <div
            className={cn(
              css.stage,
              'h-[106px] w-[118px] shrink-0 rounded-md md:h-auto md:w-[150px]',
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={scene(item.scene)}
              alt=""
              className={cn(
                'absolute inset-0 h-full w-full object-cover',
                shelf === 'works' ? '' : 'opacity-35',
              )}
            />
            <Emblem
              name={item.emblem}
              className={cn(
                'absolute',
                shelf === 'works' ? 'bottom-1 right-1 h-14 w-14' : 'h-[88%] w-[88%]',
              )}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="font-display text-[20px] leading-tight text-fg [font-size-adjust:none]">
              {item.name}
            </h3>
            <p
              className="mt-1 line-clamp-2 text-[14px] leading-snug text-fg-muted"
              title={item.blurb}
            >
              {item.blurb}
            </p>
            <p className="mt-1.5 line-clamp-2 text-[14px] font-bold leading-snug text-success">
              {item.effects.join(' · ')}
            </p>
            <div className="mt-auto pt-2">
              {item.state === 'building' ? (
                <div className="flex items-end gap-3">
                  <Meter
                    className="flex-1"
                    thick
                    value={item.progress}
                    label={t('underWay')}
                    valueLabel={t('weeks', { weeks: item.weeks ?? 0 })}
                  />
                  <Button size="sm" variant="ghost" onClick={() => void run(item.cancel)}>
                    {tWorks('cancel')}
                  </Button>
                </div>
              ) : item.state === 'done' ? (
                <p className="flex items-center gap-2 text-[15px] font-bold text-success">
                  <Check aria-hidden className="h-5 w-5" />
                  {t('done')}
                </p>
              ) : (
                <>
                  {item.obstacle ? (
                    <p className="mb-1.5 line-clamp-2 text-[13px] leading-snug text-warning">
                      {item.obstacle}
                    </p>
                  ) : null}
                  {item.state !== 'locked' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      block
                      icon={Hammer}
                      className="!text-[15px]"
                      disabled={item.state !== 'open'}
                      onClick={() => void run(item.start, 'sfx.coin')}
                      data-testid="build-start"
                    >
                      {t(item.level && item.level.now > 0 ? 'upgrade' : 'start', {
                        price: item.price ?? '',
                        weeks: item.weeks ?? 0,
                      })}
                    </Button>
                  ) : null}
                </>
              )}
              {shelf === 'works' && (item.level?.now || item.state === 'building') ? (
                <button
                  type="button"
                  onClick={() => {
                    setBuildOpen(false);
                    setCapital(true, item.id);
                  }}
                  className="mt-1.5 flex items-center gap-1.5 text-[14px] text-fg-muted hover:text-accent-strong"
                >
                  <Building2 aria-hidden className="h-4 w-4" />
                  {tWorks('see')}
                </button>
              ) : view && item.state === 'done' ? (
                <button
                  type="button"
                  onClick={() => {
                    setBuildOpen(false);
                    setMapView(view);
                  }}
                  className="mt-1.5 text-[14px] text-fg-muted hover:text-accent-strong"
                >
                  {tCosmos(`viewCta.${view}`)}
                </button>
              ) : null}
            </div>
          </div>
        </article>

        {/* The shelf */}
        <ul
          ref={strip}
          className="thin-scroll flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto pb-1.5 pt-1"
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          {items.map((i) => (
            <li key={i.id} className="shrink-0 snap-start">
              <button
                type="button"
                aria-pressed={i.id === item.id}
                onClick={() => setPicked(i.id)}
                data-testid={`build-${i.id}`}
                data-state={i.state}
                title={i.name}
                className={cn(
                  css.tile,
                  'h-full w-[136px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                )}
              >
                <span className={cn(css.stage, 'h-[92px] w-full')}>
                  <Emblem
                    name={i.emblem}
                    dim={i.state === 'locked'}
                    className="h-[82px] w-[82px]"
                  />
                  {i.state === 'locked' ? (
                    <Lock
                      aria-hidden
                      className="absolute right-1.5 top-1.5 h-4 w-4 text-fg-muted"
                    />
                  ) : i.state === 'done' ? (
                    <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-success text-black">
                      <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </span>
                  ) : null}
                  {i.level ? (
                    <span aria-hidden className="absolute bottom-1.5 left-1.5 flex gap-[3px]">
                      {Array.from({ length: i.level.max }, (_, n) => (
                        <span
                          key={n}
                          className={cn(
                            'h-[5px] w-[13px] rounded-full',
                            n < i.level!.now
                              ? 'bg-accent-strong shadow-[0_0_6px_var(--color-accent)]'
                              : 'bg-black/45',
                          )}
                        />
                      ))}
                    </span>
                  ) : null}
                  {i.state === 'building' ? (
                    <span className="absolute inset-x-0 bottom-0 h-[5px] bg-black/50">
                      <span
                        className="block h-full bg-accent shadow-[0_0_8px_var(--color-accent)]"
                        style={{ width: `${Math.max(4, i.progress * 100)}%` }}
                      />
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-1 flex-col justify-between gap-1 px-2 pb-1.5 pt-1.5">
                  <span className="line-clamp-2 text-[14px] font-bold leading-[1.12] text-fg">
                    {i.name}
                  </span>
                  <span
                    className={cn(
                      'numeric-tabular flex items-center justify-between text-[13px]',
                      i.state === 'dear' ? 'text-warning' : 'text-fg-muted',
                    )}
                  >
                    {i.price ? (
                      <span className="flex items-center gap-1 font-bold">
                        <Coins aria-hidden className="h-3.5 w-3.5" />
                        {i.price}
                      </span>
                    ) : (
                      <span className={i.state === 'done' ? 'text-success' : 'text-accent'}>
                        {t(
                          i.state === 'locked'
                            ? 'locked'
                            : i.state === 'done'
                              ? 'done'
                              : 'underWay',
                        )}
                      </span>
                    )}
                    {i.weeks ? (
                      <span className="flex items-center gap-1">
                        <Clock aria-hidden className="h-3.5 w-3.5" />
                        {i.weeks}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
