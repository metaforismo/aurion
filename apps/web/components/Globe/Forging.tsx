'use client';

// Shown over the stage while the living Earth is being raised.

import { useTranslations } from 'next-intl';

import css from '../ui/astrolabe.module.css';
import { PlanetEmblem } from '../World/PlanetEmblem';
import { cn } from '../../lib/cn';

export function Forging({ share }: { share: number }) {
  const t = useTranslations('globe');
  return (
    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_50%_42%,#131d3a,#03050c_62%)] text-center">
      <div>
        <PlanetEmblem lit={1 + Math.floor(share * 6)} total={7} size={132} />
        <p className={cn(css.display, 'mb-5 mt-6 text-[26px]')} role="status">
          {t('forging')}
        </p>
        <div
          className="mx-auto h-0.5 w-56 overflow-hidden bg-white/10"
          role="progressbar"
          aria-label={t('forging')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
        >
          <div
            className="h-full bg-[color:var(--lamp)] transition-[width] duration-300"
            style={{ width: `${Math.max(4, share * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
