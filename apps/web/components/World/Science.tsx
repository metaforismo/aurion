'use client';

// Six constellations over a night sky. A star is dark until it is within
// reach, and joins its figure with a line of light once it is understood.

import {
  BRANCHES,
  DISCOVERIES,
  canStudy,
  study,
  type Branch,
  type Discovery,
  type World,
} from '@aurion/engine/genesis';
import { Check, Lock } from '../icons';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { cn } from '../../lib/cn';
import { useWorld } from '../../lib/world/store';
import { useSfx } from '../Audio';
import { Act, Bar, useNumbers } from './kit';
import css from '../ui/astrolabe.module.css';

/** Where each star sits in its own constellation, 0..1. */
const FIGURE: Record<string, [number, number]> = {
  irrigation: [0.5, 0.95],
  medicine: [0.26, 0.6],
  greenhouses: [0.68, 0.66],
  ashseed: [0.76, 0.34],
  genome: [0.46, 0.08],
  tempering: [0.5, 0.94],
  prefab: [0.2, 0.66],
  alloys: [0.82, 0.6],
  automation: [0.2, 0.3],
  nanoforge: [0.62, 0.1],
  longblades: [0.5, 0.95],
  storage: [0.4, 0.66],
  fission: [0.18, 0.4],
  superconductors: [0.74, 0.42],
  fusion: [0.5, 0.07],
  rails: [0.1, 0.72],
  searoutes: [0.42, 0.24],
  drones: [0.42, 0.9],
  maglev: [0.76, 0.78],
  lightgrid: [0.9, 0.3],
  schools: [0.5, 0.94],
  rights: [0.14, 0.6],
  envoys: [0.86, 0.68],
  listeners: [0.8, 0.3],
  union: [0.36, 0.1],
  rockets: [0.12, 0.88],
  stations: [0.42, 0.62],
  mirrors: [0.46, 0.24],
  tether: [0.8, 0.58],
  ringworks: [0.88, 0.1],
};
const TINT: Record<Branch, string> = {
  life: '#9adf8a',
  matter: '#f0a070',
  energy: '#ffd76a',
  bonds: '#7fd0e8',
  people: '#f0a8c4',
  sky: '#b9b0ff',
};
const ORDER: readonly Branch[] = ['life', 'energy', 'sky', 'matter', 'people', 'bonds'];

function place(x: Discovery): [number, number] {
  const i = ORDER.indexOf(x.branch);
  const [u, v] = FIGURE[x.id]!;
  return [((i % 3) + 0.12 + u * 0.76) / 3, (Math.floor(i / 3) + 0.17 + v * 0.7) / 2];
}

