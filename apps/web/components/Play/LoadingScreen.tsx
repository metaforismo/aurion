// While a game is read back from the device: the world it will open on, and
// an astrolabe turning over it.

import { useTranslations } from 'next-intl';

import { Vista } from '../Menu/Vista';
import css from './loading.module.css';

const TICKS = Array.from({ length: 72 }, (_, i) => i);

export function LoadingScreen() {
  const t = useTranslations('play');
  const tApp = useTranslations('app');
  return (
    <main className="relative flex h-[100dvh] flex-col items-center justify-end overflow-hidden bg-[#040710] pb-[14vh] text-fg">
      <Vista name="atlas" />
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(4,7,16,0.15),rgba(4,7,16,0.82)_75%)]"
      />
      <svg aria-hidden viewBox="-50 -50 100 100" className="relative h-28 w-28 text-accent">
        <circle r="48" fill="rgba(8,12,24,0.72)" stroke="currentColor" strokeOpacity="0.5" />
        <g className={css.slow}>
          {TICKS.map((i) => (
            <path
              key={i}
              d={i % 6 === 0 ? 'M0-46V-39' : 'M0-46V-43'}
              transform={`rotate(${i * 5})`}
              stroke="currentColor"
              strokeOpacity={i % 6 === 0 ? 0.9 : 0.45}
              strokeWidth="0.8"
            />
          ))}
        </g>
        <g className={css.fast} fill="none" stroke="currentColor">
          <ellipse rx="32" ry="12" strokeOpacity="0.85" />
          <ellipse rx="32" ry="12" transform="rotate(60)" strokeOpacity="0.5" />
          <ellipse rx="32" ry="12" transform="rotate(120)" strokeOpacity="0.5" />
          <circle cx="32" r="2.6" fill="#ffe3a6" stroke="none" />
        </g>
        <circle r="6" fill="#ffd98f" />
      </svg>
      <p className="relative mt-5 font-display text-4xl font-normal [font-size-adjust:none]">
        {tApp('name')}
      </p>
      <p role="status" className="relative mt-1.5 text-base text-fg-muted">
        {t('loadingState')}
      </p>
    </main>
  );
}
