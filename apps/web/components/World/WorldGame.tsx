'use client';

// The game on the living planet: the globe fills the screen, instruments
// float over it, and the clock runs only while nothing asks for attention.

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { useRouter } from '../../i18n/navigation';
import { cn } from '../../lib/cn';
import { PACE, PAGES, useWorld } from '../../lib/world/store';
import { AudioProvider, useMusic, useSfx } from '../Audio';
import { Advisor, CornerButtons, Dial, Goals, LensDock, PageDock, Ribbon, Toasts } from './Hud';
import { Act } from './kit';
import { DilemmaView, InterludeView, PauseMenu } from './Moments';
import { PageOverlay } from './Pages';
import { PlacePanel } from './PlacePanel';
import { PlanetEmblem } from './PlanetEmblem';
import css from '../ui/astrolabe.module.css';

const Stage = dynamic(() => import('./Stage'), { ssr: false });

export function WorldGame({ slot }: { slot: string }) {
  return (
    <AudioProvider>
      <Game slot={slot} />
    </AudioProvider>
  );
}

/** Weeks pass only while the planet is what the player is looking at. */
function useClock(running: boolean): void {
  const speed = useWorld((s) => s.speed);
  const held = useWorld(
    (s) => s.page !== null || s.menu || s.interludes.length > 0 || Boolean(s.world?.dilemma),
  );
  useEffect(() => {
    if (!running || held || speed === 0) return;
    const timer = setInterval(() => {
      if (!document.hidden) useWorld.getState().tick();
    }, PACE[speed]);
    return () => clearInterval(timer);
  }, [running, held, speed]);
  useEffect(() => {
    const keep = () => {
      if (document.hidden)
        void useWorld
          .getState()
          .save()
          .catch(() => undefined);
    };
    document.addEventListener('visibilitychange', keep);
    window.addEventListener('pagehide', keep);
    return () => {
      document.removeEventListener('visibilitychange', keep);
      window.removeEventListener('pagehide', keep);
    };
  }, []);
}

function useShortcuts(ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, textarea, [role="dialog"]'))
        return;
      const s = useWorld.getState();
      if (s.interludes.length > 0 || s.world?.dilemma || s.menu || s.page) return;
      if (e.key === ' ' && !el?.closest('button')) {
        e.preventDefault();
        s.togglePause();
      } else if (e.key === 'Escape') {
        if (s.linking || s.draft) s.set({ linking: null, linkTo: null, draft: null });
        else if (s.selected !== null) s.select(null);
        else s.set({ menu: true });
      } else if (e.key === 'h' && s.world) s.fly(s.world.nations[0]!.capital, 40);
      else {
        const i = Number(e.key) - 1;
        if (PAGES[i]) s.set({ page: PAGES[i]! });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready]);
}

const SOUND: Partial<Record<string, Parameters<ReturnType<typeof useSfx>>[0]>> = {
  discovery: 'sfx.tech-unlock',
  built: 'sfx.notification',
  enlarged: 'sfx.notification',
  hazard: 'sfx.event',
  raid: 'sfx.war',
  chapter: 'sfx.milestone',
  orbit: 'sfx.achievement',
  left: 'sfx.event',
  joined: 'sfx.milestone',
};

function useSoundscape(): void {
  const tense = useWorld((s) => (s.world?.hazards.length ?? 0) > 1);
  const high = useWorld((s) => (s.world?.orbit.stage ?? 0) >= 1);
  useMusic(tense ? 'music.tension' : high ? 'music.space' : 'music.gameplay');
  const sfx = useSfx();
  const newest = useWorld((s) => s.toasts[s.toasts.length - 1]);
  useEffect(() => {
    const id = newest && SOUND[newest.entry.kind];
    if (id) sfx(id);
  }, [newest, sfx]);
}

