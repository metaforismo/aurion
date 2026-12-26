'use client';

// The title screen. The planet is the picture; the menu is a short list of
// ways in, and choosing one unrolls it in place instead of changing page.

import { createWorld, generatePlanet, type Mode, type World } from '@aurion/engine/genesis';
import {
  ArrowLeft,
  Atlas,
  BookOpen,
  Compass,
  Dices,
  Globe2,
  Lightbulb,
  Orbit,
  Play,
  Settings,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  type Glyph,
} from '../icons';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

import { Link, useRouter } from '../../i18n/navigation';
import { cn } from '../../lib/cn';
import { deleteWorld, listWorlds, newWorldId, putWorld, type SavedWorld } from '../../lib/world/db';
import { AudioProvider, useAudioOptional, useMusic, useSfx } from '../Audio';
import { moveMenuFocus } from '../Menu/home/MainMenu';
import { LocaleSwitch } from '../Menu/MenuFrame';
import { Act, IconAct } from './kit';
import Medallion from './Medallion';
import { PlanetEmblem } from './PlanetEmblem';
import css from '../ui/astrolabe.module.css';

const Backdrop = dynamic(() => import('./Backdrop'), { ssr: false });

const NAMES = [
  'Vespera',
  'Kappa',
  'Ondara',
  'Tessaly',
  'Mirelle',
  'Corvane',
  'Isolde',
  'Thalen',
  'Lumera',
  'Orsay',
  'Quillon',
  'Sorrel',
  'Halcyon',
  'Nerith',
  'Brumal',
  'Avenlo',
];

export function WorldTitle() {
  return (
    <AudioProvider>
      <Title />
    </AudioProvider>
  );
}

type View = 'menu' | 'worlds' | Mode;
/** The ways in that have a picture of their own. */
type Preview = 'continue' | 'atlas' | Mode;

const nth = (i: number) => ({ '--i': i }) as CSSProperties;

