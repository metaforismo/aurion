'use client';

// What a national work or a megaproject brings, and why it cannot start yet,
// in words. Shared by the panels and by the builder's tray.

import { useTranslations } from 'next-intl';
import {
  ENGINEERS_PER_LEVEL,
  PROTOTYPE_DISCOUNT,
  SKY_SURVEY_DISCOUNT,
  type CosmosProjectDef,
  type CosmosProjectStatus,
  type WorkDef,
} from '@aurion/engine';

export function useWorkEffects(): (def: WorkDef) => string[] {
  const t = useTranslations('works');
  return (def) => {
    const fx = def.effects;
    const out: string[] = [];
    if (fx.research) out.push(t('fx.research', { n: fx.research }));
    if (fx.gdpMul) out.push(t('fx.gdp', { n: Math.round((fx.gdpMul - 1) * 1000) / 10 }));
    if (fx.popularity) out.push(t('fx.popularity', { n: fx.popularity }));
    if (fx.spies) out.push(t('fx.spies', { n: fx.spies }));
    if (fx.kardashev) out.push(t('fx.kardashev'));
    if (def.id === 'university')
      out.push(t('fx.engineers', { n: Math.round(ENGINEERS_PER_LEVEL * 100) }));
    if (def.id === 'fusion_lab')
      out.push(t('fx.prototype', { n: Math.round(PROTOTYPE_DISCOUNT * 100) }));
    if (def.id === 'observatory')
      out.push(t('fx.survey', { n: Math.round(SKY_SURVEY_DISCOUNT * 100) }));
    return out;
  };
}

export function useProjectWords() {
  const t = useTranslations('cosmos');
  return {
    effects(def: CosmosProjectDef): string[] {
      const fx = def.effects;
      const out: string[] = [];
      if (fx.kardashevFloor !== undefined) out.push(t('fx.type', { type: fx.kardashevFloor }));
      if (fx.kardashev)
        out.push(t('fx.kardashev', { v: fx.kardashev.toFixed(fx.kardashev < 0.01 ? 3 : 2) }));
      if (fx.gdpMul) out.push(t('fx.gdp', { v: Math.round((fx.gdpMul - 1) * 100) }));
      if (fx.research) out.push(t('fx.research', { v: fx.research }));
      if (fx.popularity) out.push(t('fx.popularity', { v: fx.popularity }));
      if (fx.slots) out.push(t('fx.slots', { v: fx.slots }));
      if (fx.prestige) out.push(t('fx.prestige', { v: fx.prestige }));
      return out;
    },
    /** Why it cannot start now; null when it can, runs already or is done. */
    obstacle(status: CosmosProjectStatus): string | null {
      if (status.status === 'locked') {
        return status.missingProjects.length > 0
          ? t('lock.requires', {
              list: status.missingProjects.map((id) => t(`projects.${id}.name`)).join(', '),
            })
          : t('lock.spaceTech', { pct: Math.round(status.missingTechShare * 100) });
      }
      if (status.status !== 'available') return null;
      if (!status.slotFree) return t('lock.noSlot');
      return status.affordable ? null : t('lock.funds');
    },
  };
}