function Game({ slot }: { slot: string }) {
  const t = useTranslations('world');
  const router = useRouter();
  const { status, world, planet, selected, page, menu, interludes, open, detail } = useWorld();
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    void open(slot);
    return () => {
      const s = useWorld.getState();
      void s.save().catch(() => undefined);
      s.close();
    };
  }, [slot, open]);
  useClock(ready);
  useShortcuts(ready);
  useSoundscape();

  const scene = interludes[0];
  const busy = Boolean(scene || page || menu || world?.dilemma);
  const picked = selected !== null && world && planet && !busy;

  return (
    <main
      className={cn(css.root, 'fixed inset-0 overflow-hidden bg-[#03050c]')}
      data-testid="world-game"
      data-tick={world?.tick}
    >
      <h1 className="sr-only">Aurion</h1>
      {planet && world ? (
        <div className="absolute inset-0" inert={busy}>
          <Stage
            key={detail ?? 'auto'}
            onProgress={setProgress}
            onReady={() => setReady(true)}
            onLost={() => setLost(true)}
          />
        </div>
      ) : null}

      {ready && world && planet ? (
        <div
          className={cn(
            'pointer-events-none absolute inset-0 z-10 transition-opacity duration-500',
            scene && 'opacity-0',
          )}
          inert={busy}
        >
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#03050c]/70 to-transparent"
          />
          <div
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#03050c]/70 to-transparent"
          />
          <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
            <div className="min-w-0 flex-1 sm:flex sm:justify-center sm:pl-[60px]">
              <Ribbon world={world} />
            </div>
            <CornerButtons />
          </div>
          <div
            className={cn(
              'absolute left-2 top-[74px] flex-col gap-2 sm:left-4 sm:top-[94px] sm:flex',
              picked ? 'hidden' : 'flex',
            )}
          >
            <Goals world={world} />
            <Advisor world={world} />
          </div>
          <div className="absolute inset-x-2 top-[134px] flex justify-center sm:top-[94px]">
            <Toasts world={world} />
          </div>
          {picked ? (
            <div className="absolute inset-x-2 bottom-[80px] z-20 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[94px]">
              <PlacePanel key={selected} world={world} planet={planet} cell={selected} />
            </div>
          ) : null}
          <div className="absolute inset-x-2 bottom-2 flex items-end justify-between gap-1 sm:inset-x-4 sm:bottom-4 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
            <div className="sm:justify-self-end">
              <LensDock home={world.nations[0]!.capital} />
            </div>
            <div
              className={cn(
                'absolute bottom-[70px] right-0 sm:static sm:block',
                picked && 'hidden',
              )}
            >
              <Dial world={world} />
            </div>
            <div className="sm:justify-self-start">
              <PageDock />
            </div>
          </div>
        </div>
      ) : null}

      {status === 'failed' || lost ? (
        <Notice text={lost ? t('title.graphicsLost') : t('title.loadFailed')}>
          <Act tone="primary" onClick={() => router.push('/')}>
            {t('title.backHome')}
          </Act>
        </Notice>
      ) : !ready ? (
        <Notice text={t('title.loading')} lit={1 + Math.floor(progress * 6)}>
          <div
            className="mx-auto h-0.5 w-56 overflow-hidden bg-white/10"
            role="progressbar"
            aria-label={t('title.loading')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div
              className="h-full bg-[color:var(--lamp)] transition-[width] duration-300"
              style={{ width: `${Math.max(4, progress * 100)}%` }}
            />
          </div>
        </Notice>
      ) : world && planet ? (
        scene ? (
          <InterludeView key={JSON.stringify(scene)} scene={scene} />
        ) : world.dilemma ? (
          <DilemmaView key={world.dilemma.id} world={world} />
        ) : menu ? (
          <PauseMenu world={world} />
        ) : page ? (
          <PageOverlay world={world} page={page} />
        ) : null
      ) : null}
    </main>
  );
}

function Notice({
  text,
  lit = 1,
  children,
}: {
  text: string;
  lit?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-[radial-gradient(ellipse_at_50%_42%,#131d3a,#03050c_62%)] p-6 text-center">
      <div>
        <PlanetEmblem lit={lit} total={7} size={148} />
        <p className={cn(css.display, 'mb-6 mt-7 text-[30px]')} role="status">
          {text}
        </p>
        {children}
      </div>
    </div>
  );
}