function Title() {
  const t = useTranslations('world.title');
  const [saves, setSaves] = useState<SavedWorld[] | null>(null);
  const [scene, setScene] = useState<World | null>(null);
  const [view, setView] = useState<View>('menu');
  const [look, setLook] = useState<Preview | null>(null);
  const sfx = useSfx();
  const root = useRef<HTMLDivElement | null>(null);
  useMusic('music.menu');

  const refresh = useCallback(async () => {
    const list = await listWorlds().catch(() => []);
    setSaves(list);
    return list;
  }, []);

  useEffect(() => {
    let gone = false;
    void (async () => {
      const list = await refresh();
      // Behind the menu: the world last played, once there is something to see.
      const mine = list[0]?.world;
      const pick =
        mine && mine.districts.filter((d) => d.nation === 0).length > 8
          ? mine
          : ((await fetch('/worlds/title.json')
              .then((r) => r.json())
              .catch(() => mine ?? null)) as World | null);
      if (!gone && pick) setScene(pick);
    })();
    return () => {
      gone = true;
    };
  }, [refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape' && view !== 'menu') setView('menu');
      else if (view === 'menu' && root.current && moveMenuFocus(root.current, e.key))
        e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  const go = (v: View) => {
    sfx(v === 'menu' ? 'sfx.panel-close' : 'sfx.panel-open');
    setView(v);
  };
  const last = saves?.[0];
  const shown: Preview = look ?? (last ? 'continue' : 'story');
  const looking = {
    shown,
    onLook: (id: Preview) => {
      if (id !== shown) sfx('sfx.hover');
      setLook(id);
    },
  };

  return (
    <div className={cn(css.root, 'relative min-h-dvh overflow-hidden bg-[#03050c]')}>
      <div aria-hidden className="pointer-events-none fixed inset-0">
        {/* A portrait of the planet, there from the first moment. */}
        <picture>
          <source media="(min-width: 1024px)" srcSet="/worlds/title-wide.webp" />
          <img
            src="/worlds/title-tall.webp"
            alt=""
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </picture>
        {scene ? (
          <div className="absolute inset-0">
            <Backdrop world={scene} />
          </div>
        ) : null}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,5,12,.35)_0%,rgba(3,5,12,.12)_24%,rgba(3,5,12,.86)_58%,#03050c_100%)] lg:bg-[linear-gradient(90deg,rgba(3,5,12,.94)_0%,rgba(3,5,12,.76)_26%,rgba(3,5,12,.12)_54%,transparent_100%)]" />
      </div>
      <div
        ref={root}
        className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1500px] flex-col px-5 pb-6 pt-5 sm:px-10 sm:pt-7"
      >
        <header className="flex items-center justify-end gap-2">
          <SoundSwitch />
          <LocaleSwitch />
        </header>
        <main className="flex w-full flex-1 flex-col justify-end pt-[16dvh] lg:max-w-[560px] lg:justify-center lg:pt-0">
          <h1
            aria-label="Aurion"
            className={cn(css.display, 'text-[76px] leading-[0.92] sm:text-[132px]')}
          >
            {[...'Aurion'].map((c, i) => (
              <span key={i} aria-hidden className={css.letter} style={nth(i)}>
                {c}
              </span>
            ))}
          </h1>
          <Flourish />
          <p
            className={cn(
              css.display,
              css.enter,
              'mt-3 text-[23px] text-[color:var(--lamp)] sm:text-[29px]',
            )}
            style={nth(0)}
          >
            {t('tagline')}
          </p>
          {view === 'menu' ? (
            <div key="menu">
              <nav aria-label={t('menu')} className="mt-5 sm:mt-8">
                <ul>
                  {last ? (
                    <Entry
                      main
                      id="continue"
                      {...looking}
                      href={`/world/${encodeURIComponent(last.id)}`}
                      label={t('continue')}
                      hint={t('continueHint', {
                        name: called(last.world),
                        year: Math.floor(last.world.tick / 48) + 1,
                      })}
                    />
                  ) : null}
                  <Entry
                    main={saves !== null && !last}
                    id="story"
                    {...looking}
                    onSelect={() => go('story')}
                    label={t('story')}
                    hint={t('storyHint')}
                  />
                  <Entry
                    id="free"
                    {...looking}
                    onSelect={() => go('free')}
                    label={t('free')}
                    hint={t('freeHint')}
                  />
                  <Entry
                    id="creative"
                    {...looking}
                    onSelect={() => go('creative')}
                    label={t('creative')}
                    hint={t('creativeHint')}
                  />
                  <Entry
                    id="atlas"
                    {...looking}
                    href="/atlante"
                    label={t('atlas')}
                    hint={t('atlasHint')}
                  />
                </ul>
                <ul
                  className={cn(
                    css.enter,
                    'relative mt-5 flex flex-wrap gap-x-1 gap-y-1 pt-3 sm:mt-6',
                  )}
                  style={nth(6)}
                >
                  <li aria-hidden className={cn(css.rule, 'absolute inset-x-0 top-0')} />
                  <Small
                    icon={<Orbit className="h-[22px] w-[22px]" />}
                    id="worlds"
                    onSelect={() => go('worlds')}
                    label={t('worlds')}
                  />
                  <Small
                    icon={<Trophy className="h-[22px] w-[22px]" />}
                    id="trophies"
                    href="/trofei"
                    label={t('trophies')}
                  />
                  <Small
                    icon={<BookOpen className="h-[22px] w-[22px]" />}
                    id="guide"
                    href="/guida"
                    label={t('guide')}
                  />
                  <Small
                    icon={<Settings className="h-[22px] w-[22px]" />}
                    id="settings"
                    href="/settings"
                    label={t('settings')}
                  />
                </ul>
              </nav>
            </div>
          ) : view === 'worlds' ? (
            <Worlds
              key="worlds"
              saves={saves ?? []}
              onBack={() => go('menu')}
              onChanged={() => void refresh()}
            />
          ) : (
            <NewWorld key={view} mode={view} onBack={() => go('menu')} />
          )}
        </main>
        {view === 'menu' ? <Glimpse of={shown} last={last} /> : null}
      </div>
    </div>
  );
}

/** Seeds are kept in lower case; places are not written that way. */
const called = (w: World) => w.seed.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());

function SoundSwitch() {
  const t = useTranslations('world.hud');
  const audio = useAudioOptional();
  if (!audio) return null;
  const muted = audio.mutes.music && audio.mutes.sfx;
  return (
    <IconAct
      icon={muted ? VolumeX : Volume2}
      label={muted ? t('soundOn') : t('soundOff')}
      onClick={() => {
        audio.setCategoryMuted('music', !muted);
        audio.setCategoryMuted('sfx', !muted);
      }}
    />
  );
}

