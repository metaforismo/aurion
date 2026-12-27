'use client';

// HUD readout for the long game: the civilisation's Kardashev rating with a
// thin bar toward the next type. Clicking it opens the Cosmos panel.

import { useTranslations } from 'next-intl';
import { kardashevType } from '@aurion/engine';

import { useGameStore } from '../../lib/store';

import { Gauge } from './Gauge';

export function KardashevBadge() {
  const t = useTranslations('cosmos.kardashev');
  const rating = useGameStore((s) => s.state?.cosmos?.kardashev);
  const building = useGameStore((s) => s.state?.cosmos?.active.length ?? 0);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);
  if (rating === undefined) return null;

  const type = kardashevType(rating);
  const next = type === 0 ? 1 : type === 1 ? 2 : 3;
  const prev = type === 0 ? 0.7 : type;
  const progress = Math.max(0.04, Math.min(1, (rating - prev) / (next - prev)));

  return (
    <Gauge
      data-testid="hud-kardashev"
      onClick={() => setSelectedPanel('cosmos')}
      title={t('hudHint')}
      aria-label={`${t('title')}: ${rating.toFixed(2)} — ${t(`type.${type}`)}`}
      emblem="orbit"
      spin={building > 0}
      level={progress}
      glow="#7fd0ff"
      value={rating.toFixed(2)}
      caption={t('short')}
    />
  );
}

export default KardashevBadge;
