'use client';

// The other nations: who they are, what they think, what can be asked of
// them in daylight and what can only be taken in the dark.

import {
  GIFT,
  MISSION_COST,
  PACT_AT,
  gift,
  mission,
  missionOdds,
  player,
  setPact,
  type Mission,
  type Nation,
  type World,
} from '@aurion/engine/genesis';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { cn } from '../../lib/cn';
import { NATION_COLORS } from '../../lib/world/settle';
import { useWorld } from '../../lib/world/store';
import { useSfx } from '../Audio';
import { Act, Fact, useNumbers } from './kit';
import css from '../ui/astrolabe.module.css';

/** A crest of its own for each nation. */
export function Crest({ nation, size = 56 }: { nation: number; size?: number }) {
  const c = NATION_COLORS[nation] ?? '#fff';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <path
        d="M32 2 60 16v20c0 14-12 22-28 26C16 58 4 50 4 36V16Z"
        fill="#0d1428"
        stroke={c}
        strokeWidth="2"
      />
      <g fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        {nation === 0 ? (
          <>
            <circle cx="32" cy="30" r="8" fill={c} />
            <path d="M32 13v4M32 43v4M15 30h4M45 30h4M20 18l3 3M41 39l3 3M44 18l-3 3M23 39l-3 3" />
          </>
        ) : nation === 1 ? (
          <>
            <path d="M31 14v25M31 16c10 4 13 12 13 19H31M31 20c-7 4-10 9-11 15h11" />
            <path d="M16 43c5 5 9-2 14 2s9 2 17-2" />
          </>
        ) : nation === 2 ? (
          <>
            <path d="M14 40 27 22l7 9 5-6 11 15Z" fill={c} fillOpacity=".25" />
            <circle cx="42" cy="17" r="4" fill={c} />
            <path d="M20 46h25" />
          </>
        ) : (
          <path d="M32 12v36M18 20l28 20M46 20 18 40M32 18l-5-4M32 18l5-4M32 42l-5 4M32 42l5 4" />
        )}
      </g>
    </svg>
  );
}

const MISSIONS: readonly Mission[] = ['learn', 'sabotage', 'whisper'];