type Way = { id: string; label: string } & (
  | { href: string; onSelect?: undefined }
  | { href?: undefined; onSelect: () => void }
);

/** A lamp rising between two reaches of a drawn line. */
function Flourish() {
  return (
    <svg
      viewBox="0 0 420 26"
      aria-hidden
      className={cn(css.flourish, 'mt-3 h-[22px] w-[300px] sm:h-[26px] sm:w-[420px]')}
      fill="none"
      stroke="#e6bd72"
      strokeLinecap="round"
    >
      <path pathLength={1} d="M42 20C28 20 26 8 14 8 4 8 3 20 12 20c5 0 6-6 2-7" />
      <path pathLength={1} d="M42 20H140C156 20 158 6 170 6" />
      <circle pathLength={1} cx="170" cy="13" r="7" />
      <circle pathLength={1} cx="170" cy="13" r="3" fill="#ffd98f" stroke="none" />
      <path pathLength={1} d="M170 20C186 20 184 20 200 20H406" strokeOpacity=".55" />
      <path pathLength={1} d="M200 15H330" strokeOpacity=".28" />
      <path pathLength={1} d="M170 1V-1M160 4l-2-2M180 4l2-2M157 13h-3M183 13h3" />
    </svg>
  );
}

const WAY_ICON: Record<Preview, Glyph> = {
  continue: Play,
  story: Lightbulb,
  free: Globe2,
  creative: Compass,
  atlas: Atlas,
};

function Entry({
  id,
  label,
  hint,
  main,
  shown,
  onLook,
  ...way
}: Way & {
  id: Preview;
  hint: string;
  main?: boolean;
  shown: Preview;
  onLook: (id: Preview) => void;
}) {
  const Icon = WAY_ICON[id];
  const body = (
    <>
      <span aria-hidden className={cn(css.seal, 'h-[46px] w-[46px] sm:h-[54px] sm:w-[54px]')}>
        <Icon className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={1.3} />
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            css.display,
            'block text-[27px] leading-[1.1] sm:text-[33px]',
            main ? 'text-[color:var(--lamp)]' : 'text-[#f7f0e0]',
          )}
        >
          {label}
        </span>
        <span
          id={`way-${id}`}
          className="block text-[16px] leading-snug text-[color:var(--paper-dim)] sm:text-[17px]"
        >
          {hint}
        </span>
      </span>
    </>
  );
  const common = {
    'data-menu-item': true,
    'data-testid': `title-${id}`,
    'aria-label': label,
    'aria-describedby': `way-${id}`,
    onPointerEnter: () => onLook(id),
    onFocus: () => onLook(id),
    className: cn(
      css.way,
      shown === id && css.wayOn,
      'flex w-full items-center gap-4 py-1.5 text-left sm:py-2',
    ),
  };
  const place = { continue: 1, story: 2, free: 3, creative: 4, atlas: 5 }[id];
  return (
    <li className={css.enter} style={nth(place)}>
      {way.href !== undefined ? (
        <Link href={way.href} {...common}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={way.onSelect} {...common}>
          {body}
        </button>
      )}
    </li>
  );
}

