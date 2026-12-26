'use client';

// Central stage of the play screen: the world the player is looking at
// (Earth, Moon, Mars or the whole system) plus the view switcher and the
// selected-country card that float over it.

import { Earth, Moon, Orbit, type Glyph } from '../icons';
import { useTranslations } from 'next-intl';
import { settledBodies } from '@aurion/engine';

import { cn } from '../../lib/cn';
import { useGameStore, type MapView } from '../../lib/store';

import CountryCard from './CountryCard';
import GlobeMap from './GlobeMap';
import OffworldView from './OffworldView';
import SystemView from './SystemView';
import { useStageInsets } from './useStageInsets';

/** A small filled disc reads as "a planet" better than any stock icon. */
function MarsGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="9" cy="10" r="1.6" fill="currentColor" />
      <circle cx="14.5" cy="14.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

const VIEWS: readonly { id: MapView; icon: Glyph | typeof MarsGlyph }[] = [
  { id: 'earth', icon: Earth },
  { id: 'moon', icon: Moon },
  { id: 'mars', icon: MarsGlyph },
  { id: 'system', icon: Orbit },
];

export default function MapStage() {
  const t = useTranslations('globe');
  const view = useGameStore((s) => s.mapView);
  const setMapView = useGameStore((s) => s.setMapView);
  const cosmos = useGameStore((s) => s.state?.cosmos);
  const settled = cosmos ? settledBodies(cosmos) : ['earth'];
  const insets = useStageInsets();

  return (
    <div className="absolute inset-0">
      {view === 'earth' ? <GlobeMap insets={insets} /> : null}
      {view === 'moon' || view === 'mars' ? <OffworldView body={view} /> : null}
      {view === 'system' ? <SystemView /> : null}

      {/* View switcher — where am I looking? */}
      <div
        role="radiogroup"
        aria-label={t('views.label')}
        data-testid="view-switch"
        // Over the world and under the clock: words and a lit line, no box.
        className="absolute top-[4.6rem] z-10 flex -translate-x-1/2 rounded-full bg-[rgba(8,12,26,0.5)] px-2 pt-0.5 shadow-[0_0_18px_8px_rgba(8,12,26,0.5)] lg:top-[5.1rem]"
        style={{ left: 'var(--stage-center, 50%)' }}
      >
        {VIEWS.map(({ id, icon: Icon }) => {
          const active = view === id;
          const present = id !== 'system' && id !== 'earth' && settled.includes(id);
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`view-${id}`}
              onClick={() => setMapView(id)}
              className={cn(
                'relative flex items-center gap-1.5 px-3 pb-2 pt-1 text-[14px] font-bold transition-colors [text-shadow:0_1px_4px_rgba(0,0,0,0.95)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                active
                  ? 'text-accent-strong after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-accent after:shadow-[0_0_10px_var(--color-accent)]'
                  : 'text-[#ddd5c3] hover:text-white',
              )}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden />
              <span>{t(`views.${id}`)}</span>
              {present ? (
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success" />
              ) : null}
            </button>
          );
        })}
      </div>

      {view === 'earth' ? (
        <div
          className="pointer-events-none absolute bottom-[5.75rem] z-10 -translate-x-1/2 lg:bottom-[7rem]"
          style={{ left: 'var(--stage-center, 50%)' }}
        >
          <CountryCard />
        </div>
      ) : null}
    </div>
  );
}
