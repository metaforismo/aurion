// The mark of the story: a dark world inside a broken ring of seven lights.

export function PlanetEmblem({
  lit,
  total,
  size = 92,
}: {
  lit: number;
  total: number;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="mx-auto block">
      <circle cx="50" cy="50" r="48.5" fill="none" stroke="#e6bd72" strokeOpacity=".28" />
      <circle cx="50" cy="50" r="34" fill="none" stroke="#e6bd72" strokeOpacity=".28" />
      {Array.from({ length: 56 }, (_, i) => {
        const a = (i / 56) * Math.PI * 2;
        const r = i % 8 === 0 ? 31.5 : 33;
        return (
          <path
            key={i}
            d={`M${(50 + Math.cos(a) * 34).toFixed(2)} ${(50 + Math.sin(a) * 34).toFixed(2)}L${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`}
            stroke="#e6bd72"
            strokeOpacity=".5"
            strokeWidth=".6"
          />
        );
      })}
      <circle cx="50" cy="50" r="27" fill="#0d1428" stroke="#e6bd72" strokeOpacity=".75" />
      <path
        d="M27 40c6-3 9 1 14-1s4-8 11-9M24 54c7 2 9-3 15 0s3 9 10 10 6 6 5 12M58 28c-1 5 4 5 5 9s-4 6-1 10 9 1 13 3"
        fill="none"
        stroke="#e6bd72"
        strokeOpacity=".42"
        strokeWidth=".8"
        strokeLinecap="round"
      />
      <path d="M50 23a27 27 0 0 1 0 54c13-15 13-39 0-54Z" fill="#e6bd72" fillOpacity=".24" />
      {Array.from({ length: total }, (_, i) => {
        const a = (i / total) * Math.PI * 2 - Math.PI / 2;
        const g = Math.PI / total - 0.09;
        const p = (x: number) =>
          `${(50 + Math.cos(x) * 41).toFixed(2)} ${(50 + Math.sin(x) * 41).toFixed(2)}`;
        const on = i < lit;
        return (
          <path
            key={i}
            d={`M${p(a - g)}A41 41 0 0 1 ${p(a + g)}`}
            fill="none"
            stroke={on ? '#ffd98f' : '#f4ecdc'}
            strokeOpacity={on ? 1 : 0.2}
            strokeWidth={on ? 4 : 2}
            strokeLinecap="round"
            style={on ? { filter: 'drop-shadow(0 0 4px #ffd98f)' } : undefined}
          />
        );
      })}
    </svg>
  );
}
