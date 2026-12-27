'use client';

// One measure over the years: a thin line, its last value, and the week
// under the pointer.

import { WEEKS } from '@aurion/engine/genesis';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { cn } from '../../lib/cn';
import { useNumbers } from './kit';
import css from '../ui/astrolabe.module.css';

const W = 420;
const H = 150;
const L = 40;
const B = 20;

export function Trend({
  title,
  points,
}: {
  title: string;
  points: { tick: number; value: number }[];
}) {
  const t = useTranslations('world.hud');
  const { short } = useNumbers();
  const [at, setAt] = useState<number | null>(null);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const top = Math.max(...points.map((p) => p.value), 1) * 1.12;
  const x = (tick: number) =>
    L + ((tick - first.tick) / Math.max(1, last.tick - first.tick)) * (W - L - 12);
  const y = (v: number) => 10 + (1 - v / top) * (H - B - 10);
  const line = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.tick).toFixed(1)} ${y(p.value).toFixed(1)}`)
    .join('');
  const shown = at === null ? last : points[at]!;
  const when = (tick: number) =>
    `${t('year', { n: Math.floor(tick / WEEKS) + 1 })}, ${t('week', { n: (tick % WEEKS) + 1 }).toLowerCase()}`;
  return (
    <figure className={cn(css.card, 'p-3.5')}>
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-[16px] font-bold">{title}</span>
        <span className="text-[14px] text-[color:var(--paper-dim)]">
          <span className="font-mono text-[16px] text-[color:var(--paper)]">
            {short(shown.value)}
          </span>{' '}
          · {when(shown.tick)}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}: ${short(first.value)} → ${short(last.value)}`}
        className="mt-2 w-full touch-none"
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          const share = (((e.clientX - b.left) / b.width) * W - L) / (W - L - 12);
          setAt(Math.max(0, Math.min(points.length - 1, Math.round(share * (points.length - 1)))));
        }}
        onPointerLeave={() => setAt(null)}
      >
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line
              x1={L}
              x2={W - 12}
              y1={y((top / 1.12) * k)}
              y2={y((top / 1.12) * k)}
              stroke="#f4ecdc"
              strokeOpacity={k === 0 ? 0.3 : 0.1}
            />
            <text
              x={L - 6}
              y={y((top / 1.12) * k) + 4}
              textAnchor="end"
              fontSize="11"
              fill="#b9b4aa"
            >
              {short((top / 1.12) * k)}
            </text>
          </g>
        ))}
        <text x={L} y={H - 3} fontSize="11" fill="#b9b4aa">
          {t('year', { n: Math.floor(first.tick / WEEKS) + 1 })}
        </text>
        <text x={W - 12} y={H - 3} fontSize="11" fill="#b9b4aa" textAnchor="end">
          {t('year', { n: Math.floor(last.tick / WEEKS) + 1 })}
        </text>
        <path d={line} fill="none" stroke="#e6bd72" strokeWidth="2" strokeLinejoin="round" />
        {at !== null ? (
          <line
            x1={x(shown.tick)}
            x2={x(shown.tick)}
            y1={10}
            y2={H - B}
            stroke="#f4ecdc"
            strokeOpacity="0.4"
          />
        ) : null}
        <circle
          cx={x(shown.tick)}
          cy={y(shown.value)}
          r="4.5"
          fill="#ffd98f"
          stroke="#0f1730"
          strokeWidth="2"
        />
      </svg>
    </figure>
  );
}
