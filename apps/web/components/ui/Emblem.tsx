// A small modelled object from `public/art/emblems`, always decorative: the
// words beside it say what it stands for.

import { cn } from '../../lib/cn';
import { emblem } from '../../lib/art';

export function Emblem({
  name,
  className,
  dim,
}: {
  name: string;
  className?: string;
  /** Out of reach for now: drained of colour. */
  dim?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 192 px WebP, nothing to optimise
    <img
      src={emblem(name)}
      alt=""
      width={192}
      height={192}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn(
        'pointer-events-none select-none object-contain drop-shadow-[0_5px_7px_rgba(0,0,0,0.5)] transition-[filter,opacity] duration-300',
        dim && 'opacity-60 brightness-75 grayscale-[0.75]',
        className,
      )}
    />
  );
}