export function Powers({ world }: { world: World }) {
  const t = useTranslations('world');
  const { percent } = useNumbers();
  const error = useWorld((s) => s.error);
  const others = world.nations.filter((n) => n.id !== 0 && n.alive);
  const ranked = world.nations.filter((n) => n.alive).sort((a, b) => b.light - a.light);
  const top = Math.max(0.1, ...ranked.map((n) => n.light));
  return (
    <div className="space-y-7">
      <section className={cn(css.plate, 'p-5')}>
        <h2 className={cn(css.display, 'mb-3 text-2xl')}>{t('powers.ranking')}</h2>
        <ol className="space-y-2.5">
          {ranked.map((n) => (
            <li
              key={n.id}
              className="grid grid-cols-[96px_1fr_56px] items-center gap-3 text-[16px]"
            >
              <span className={cn(n.id === 0 && 'font-bold')}>{t(`nation.${n.key}`)}</span>
              <span className="h-3">
                <span
                  className="block h-full rounded-r-[4px]"
                  style={{ width: `${(n.light / top) * 100}%`, background: NATION_COLORS[n.id] }}
                />
              </span>
              <span className="text-right font-mono text-[15px]">{percent(n.light)}</span>
            </li>
          ))}
        </ol>
      </section>
      {error ? (
        <p role="alert" className="text-[16px] text-[color:var(--bad)]">
          {t(`error.${error.id}`)}
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        {others.map((n) => (
          <Rival key={n.id} world={world} n={n} />
        ))}
      </div>
    </div>
  );
}

function Rival({ world, n }: { world: World; n: Nation }) {
  const t = useTranslations('world');
  const { percent } = useNumbers();
  const act = useWorld((s) => s.act);
  const set = useWorld((s) => s.set);
  const fly = useWorld((s) => s.fly);
  const select = useWorld((s) => s.select);
  const sfx = useSfx();
  const [last, setLast] = useState<{ ok: boolean; at: number } | null>(null);
  const me = player(world);
  const odds = missionOdds(world, n.id);
  const mine = world.districts.filter((d) => d.nation === n.id);
  const o = Math.round(n.opinion);
  return (
    <article
      className={cn(css.plate, 'flex flex-col p-5')}
      style={{ borderTopColor: NATION_COLORS[n.id] }}
    >
      <div className="flex items-center gap-3">
        <Crest nation={n.id} />
        <div>
          <h2 className={cn(css.display, 'text-2xl leading-tight')}>{t(`nation.${n.key}`)}</h2>
          <p className="text-[15px] text-[color:var(--lamp)]">{t(`powers.pact.${n.pact}`)}</p>
        </div>
      </div>
      <p className="mt-3 text-[16px] leading-relaxed text-[color:var(--paper-dim)]">
        {t(`nation.${n.key}Who`)}
      </p>
      <div className="mt-4">
        <p className="mb-1.5 flex justify-between text-[16px]">
          <span>{t('powers.opinion')}</span>
          <span className="font-mono">{o > 0 ? `+${o}` : o}</span>
        </p>
        <div
          className="relative h-[5px] rounded-full bg-white/10"
          role="meter"
          aria-label={t('powers.opinion')}
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={o}
        >
          <span
            className="absolute inset-y-0 rounded-full"
            style={{
              left: `${o < 0 ? 50 + o / 2 : 50}%`,
              width: `${Math.abs(o) / 2}%`,
              background: o < 0 ? 'var(--bad)' : 'var(--good)',
            }}
          />
          <span aria-hidden className="absolute -inset-y-1 left-1/2 w-px bg-white/60" />
        </div>
      </div>
      <div className="mt-3">
        <Fact name={t('powers.people')}>
          {t('hud.thousand', { n: Math.round(mine.reduce((a, d) => a + d.pop, 0)) })}
        </Fact>
        <Fact name={t('powers.districts')}>{mine.length}</Fact>
        <Fact name={t('powers.tech')}>{n.tech.length}</Fact>
      </div>
      <div className={cn(css.rule, 'my-3')} />
      <div className="grid gap-2">
        <Act
          disabled={me.coins < GIFT}
          onClick={() => sfx(act((w) => gift(w, n.id)) ? 'sfx.coin' : 'sfx.error')}
        >
          {t('powers.gift')} · {GIFT}
        </Act>
        {n.pact === 'none' ? (
          (['trade', 'alliance'] as const).map((p) => (
            <Act
              key={p}
              tone={o >= PACT_AT[p] ? 'primary' : undefined}
              disabled={o < PACT_AT[p]}
              onClick={() => sfx(act((w) => setPact(w, n.id, p)) ? 'sfx.treaty' : 'sfx.error')}
            >
              {t(`powers.pact.${p}`)}
              {o < PACT_AT[p] ? (
                <span className="font-normal text-[color:var(--paper-dim)]">
                  ({t('powers.needsOpinion', { n: PACT_AT[p] })})
                </span>
              ) : null}
            </Act>
          ))
        ) : (
          <>
            {n.pact === 'trade' && o >= PACT_AT.alliance ? (
              <Act
                tone="primary"
                onClick={() =>
                  sfx(act((w) => setPact(w, n.id, 'alliance')) ? 'sfx.treaty' : 'sfx.error')
                }
              >
                {t('powers.pact.alliance')}
              </Act>
            ) : null}
            <Act tone="danger" onClick={() => act((w) => setPact(w, n.id, 'none'))}>
              {t('powers.breakPact')}
            </Act>
          </>
        )}
        {n.pact !== 'embargo' ? (
          <Act tone="danger" onClick={() => act((w) => setPact(w, n.id, 'embargo'))}>
            {t('powers.pact.embargo')}
          </Act>
        ) : null}
        <Act
          onClick={() => {
            set({ page: null });
            select(n.capital);
            fly(n.capital, 44);
          }}
        >
          {t('powers.fly')}
        </Act>
      </div>
      <h3 className={cn(css.display, 'mb-2 mt-5 flex items-baseline justify-between text-[20px]')}>
        {t('powers.missions')}
        {odds > 0 ? (
          <span className="font-sans text-[15px] text-[color:var(--paper-dim)]">
            {t('powers.odds', { n: Math.round(odds * 100) })}
          </span>
        ) : null}
      </h3>
      {odds === 0 ? (
        <p className="text-[16px] text-[color:var(--paper-dim)]">{t('powers.noBastion')}</p>
      ) : (
        <div className="grid gap-1.5">
          {MISSIONS.map((m) => (
            <button
              key={m}
              type="button"
              className={cn(
                css.card,
                'flex items-center justify-between px-3 py-2 text-[16px] disabled:opacity-50',
              )}
              disabled={me.coins < MISSION_COST[m]}
              onClick={() => {
                const out = act((w) => mission(w, n.id, m));
                if (!out) return;
                setLast({ ok: Boolean(out.success), at: Date.now() });
                sfx(out.success ? 'sfx.spy-success' : 'sfx.spy-detected');
              }}
            >
              <span>{t(`powers.mission.${m}`)}</span>
              <span className="font-mono text-[14px] text-[color:var(--paper-dim)]">
                {MISSION_COST[m]}
              </span>
            </button>
          ))}
        </div>
      )}
      {last ? (
        <p
          key={last.at}
          role="status"
          className={cn(css.rise, 'mt-2 text-[16px]')}
          style={{ color: last.ok ? 'var(--good)' : 'var(--bad)' }}
        >
          {t(last.ok ? 'event.spyOk' : 'event.spyNo', { nation: t(`nation.${n.key}`) })}
        </p>
      ) : null}
      <span className="sr-only">{percent(n.light)}</span>
    </article>
  );
}
