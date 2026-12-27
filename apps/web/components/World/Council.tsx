'use client';

// The chamber: every seat belongs to a voice, every law shows who would
// stand up for it before it is put to the vote.

import {
  FAVOUR_PRICE,
  LAWS,
  VOICES,
  court,
  lawSlots,
  lawSupport,
  player,
  vote,
  voices,
  type Voice,
  type World,
} from '@aurion/engine/genesis';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { cn } from '../../lib/cn';
import { useWorld } from '../../lib/world/store';
import { useSfx } from '../Audio';
import { Act, Bar } from './kit';
import css from '../ui/astrolabe.module.css';

export const VOICE_COLOR: Record<Voice, string> = {
  hearth: '#d95926',
  roots: '#199e70',
  wit: '#3987e5',
  iron: '#c98500',
};
const ROWS = [11, 15, 19, 23];
const SEATS = ROWS.reduce((a, b) => a + b, 0);

/** Seats in three arcs, handed out from left to right. */
const CHAIRS = ROWS.flatMap((count, r) =>
  Array.from({ length: count }, (_, i) => {
    const a = Math.PI * (1 - i / (count - 1));
    const radius = 92 + r * 27;
    return { x: 200 + Math.cos(a) * radius, y: 188 - Math.sin(a) * radius, turn: i / (count - 1) };
  }),
).sort((a, b) => a.turn - b.turn);

