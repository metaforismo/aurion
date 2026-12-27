'use client';

// The moments that stop the clock: a new chapter, a voice out of a ruin, a
// choice someone has to make, the ending, the game menu.

import { CHAPTERS, ENDING, choose, type World } from '@aurion/engine/genesis';
import { useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';

import { useRouter } from '../../i18n/navigation';
import { cn } from '../../lib/cn';
import { useWorld, type Interlude } from '../../lib/world/store';
import { useSfx } from '../Audio';
import { Act, useModal } from './kit';
import { PlanetEmblem } from './PlanetEmblem';
import css from '../ui/astrolabe.module.css';

function Curtain({
  label,
  onClose,
  children,
  testid,
  open,
}: {
  label: string;
  onClose?: () => void;
  children: ReactNode;
  testid: string;
  /** Leave the planet in view beside the words. */
  open?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useModal(ref, onClose);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      data-testid={testid}
      className={cn(
        open ? css.curtain : css.veil,
        css.fade,
        css.scroll,
        'pointer-events-auto absolute inset-0 z-40 grid overflow-y-auto p-4 outline-none sm:p-8',
      )}
    >
      {children}
    </div>
  );
}

export function InterludeView({ scene }: { scene: Interlude }) {
  const t = useTranslations('world');
  const dismiss = useWorld((s) => s.dismissInterlude);
  const sfx = useSfx();
  const next = () => {
    sfx('sfx.confirm');
    dismiss();
    const s = useWorld.getState();
    if (s.speed === 0 && s.interludes.length === 0) s.setSpeed(1);
  };
  if (scene.kind === 'fragment') {
    return (
      <Curtain label={t('ruin.name')} onClose={next} testid="interlude">
        <figure className="m-auto w-full max-w-2xl text-center">
          <PlanetEmblem lit={scene.n} total={7} />
          <p className={cn(css.caps, 'mt-6')}>{t('ruin.fragment', { n: scene.n })}</p>
          <blockquote
            className={cn(
              css.display,
              css.rise,
              'mt-4 text-pretty text-[23px] leading-relaxed sm:text-[29px]',
            )}
          >
            {t(`fragment.${scene.n}`)}
          </blockquote>
          <Act tone="primary" className="mt-9 min-w-44" data-autofocus onClick={next}>
            {t('chapter.next')}
          </Act>
        </figure>
      </Curtain>
    );
  }
  if (scene.kind === 'ending') {
    return (
      <Curtain label={t(`ending.${scene.choice}Title`)} testid="ending">
        <div className="m-auto w-full max-w-2xl text-center">
          <PlanetEmblem lit={7} total={7} />
          <h1
            className={cn(
              css.display,
              css.rise,
              'mt-6 text-[42px] leading-tight text-[color:var(--lamp)] sm:text-[60px]',
            )}
          >
            {t(`ending.${scene.choice}Title`)}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-[20px] leading-relaxed">
            {t(`ending.${scene.choice}Body`)}
          </p>
          <Act tone="primary" className="mt-9" data-autofocus onClick={next}>
            {t('ending.go')}
          </Act>
        </div>
      </Curtain>
    );
  }
  const i = CHAPTERS.findIndex((c) => c.id === scene.id);
  const before = CHAPTERS[i - 1];
  return (
    <Curtain
      label={t(`chapter.${scene.id}.name`)}
      onClose={i > 0 ? next : undefined}
      open
      testid="interlude"
    >
      <div className="mt-auto w-full max-w-xl self-center pb-6 lg:my-auto lg:ml-[7vw]">
        <p className={css.caps}>{t('hud.chapter', { n: i + 1 })}</p>
        <h1
          className={cn(
            css.display,
            css.rise,
            'mt-2 text-balance text-[44px] leading-[1.05] sm:text-[68px]',
          )}
        >
          {t(`chapter.${scene.id}.name`)}
        </h1>
        <div className={cn(css.rule, 'my-6')} />
        <p className="max-w-xl text-pretty text-[20px] leading-[1.75] text-[#e9e2d2] sm:text-[22px]">
          {t(`chapter.${scene.id}.text`)}
        </p>
        {before && before.coins + before.materials > 0 ? (
          <p className="mt-5 text-[16px] text-[color:var(--lamp)]">
            {t('chapter.reward', { coins: before.coins, materials: before.materials })}
          </p>
        ) : null}
        <Act
          tone="primary"
          className="mt-9 !px-7 !py-3 !text-[18px]"
          data-autofocus
          data-testid="interlude-go"
          onClick={next}
        >
          {i === 0 ? t('chapter.begin') : t('chapter.next')}
        </Act>
      </div>
    </Curtain>
  );
}

export function DilemmaView({ world }: { world: World }) {
  const t = useTranslations('world');
  const act = useWorld((s) => s.act);
  const sfx = useSfx();
  const d = world.dilemma!;
  const last = d.id === ENDING;
  const nation = t(`nation.${world.nations[d.nation ?? 1]?.key ?? 'velmara'}`);
  const at = last ? 'ending' : `dilemma.${d.id}`;
  return (
    <Curtain label={t(`${at}.title`, { nation })} testid="dilemma">
      <div className={cn(css.plate, css.rise, 'm-auto w-full max-w-xl p-6 sm:p-9')}>
        <h1 className={cn(css.display, 'text-balance text-[32px] leading-tight sm:text-[40px]')}>
          {t(`${at}.title`, { nation })}
        </h1>
        <p className="mt-4 text-pretty text-[19px] leading-relaxed text-[#e9e2d2]">
          {t(`${at}.body`, { nation })}
        </p>
        <div className="mt-7 grid gap-2.5 sm:grid-cols-2">
          {(['a', 'b'] as const).map((k, i) => (
            <button
              key={k}
              type="button"
              data-autofocus={i === 0 ? true : undefined}
              data-testid={`choice-${k}`}
              className={cn(css.card, 'p-4')}
              onClick={() => {
                sfx(last ? 'sfx.victory' : 'sfx.confirm');
                act((w) => choose(w, i));
              }}
            >
              <span className={cn(css.display, 'block text-[19px] leading-snug')}>
                {t(`${at}.${k}`)}
              </span>
              {last ? null : (
                <span className="mt-1.5 block text-[15px] text-[color:var(--paper-dim)]">
                  {t(`${at}.${k}Hint`)}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </Curtain>
  );
}

export function PauseMenu({ world }: { world: World }) {
  const t = useTranslations('world');
  const set = useWorld((s) => s.set);
  const save = useWorld((s) => s.save);
  const router = useRouter();
  const sfx = useSfx();
  const [saved, setSaved] = useState(false);
  const detail = useWorld((s) => s.detail);
  const setDetail = useWorld((s) => s.setDetail);
  const close = () => {
    sfx('sfx.panel-close');
    set({ menu: false });
  };
  return (
    <Curtain label={t('hud.menu')} onClose={close} testid="pause-menu">
      <div className="m-auto w-full max-w-sm text-center">
        <PlanetEmblem lit={world.ruins.filter((r) => r.stage === 'open').length} total={7} />
        <h1 className={cn(css.display, 'mt-5 text-[38px] capitalize leading-tight')}>
          {world.seed}
        </h1>
        <p className="mt-1 text-[16px] text-[color:var(--paper-dim)]">
          {t(`mode.${world.mode}`)} · {t('hud.year', { n: Math.floor(world.tick / 48) + 1 })}
        </p>
        <div className="mt-8 grid gap-2.5">
          <Act tone="primary" data-autofocus onClick={close}>
            {t('hud.resume')}
          </Act>
          <Act onClick={() => void save().then(() => setSaved(true))}>
            {saved ? t('hud.saved') : t('hud.save')}
          </Act>
          <Act onClick={() => router.push('/guida')}>{t('title.guide')}</Act>
          <Act onClick={() => router.push('/settings')}>{t('title.settings')}</Act>
          <Act
            data-testid="quit"
            onClick={() =>
              void save()
                .catch(() => undefined)
                .then(() => router.push('/'))
            }
          >
            {t('hud.quit')}
          </Act>
        </div>
        <fieldset className="mt-6">
          <legend className="mx-auto text-[16px] text-[color:var(--paper-dim)]">
            {t('hud.detail')}
          </legend>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {(['low', 'medium', 'high'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={detail === v}
                className={cn(css.card, detail === v && css.cardOn, 'py-2 text-center text-[16px]')}
                onClick={() => setDetail(v)}
              >
                {t(`hud.detail${v === 'low' ? 'Low' : v === 'medium' ? 'Medium' : 'High'}`)}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </Curtain>
  );
}
