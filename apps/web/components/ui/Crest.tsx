// A nation's arms on a brass-rimmed shield. Decorative: the name is beside it.

import { useId, type ReactNode } from 'react';

import { armsOf, type Charge, type Division } from '../../lib/crest';
import { cn } from '../../lib/cn';

// The shield is drawn in a 40 × 46 box, the field between 3 and 37.
const SHIELD = 'M20 2.5C25 5 31 6 37 5.6V23C37 33 30 40 20 44C10 40 3 33 3 23V5.6C9 6 15 5 20 2.5Z';

const DIVIDED: Record<Division, string> = {
  plain: '',
  pale: 'M20 0H40V46H20Z',
  fess: 'M0 17H40V29H0Z',
  bend: 'M0 0H9L40 34V46H34L0 9Z',
  chevron: 'M20 17L40 35V46L20 28L0 46V35Z',
  quarterly: 'M20 0H40V22H20ZM0 22H20V46H0Z',
  chief: 'M0 0H40V14H0Z',
  pile: 'M4 0H36L20 38Z',
};

const star = (points: number, outer: number, inner: number) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (i / points) * Math.PI - Math.PI / 2;
    return `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  }).join('') + 'Z';

/** Charges, each about 18 across and centred on nothing. */
const CHARGE: Record<Charge, ReactNode> = {
  star: <path d={star(5, 9.5, 4)} />,
  sun: (
    <>
      <path d={star(12, 9.5, 5.6)} />
      <circle r="3.4" fill="#000" fillOpacity="0.22" />
    </>
  ),
  tower: (
    <path
      fillRule="evenodd"
      d="M-7-9H-4V-6.5H-1.5V-9H1.5V-6.5H4V-9H7V-3H5V6H7V9H-7V6H-5V-3H-7ZM-1.8 9H1.8V3.4A1.8 1.8 0 0 0-1.8 3.4Z"
    />
  ),
  waves: (
    <path d="M-10-5Q-7.500-8-5-5T0-5T5-5T10-5V-2Q7.500 1 5-2T0-2T-5-2T-10-2ZM-10 3Q-7.500 0-5 3T0 3T5 3T10 3V6Q7.500 9 5 6T0 6T-5 6T-10 6Z" />
  ),
  mountain: (
    <path
      d="M-10 8L-3-7L.5 0L3-4L10 8ZM-3-7L-5.200-2.300L-3-3.600L-1.300-2.400Z"
      fillRule="evenodd"
    />
  ),
  tree: <path d="M0-10L6-2.500H3.500L8 4H1.500V9H-1.500V4H-8L-3.500-2.500H-6Z" />,
  crescent: <path d="M4.500-8.500A9.500 9.500 0 1 0 4.500 8.500A7.200 7.200 0 1 1 4.500-8.500Z" />,
  anchor: (
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      d="M0-4V9M-5-1.500H5M-8 3C-7 7.500-3.500 9 0 9S7 7.500 8 3M0-4A2.400 2.400 0 1 1 .01-4"
    />
  ),
  sheaf: (
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      d="M0 9V-9M-3 9C-1-1-4-4-7-7M3 9C1-1 4-4 7-7M-4.500 2.500H4.500"
    />
  ),
  key: (
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      d="M0-2V9M0 8.500H4.500M0 4.500H3.500M0-2A3.600 3.600 0 1 1 .01-2"
    />
  ),
  bird: (
    <path d="M0 8L-2 1C-5 2-8 0-10-6C-6-3.500-3-4-1.500-5.500L0-8.500L1.500-5.500C3-4 6-3.500 10-6C8 0 5 2 2 1Z" />
  ),
  lamp: (
    <path
      fillRule="evenodd"
      d="M-1.500-10H1.500V-8H5V-6H-5V-8H-1.500ZM-4.500-5H4.500L6 6H-6ZM0-2.500C2.500 0 2.500 3.500 0 3.500S-2.500 0 0-2.500ZM-5 7H5V9H-5Z"
    />
  ),
};

/** Where the charge sits and how large, so that it stands clear of the field. */
const SEAT: Record<Division, string> = {
  plain: 'translate(20 21) scale(1.05)',
  pale: 'translate(20 21)',
  fess: 'translate(20 23) scale(0.58)',
  bend: 'translate(20 21) scale(0.95)',
  chevron: 'translate(20 13.500) scale(0.62)',
  quarterly: 'translate(20 21.500)',
  chief: 'translate(20 27) scale(0.92)',
  pile: 'translate(20 15) scale(0.78)',
};

export function Crest({
  id,
  color,
  size = 40,
  className,
}: {
  /** The nation's id: decides the arms. */
  id: string;
  color: string;
  /** Height in pixels. */
  size?: number;
  className?: string;
}) {
  const uid = useId();
  const arms = armsOf(id, color);
  // On the second colour the charge takes the nation's own, or it would vanish.
  const ground = arms.division === 'fess' || arms.division === 'pile' ? arms.second : color;
  const ink = ground === color ? arms.metal : arms.second === '#16203f' ? '#ffe9b0' : color;
  return (
    <svg
      aria-hidden
      viewBox="0 0 40 46"
      width={(size * 40) / 46}
      height={size}
      className={cn('shrink-0 drop-shadow-[0_3px_4px_rgba(0,0,0,0.5)]', className)}
    >
      <defs>
        <clipPath id={`${uid}c`}>
          <path d={SHIELD} />
        </clipPath>
        <linearGradient id={`${uid}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0bf" />
          <stop offset="0.45" stopColor="#c08a35" />
          <stop offset="0.6" stopColor="#f0cd7c" />
          <stop offset="1" stopColor="#7a5118" />
        </linearGradient>
        <linearGradient id={`${uid}l`} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${uid}c)`}>
        <path d="M0 0H40V46H0Z" fill={color} />
        <path d={DIVIDED[arms.division]} fill={arms.second} />
        <g
          transform={SEAT[arms.division]}
          fill={ink}
          color={ink}
          stroke="#0a1022"
          strokeOpacity="0.55"
          strokeWidth={arms.division === 'plain' || arms.division === 'chief' ? 0 : 1.2}
          paintOrder="stroke"
        >
          {CHARGE[arms.charge]}
        </g>
        <path d="M0 0H40V46H0Z" fill={`url(#${uid}l)`} />
      </g>
      <path d={SHIELD} fill="none" stroke={`url(#${uid}r)`} strokeWidth="2.6" />
    </svg>
  );
}