export function Council({ world }: { world: World }) {
  const t = useTranslations('world');
  const act = useWorld((s) => s.act);
  const error = useWorld((s) => s.error);
  const sfx = useSfx();
  const [asked, setAsked] = useState<{ id: string; passed: boolean } | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const vs = voices(world);
  const slots = lawSlots(world);
  // Largest remainders, so that the chairs always add up.
  const raw = VOICES.map((v) => ({
    v,
    share: vs[v].weight * SEATS,
    seats: Math.floor(vs[v].weight * SEATS),
  }));
  let left = SEATS - raw.reduce((a, r) => a + r.seats, 0);
  for (const r of [...raw].sort((a, b) => b.share - b.seats - (a.share - a.seats)))
    if (left-- > 0) r.seats += 1;
  const owner: Voice[] = raw.flatMap((r) => Array<Voice>(r.seats).fill(r.v));
  const support = hot ? lawSupport(world, hot) : null;
  const seen: Partial<Record<Voice, number>> = {};
  const standing = CHAIRS.map((_, i) => {
    const v = owner[i]!;
    seen[v] = (seen[v] ?? 0) + 1;
    const seats = raw.find((r) => r.v === v)!.seats;
    return !support || seen[v]! / seats <= support.by[v] + 0.001;
  });
  const n = player(world);
  return (
    <div className="grid gap-7 lg:grid-cols-[430px_1fr]">
      <section>
        <div className={cn(css.plate, 'px-4 pb-4 pt-5')}>
          <svg viewBox="0 0 400 200" aria-hidden className="w-full">
            {CHAIRS.map((c, i) => (
              <circle
                key={i}
                cx={c.x.toFixed(1)}
                cy={c.y.toFixed(1)}
                r="8.6"
                fill={VOICE_COLOR[owner[i]!]}
                fillOpacity={standing[i] ? 1 : 0.16}
                stroke={VOICE_COLOR[owner[i]!]}
                strokeOpacity={standing[i] ? 0 : 0.7}
                style={{ transition: 'fill-opacity 220ms' }}
              />
            ))}
            <text
              x="200"
              y="180"
              textAnchor="middle"
              fontSize="34"
              fill="#f4ecdc"
              style={{ fontFamily: 'var(--font-marcellus)' }}
            >
              {support ? `${Math.round(support.total * 100)}%` : `${world.laws.length}/${slots}`}
            </text>
          </svg>
          <p className="text-center text-[16px] text-[color:var(--paper-dim)]">
            {support
              ? t(`law.${hot!}.name`)
              : t('council.slots', { used: world.laws.length, total: slots })}
          </p>
        </div>
        <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {VOICES.map((v) => (
            <li
              key={v}
              className={cn(css.card, 'flex flex-col p-3.5')}
              style={{ borderTopColor: VOICE_COLOR[v], borderTopWidth: 2 }}
            >
              <p className={cn(css.display, 'text-[20px]')}>{t(`council.voice.${v}`)}</p>
              <p className="mt-0.5 flex-1 text-[15px] leading-snug text-[color:var(--paper-dim)]">
                {t(`council.who.${v}`)}
              </p>
              <p className="mb-1.5 mt-2 flex justify-between text-[14px] text-[color:var(--paper-dim)]">
                <span>{t('council.seats', { n: Math.round(vs[v].weight * 100) })}</span>
                <span>
                  {t('hud.morale')} {Math.round(vs[v].mood * 100)}%
                </span>
              </p>
              <Bar value={vs[v].mood} />
              <Act
                className="mt-2.5 !min-h-9 !text-[15px]"
                disabled={n.coins < FAVOUR_PRICE || (world.favour[v] ?? 0) >= 0.3}
                onClick={() => sfx(act((w) => court(w, v)) ? 'sfx.coin' : 'sfx.error')}
              >
                {(world.favour[v] ?? 0) > 0
                  ? t('council.favourGot', { n: Math.round((world.favour[v] ?? 0) * 100) })
                  : t('council.favour')}{' '}
                · {FAVOUR_PRICE}
              </Act>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <ul className="space-y-2.5">
          {LAWS.map((law) => {
            const on = world.laws.includes(law.id);
            const s = lawSupport(world, law.id);
            const wait = (world.lawWait[law.id] ?? 0) - world.tick;
            const said = asked?.id === law.id ? asked : null;
            return (
              <li
                key={law.id}
                onPointerEnter={() => setHot(law.id)}
                onPointerLeave={() => setHot(null)}
                className={cn(
                  css.card,
                  on && css.cardOn,
                  'flex flex-col gap-3 p-4 sm:flex-row sm:items-center',
                )}
              >
                <div className="min-w-0 flex-1">
                  <h2 className={cn(css.display, 'text-xl')}>
                    {t(`law.${law.id}.name`)}
                    {on ? (
                      <span className="ml-2 align-middle font-sans text-[14px] font-bold text-[color:var(--lamp)]">
                        {t('council.inForce')}
                      </span>
                    ) : null}
                  </h2>
                  <p className="text-[16px] text-[color:var(--paper-dim)]">
                    {t(`law.${law.id}.what`)}
                    {law.cost > 0
                      ? ` · ${t('council.cost', { n: Math.round(law.cost * n.flow.pop * 10) / 10 })}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-4 sm:w-[300px]">
                  {!on ? (
                    <div className="flex-1">
                      <p className="mb-1 text-[15px]">
                        {t('council.support', { n: Math.round(s.total * 100) })}
                      </p>
                      <div className="relative">
                        <Bar value={s.total} tone={s.total > 0.5 ? 'good' : 'warn'} />
                        <span
                          aria-hidden
                          className="absolute -inset-y-1 left-1/2 w-px bg-white/70"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1" />
                  )}
                  <Act
                    className="min-w-[132px]"
                    tone={
                      !on && wait <= 0 && s.total > 0.5 && world.laws.length < slots
                        ? 'primary'
                        : undefined
                    }
                    disabled={wait > 0 || (!on && world.laws.length >= slots)}
                    onFocus={() => setHot(law.id)}
                    onBlur={() => setHot(null)}
                    onClick={() => {
                      const out = act((w) => vote(w, law.id));
                      if (!out) return sfx('sfx.error');
                      sfx(out.passed ? 'sfx.treaty' : 'sfx.error');
                      if (!on) setAsked({ id: law.id, passed: Boolean(out.passed) });
                    }}
                  >
                    {said && wait > 0 && !on
                      ? t('council.rejected')
                      : on
                        ? t('council.repeal')
                        : t('council.propose')}
                  </Act>
                </div>
                {wait > 0 && !on ? (
                  <p className="text-[14px] text-[color:var(--paper-dim)] sm:hidden">
                    {t('council.wait', { n: wait })}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
        {error ? (
          <p role="alert" className="mt-3 text-[16px] text-[color:var(--bad)]">
            {t(`error.${error.id}`)}
          </p>
        ) : null}
      </section>
    </div>
  );
}