/** What waits behind the way in being looked at. Large screens only. */
function Glimpse({ of, last }: { of: Preview; last?: SavedWorld }) {
  const t = useTranslations('world');
  const found = last?.world.ruins.filter((r) => r.stage === 'open').length ?? 0;
  const mine = of === 'continue' && last;
  return (
    <div
      aria-hidden
      className={cn(
        css.enter,
        'pointer-events-none absolute bottom-10 right-10 hidden w-[372px] xl:block',
      )}
      style={nth(7)}
    >
      <div className={cn(css.plate, 'p-[10px]')}>
        <div key={of} className={css.develop}>
          {mine ? (
            <div className="flex items-center gap-5 px-3 py-4">
              <div className="shrink-0">
                <PlanetEmblem lit={found} total={7} size={104} />
              </div>
              <div className="min-w-0">
                <p className={cn(css.display, 'truncate text-[29px] leading-tight')}>
                  {called(last.world)}
                </p>
                <p className="text-[17px] text-[color:var(--paper-dim)]">
                  {t(`mode.${last.world.mode}`)} ·{' '}
                  {t('hud.thousand', { n: Math.round(last.world.nations[0]?.flow.pop ?? 0) })}
                </p>
                <p className="mt-1.5 text-[17px] text-[color:var(--lamp)]">
                  {t('title.lit', { n: found })}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed picture */}
              <img
                src={`/worlds/way-${of}.webp`}
                alt=""
                width={704}
                height={396}
                className="aspect-video w-full rounded-[4px] object-cover"
              />
              <p className="text-pretty px-3 pb-2.5 pt-3 text-[17px] leading-snug text-[#e4dccb]">
                {t(`title.about.${of as Exclude<Preview, 'continue'>}`)}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Small({ id, label, icon, ...way }: Way & { icon: ReactNode }) {
  const cls =
    'inline-flex min-h-10 items-center gap-2 rounded-sm px-2.5 text-[16px] text-[color:var(--paper-dim)] transition-colors hover:bg-white/[0.07] hover:text-[color:var(--paper)]';
  return (
    <li>
      {way.href !== undefined ? (
        <Link href={way.href} data-menu-item data-testid={`title-${id}`} className={cls}>
          {icon}
          {label}
        </Link>
      ) : (
        <button
          type="button"
          data-menu-item
          data-testid={`title-${id}`}
          onClick={way.onSelect}
          className={cls}
        >
          {icon}
          {label}
        </button>
      )}
    </li>
  );
}

function Back({ onBack, title }: { onBack: () => void; title: string }) {
  const t = useTranslations('world.hud');
  return (
    <div className="mb-4 flex items-center gap-2">
      <IconAct
        icon={ArrowLeft}
        label={t('back')}
        onClick={onBack}
        data-autofocus
        className="-ml-2.5"
      />
      <h2 className={cn(css.display, 'text-[30px] leading-none')}>{title}</h2>
    </div>
  );
}

function NewWorld({ mode, onBack }: { mode: Mode; onBack: () => void }) {
  const t = useTranslations('world');
  const router = useRouter();
  const sfx = useSfx();
  const [seed, setSeed] = useState(mode === 'story' ? 'Aurion' : 'Vespera');
  const [challenge, setChallenge] = useState<0 | 1 | 2>(1);
  const [rivals, setRivals] = useState(3);
  const [busy, setBusy] = useState(false);
  const clean = seed.trim().slice(0, 24) || 'Aurion';
  const begin = async () => {
    setBusy(true);
    sfx('sfx.confirm');
    try {
      const planet = generatePlanet(clean.toLowerCase());
      const id = newWorldId();
      await putWorld(
        id,
        createWorld(planet, {
          seed: clean.toLowerCase(),
          mode,
          challenge,
          rivals: mode === 'story' ? 3 : rivals,
        }),
      );
      router.push(`/world/${id}`);
    } catch {
      sfx('sfx.error');
      setBusy(false);
    }
  };
  return (
    <form
      className={cn(css.plate, css.rise, 'mt-6 p-5 sm:p-6')}
      data-testid="new-world"
      onSubmit={(e) => {
        e.preventDefault();
        void begin();
      }}
    >
      <Back onBack={onBack} title={t(`mode.${mode}`)} />
      <div className="grid items-center gap-5 sm:grid-cols-[220px_1fr]">
        <div className="hidden sm:block">
          <Medallion seed={clean.toLowerCase()} />
        </div>
        <div className="space-y-5">
          <div>
            <label htmlFor="seed" className="text-[16px] font-bold">
              {t('title.seed')}
            </label>
            <div className="mt-1.5 flex gap-1.5">
              <input
                id="seed"
                value={seed}
                maxLength={24}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setSeed(e.target.value)}
                aria-describedby="seed-hint"
                className={cn(
                  css.display,
                  'h-11 min-w-0 flex-1 rounded-[3px] border border-[color:var(--brass-dim)] bg-black/40 px-3 text-[20px] outline-none focus:border-[color:var(--lamp)]',
                )}
              />
              <IconAct
                icon={Dices}
                label={t('title.shuffle')}
                className="!h-11 !w-11 border border-[color:var(--brass-dim)]"
                onClick={() => {
                  sfx('sfx.click');
                  setSeed(
                    (s) =>
                      NAMES.filter((n) => n !== s)[Math.floor(Math.random() * (NAMES.length - 1))]!,
                  );
                }}
              />
            </div>
            <p id="seed-hint" className="mt-1.5 text-[15px] text-[color:var(--paper-dim)]">
              {t('title.seedHint')}
            </p>
          </div>
          {mode !== 'creative' ? (
            <Choice
              legend={t('title.challenge')}
              hint={t(`title.challengeHint${challenge}`)}
              options={([0, 1, 2] as const).map((v) => ({ v, label: t(`title.challenge${v}`) }))}
              value={challenge}
              onPick={setChallenge}
            />
          ) : null}
          {mode !== 'story' ? (
            <Choice
              legend={t('title.rivals')}
              options={[0, 1, 2, 3].map((v) => ({ v, label: String(v) }))}
              value={rivals}
              onPick={setRivals}
            />
          ) : null}
        </div>
      </div>
      <Act
        type="submit"
        tone="primary"
        className="mt-6 w-full !py-3 !text-[18px]"
        disabled={busy}
        data-testid="begin"
      >
        {busy ? t('title.loading') : t('title.begin')}
      </Act>
    </form>
  );
}

function Choice<T extends number>({
  legend,
  hint,
  options,
  value,
  onPick,
}: {
  legend: string;
  hint?: string;
  options: { v: T; label: string }[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[16px] font-bold">{legend}</legend>
      <div className="mt-1.5 flex gap-1.5">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={o.v === value}
            onClick={() => onPick(o.v)}
            className={cn(
              css.card,
              o.v === value && css.cardOn,
              '!text-center px-2 py-2 text-[16px]',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint ? <p className="mt-1.5 text-[15px] text-[color:var(--paper-dim)]">{hint}</p> : null}
    </fieldset>
  );
}

function Worlds({
  saves,
  onBack,
  onChanged,
}: {
  saves: SavedWorld[];
  onBack: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('world');
  const [doomed, setDoomed] = useState<string | null>(null);
  return (
    <section className={cn(css.plate, css.rise, 'mt-6 p-5 sm:p-6')} data-testid="worlds">
      <Back onBack={onBack} title={t('title.worlds')} />
      {saves.length === 0 ? (
        <p className="text-[17px] leading-relaxed text-[color:var(--paper-dim)]">
          <strong className="block text-[color:var(--paper)]">{t('title.noWorlds')}</strong>
          {t('title.noWorldsBody')}
        </p>
      ) : (
        <ul className={cn(css.scroll, 'max-h-[46dvh] space-y-2 overflow-y-auto')}>
          {saves.map((s) => (
            <li key={s.id} className={cn(css.card, 'flex items-center gap-2 pr-2')}>
              {doomed === s.id ? (
                <>
                  <span className="flex-1 px-4 py-4 text-[16px]">{t('title.confirmDelete')}</span>
                  <Act className="!min-h-9" onClick={() => setDoomed(null)}>
                    {t('title.keep')}
                  </Act>
                  <Act
                    tone="danger"
                    className="!min-h-9"
                    onClick={() => void deleteWorld(s.id).then(onChanged)}
                  >
                    {t('title.yesDelete')}
                  </Act>
                </>
              ) : (
                <>
                  <Link
                    href={`/world/${encodeURIComponent(s.id)}`}
                    className="min-w-0 flex-1 px-4 py-3"
                  >
                    <span className={cn(css.display, 'block truncate text-xl')}>
                      {called(s.world)}
                    </span>
                    <span className="block text-[15px] text-[color:var(--paper-dim)]">
                      {t(`mode.${s.world.mode}`)} ·{' '}
                      {t('hud.year', { n: Math.floor(s.world.tick / 48) + 1 })} ·{' '}
                      {t('title.lightShare', {
                        n: Math.round((s.world.nations[0]?.light ?? 0) * 100),
                      })}
                    </span>
                  </Link>
                  <IconAct
                    icon={Trash2}
                    label={t('title.delete', { name: called(s.world) })}
                    onClick={() => setDoomed(s.id)}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
