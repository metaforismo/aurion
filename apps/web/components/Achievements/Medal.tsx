// A trophy's medal: the ring's metal says the tier, the object struck in the
// middle says what it was won for, a padlock says "not yet".

import type { AchievementDef } from '@aurion/engine';

import { TROPHY_EMBLEM } from '../../lib/art';
import { cn } from '../../lib/cn';
import { Lock } from '../icons';
import { Emblem } from '../ui/Emblem';

export type Tier = AchievementDef['tier'];

export const TIER_ORDER: readonly Tier[] = ['bronze', 'silver', 'gold'];

/** Metal colours — the one place tier is allowed to be decorative. */
export const TIER_COLOR: Record<Tier, string> = {
  bronze: '#d2925f',
  silver: '#c8d2dc',
  gold: '#e8b45a',
};

/** Light and shade of each metal's rim, all the way round. */
const RIM: Record<Tier, string> = {
  bronze: '#f3c79d, #8a4f28 22%, #d9996a 45%, #6f3c1c 68%, #e8b186 88%, #f3c79d',
  silver: '#ffffff, #75808c 22%, #d3dce4 45%, #5c6671 68%, #eef3f7 88%, #ffffff',
  gold: '#fff0bf, #a06d1c 22%, #f0c869 45%, #7d5112 68%, #ffe39a 88%, #fff0bf',
};

export function Medal({
  tier,
  trophy,
  locked = false,
  size = 44,
  className,
}: {
  tier: Tier;
  /** Which trophy: picks the object. Without one it is the tier's own cup. */
  trophy?: string;
  locked?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn('relative grid shrink-0 place-items-center rounded-full', className)}
      style={{
        width: size,
        height: size,
        padding: Math.max(2, size * 0.055),
        background: locked
          ? 'conic-gradient(from 210deg, #55607a, #232b40 25%, #4a5570 50%, #1d2436 75%, #55607a)'
          : `conic-gradient(from 210deg, ${RIM[tier]})`,
        boxShadow: locked
          ? '0 3px 8px rgba(0,0,0,0.45)'
          : `0 3px 8px rgba(0,0,0,0.5), 0 0 ${size * 0.4}px -6px ${TIER_COLOR[tier]}`,
      }}
    >
      <span className="grid h-full w-full place-items-center rounded-full bg-[radial-gradient(circle_at_50%_28%,#33436f,#0a1022_72%)] shadow-[inset_0_2px_5px_rgba(0,0,0,0.7)]">
        <Emblem
          name={(trophy && TROPHY_EMBLEM[trophy]) || 'trophy'}
          dim={locked}
          className="h-[78%] w-[78%]"
        />
      </span>
      {locked && size >= 44 ? (
        <span className="absolute -bottom-0.5 -right-0.5 grid h-[38%] w-[38%] place-items-center rounded-full border border-accent/40 bg-[#0b1122] text-fg-muted">
          <Lock className="h-[58%] w-[58%]" />
        </span>
      ) : null}
    </span>
  );
}
