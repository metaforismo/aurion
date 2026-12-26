'use client';

// The way back up: five works in orbit, each on its own circle round the
// planet, drawn as far as they have been built.

import { ORBIT, launch, launchIssue, type World } from '@aurion/engine/genesis';
import { Check, Rocket } from '../icons';
import { useTranslations } from 'next-intl';

import { cn } from '../../lib/cn';
import { useWorld } from '../../lib/world/store';
import { useSfx } from '../Audio';
import { Act } from './kit';
import css from '../ui/astrolabe.module.css';

const RADII = [92, 122, 152, 184, 220];

export function Sky({ world }: { world: World }) {
  const t = useTranslations('world');
  const act = useWorld((s) => s.act);
  const set = useWorld((s) => s.set);
  const sfx = useSfx();
  const { stage, progress } = world.orbit;
  const issue = launchIssue(world);
  const light = Math.max(0, Math.min(1, world.nations[0]!.light));
  return (
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_440px]">
      <div className="relative mx-auto w-full max-w-[620px]">
        <svg viewBox="0 0 480 480" role="img" aria-label={t('page.sky')} className="w-full">
          <defs>
            <radialGradient id="sky-globe" cx="34%" cy="30%" r="80%">
              <stop offset="0%" stopColor="#8fc7d8" />
              <stop offset="38%" stopColor="#2f6f8e" />
              <stop offset="78%" stopColor="#0e2036" />
              <stop offset="100%" stopColor="#060b16" />
            </radialGradient>
          </defs>
          <circle cx="240" cy="240" r="72" fill="#6db6d6" opacity=".14" />
          <circle cx="240" cy="240" r="62" fill="url(#sky-globe)" />
          {Array.from({ length: Math.round(light * 34) }, (_, i) => {
            const a = i * 2.399;
            const r = Math.sqrt((i + 0.5) / 34) * 52;
            return (
              <circle
                key={i}
                cx={(246 + Math.cos(a) * r).toFixed(1)}
                cy={(246 + Math.sin(a) * r).toFixed(1)}
                r="1.5"
                fill="#ffd98f"
              />
            );
          })}
          {ORBIT.map((o, i) => {
            const r = RADII[i]!;
            const len = 2 * Math.PI * r;
            const share = i < stage ? 1 : i === stage ? progress / o.launches : 0;
            const now = i === stage;
            return (
              <g key={o.id} transform={`rotate(${-90 + i * 24} 240 240)`}>
                <circle
                  cx="240"
                  cy="240"
                  r={r}
                  fill="none"
                  stroke="#e6bd72"
                  strokeOpacity={now ? 0.7 : 0.34}
                  strokeDasharray="2 6"
                />
                <circle
                  cx="240"
                  cy="240"
                  r={r}
                  fill="none"
                  stroke="#ffd98f"
                  strokeWidth={o.id === 'ring' ? 6 : 2.5}
                  strokeDasharray={`${len * share} ${len}`}
                  style={{
                    transition: 'stroke-dasharray 900ms ease',
                    filter: 'drop-shadow(0 0 5px rgba(255,217,143,.8))',
                  }}
                />
                {Array.from({ length: i < stage ? o.launches : now ? progress : 0 }, (_, k) => {
                  const a = ((k + 1) / o.launches) * Math.PI * 2;
                  return (
                    <rect
                      key={k}
                      x={-4}
                      y={-4}
                      width="8"
                      height="8"
                      fill="#fff3d2"
                      stroke="#0a0f1d"
                      strokeWidth="1.5"
                      transform={`translate(${(240 + Math.cos(a) * r).toFixed(1)} ${(240 + Math.sin(a) * r).toFixed(1)}) rotate(45)`}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <div>
        <ol className="space-y-2.5">
          {ORBIT.map((o, i) => {
            const done = i < stage;
            const now = i === stage;
            return (
              <li
                key={o.id}
                className={cn(css.card, now && css.cardOn, 'p-4', !done && !now && 'opacity-70')}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className={cn(css.display, 'text-xl')}>{t(`sky.${o.id}.name`)}</h2>
                  <span className="shrink-0 text-[14px] text-[color:var(--paper-dim)]">
                    {done ? (
                      <span className="inline-flex items-center gap-1 text-[color:var(--good)]">
                        <Check aria-hidden className="h-3.5 w-3.5" />
                        {t('sky.done')}
                      </span>
                    ) : now ? (
                      t('sky.launches', { n: progress, total: o.launches })
                    ) : (
                      t('sky.locked')
                    )}
                  </span>
                </div>
                <p className="mt-0.5 text-[16px] text-[color:var(--paper-dim)]">
                  {t(`sky.${o.id}.what`)}
                </p>
                {now ? (
                  <>
                    <p className="mt-3 text-[15px]">
                      {t('sky.each', { coins: o.coins, materials: o.materials, goods: o.goods })}
                    </p>
                    <Act
                      tone={issue ? undefined : 'primary'}
                      className="mt-2.5 w-full"
                      disabled={issue !== null}
                      data-testid="launch"
                      onClick={() => {
                        if (act((w) => launch(w))) {
                          sfx('sfx.launch');
                          set({ page: null });
                        }
                      }}
                    >
                      <Rocket aria-hidden className="h-4 w-4" />
                      {issue === 'tech'
                        ? `${t('science.needs', { list: t(`tech.${o.tech}.name`) })}`
                        : issue
                          ? t(`error.${issue}`)
                          : t('sky.launch')}
                    </Act>
                  </>
                ) : null}
              </li>
            );
          })}
        </ol>
        {stage >= ORBIT.length ? (
          <p className={cn(css.display, 'mt-4 text-[20px] text-[color:var(--lamp)]')}>
            {t('sky.allDone')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
