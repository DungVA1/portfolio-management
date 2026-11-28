// Inline SVG flags: flag emoji render as plain letters ("VN", "US") on Windows.

type FlagProps = { className?: string };

const star = (cx: number, cy: number, outer: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : outer * 0.382;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');

const VN_STAR = star(15, 10.4, 6);

export function FlagVN({ className }: FlagProps) {
  return (
    <svg viewBox="0 0 30 20" aria-hidden="true" focusable="false" className={className}>
      <rect width="30" height="20" fill="#DA251D" />
      <polygon points={VN_STAR} fill="#FFDD00" />
    </svg>
  );
}

const STRIPE = 20 / 13;
const US_STARS = Array.from({ length: 4 * 5 }, (_, i) => ({ x: 1.3 + (i % 5) * 2.35, y: 1.35 + Math.floor(i / 5) * 2.6 }));

export function FlagUS({ className }: FlagProps) {
  return (
    <svg viewBox="0 0 30 20" aria-hidden="true" focusable="false" className={className}>
      <rect width="30" height="20" fill="#FFFFFF" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} y={i * 2 * STRIPE} width="30" height={STRIPE} fill="#B22234" />
      ))}
      <rect width="12" height={7 * STRIPE} fill="#3C3B6E" />
      {US_STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r="0.55" fill="#FFFFFF" />
      ))}
    </svg>
  );
}