export function Science({ world }: { world: World }) {
  const t = useTranslations('world');
  const act = useWorld((s) => s.act);
  const sfx = useSfx();
  const { short, whole } = useNumbers();
  const n = world.nations[0]!;
  const current = n.study.id;
  const [picked, setPicked] = useState<string>(
    current ?? DISCOVERIES.find((x) => canStudy(n, x))?.id ?? 'irrigation',
  );
  const x = DISCOVERIES.find((d) => d.id === picked)!;
  const known = n.tech.includes(picked);
  const open = canStudy(n, x);
  const rate = Math.max(0.1, n.flow.knowledge);
  // A scatter of faint stars, always the same.
  const dust = useMemo(
    () =>
      Array.from({ length: 150 }, (_, i) => ({
        x: (Math.sin(i * 91.7) * 43758.5) % 1,
        y: (Math.sin(i * 47.3) * 24634.6) % 1,
        r: 0.4 + ((i * 7) % 10) / 11,
      })),
    [],
  );
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_310px]">
      <div className={cn(css.plate, css.scroll, 'order-2 overflow-x-auto lg:order-1')}>
        <div className="relative h-[560px] min-w-[860px] bg-[radial-gradient(ellipse_at_30%_20%,rgba(88,74,150,.28),transparent_55%),radial-gradient(ellipse_at_80%_80%,rgba(40,110,130,.24),transparent_55%)] xl:h-[600px]">
          <svg
            aria-hidden
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            {dust.map((s, i) => (
              <circle
                key={i}
                cx={Math.abs(s.x) * 1000}
                cy={Math.abs(s.y) * 600}
                r={s.r}
                fill="#dfe6ff"
                opacity={0.25 + s.r * 0.3}
              />
            ))}
            {DISCOVERIES.flatMap((d) =>
              d.needs.map((from) => {
                const a = DISCOVERIES.find((k) => k.id === from)!;
                const [x0, y0] = place(a);
                const [x1, y1] = place(d);
                const lit = n.tech.includes(from) && n.tech.includes(d.id);
                const reach = n.tech.includes(from);
                return (
                  <line
                    key={`${from}-${d.id}`}
                    x1={x0 * 1000}
                    y1={y0 * 600}
                    x2={x1 * 1000}
                    y2={y1 * 600}
                    stroke={lit ? TINT[d.branch] : '#cfd6ea'}
                    strokeOpacity={
                      a.branch !== d.branch
                        ? 0.16
                        : lit
                          ? 0.95
                          : reach
                            ? 0.42
                            : a.branch === d.branch
                              ? 0.17
                              : 0.07
                    }
                    strokeWidth={lit ? 2 : 1}
                    strokeDasharray={lit ? undefined : '4 5'}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              }),
            )}
          </svg>
          {BRANCHES.map((b) => {
            const i = ORDER.indexOf(b);
            return (
              <p
                key={b}
                className={cn(css.display, 'pointer-events-none absolute text-[19px]')}
                style={{
                  left: `${((i % 3) / 3) * 100 + 1.6}%`,
                  top: `${Math.floor(i / 3) * 50 + 2.4}%`,
                  color: TINT[b],
                }}
              >
                {t(`science.branch.${b}`)}
              </p>
            );
          })}
          {DISCOVERIES.map((d) => {
            const [u, v] = place(d);
            const has = n.tech.includes(d.id);
            const can = canStudy(n, d);
            const now = current === d.id;
            return (
              <button
                key={d.id}
                type="button"
                data-testid={`star-${d.id}`}
                aria-pressed={picked === d.id}
                aria-label={`${t(`tech.${d.id}.name`)}, ${has ? t('science.known') : now ? t('science.studying') : t('science.cost', { n: d.cost })}`}
                onClick={() => {
                  sfx('sfx.click');
                  setPicked(d.id);
                }}
                className={cn(css.star, 'absolute flex w-[104px] flex-col items-center gap-1')}
                style={{
                  left: `${u * 100}%`,
                  top: `${v * 100}%`,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <span
                  aria-hidden
                  className={cn(
                    'grid h-[26px] w-[26px] rotate-45 place-items-center border',
                    now && css.pulse,
                  )}
                  style={{
                    borderColor:
                      picked === d.id
                        ? '#ffffff'
                        : has || can
                          ? TINT[d.branch]
                          : 'rgba(207,214,234,.3)',
                    background: has ? TINT[d.branch] : now ? `${TINT[d.branch]}66` : '#0d1428',
                    boxShadow: has ? `0 0 20px ${TINT[d.branch]}99` : undefined,
                  }}
                >
                  <span className="-rotate-45">
                    {has ? (
                      <Check className="h-3.5 w-3.5 text-[#0d1428]" strokeWidth={3} />
                    ) : !can ? (
                      <Lock className="h-2.5 w-2.5 text-white/40" />
                    ) : (
                      <span
                        className="block h-1.5 w-1.5 rounded-full"
                        style={{ background: TINT[d.branch] }}
                      />
                    )}
                  </span>
                </span>
                <span
                  className={cn(
                    'mt-1 rounded-sm bg-[#0c1226]/80 px-1 text-center text-[12.5px] leading-tight',
                    has || can ? 'text-[color:var(--paper)]' : 'text-[#9aa0b4]',
                  )}
                >
                  {t(`tech.${d.id}.name`)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <section className={cn(css.plate, 'order-1 h-fit p-5 lg:order-2')} aria-live="polite">
        <p className="text-[15px] font-bold" style={{ color: TINT[x.branch] }}>
          {t(`science.branch.${x.branch}`)}
        </p>
        <h2 className={cn(css.display, 'mt-1 text-[28px] leading-tight')}>
          {t(`tech.${picked}.name`)}
        </h2>
        <p className="mt-2 text-[17px] leading-relaxed">{t(`tech.${picked}.what`)}</p>
        <div className={cn(css.rule, 'my-4')} />
        <p className="text-[16px] text-[color:var(--paper-dim)]">
          {known ? (
            t('science.known')
          ) : (
            <>
              {t('science.cost', { n: whole(x.cost) })} ·{' '}
              {t('science.eta', {
                n: Math.ceil(
                  Math.max(0, x.cost - (current === picked || !current ? n.study.points : 0)) /
                    rate,
                ),
              })}
            </>
          )}
        </p>
        {!known && !open ? (
          <p className="mt-2 text-[16px] text-[color:var(--warn)]">
            {t('science.needs', {
              list: x.needs
                .filter((k) => !n.tech.includes(k))
                .map((k) => t(`tech.${k}.name`))
                .join(', '),
            })}
          </p>
        ) : null}
        {current === picked ? (
          <div className="mt-4">
            <p className="mb-1.5 flex justify-between text-[16px]">
              <span className="text-[color:var(--lamp)]">{t('science.studying')}</span>
              <span className="font-mono text-[14px]">
                {short(n.study.points)}/{x.cost}
              </span>
            </p>
            <Bar value={n.study.points / x.cost} tone="brass" label={t('science.studying')} />
          </div>
        ) : !known && open ? (
          <Act
            tone="primary"
            className="mt-4 w-full"
            data-testid="study"
            onClick={() => sfx(act((w) => study(w, picked)) ? 'sfx.research-start' : 'sfx.error')}
          >
            {t('science.study')}
          </Act>
        ) : null}
        <p className="mt-4 text-[15px] text-[color:var(--paper-dim)]">
          {t('science.rate', { n: Number(n.flow.knowledge.toFixed(1)) })}
        </p>
      </section>
    </div>
  );
}
