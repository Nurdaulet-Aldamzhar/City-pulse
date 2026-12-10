import type { CategoryId } from '../types';

interface Props {
  series: number[];
  expected: number;
  windowHours: number;
  category: CategoryId;
}

/** Столбики по часам и пунктир обычного уровня. */
export function Sparkline({ series, expected, windowHours, category }: Props) {
  const n = series.length;
  const W = 320;
  const H = 130;
  const base = 100;
  const top = 18;
  const gap = 8;
  const left = 10;
  const bw = (W - 2 * left - gap * (n - 1)) / n;
  const perHour = expected / windowHours;
  const max = Math.max(...series, perHour * 1.3, 1);
  const k = (base - top) / max;
  const yb = base - perHour * k;

  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Обращений по часам: ${series.join(', ')}`}>
      <line x1="0" y1={base} x2={W} y2={base} stroke="var(--line)" />
      <line x1="0" y1={yb} x2={W} y2={yb} stroke="var(--muted)" strokeDasharray="3 4" opacity=".7" />
      {series.map((v, i) => {
        const x = left + i * (bw + gap);
        const bh = Math.max(2, v * k);
        const y = base - bh;
        const label = i === n - 1 ? 'сейчас' : `−${n - i} ч`;
        return (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={bw}
              height={bh}
              rx="3"
              fill={`var(--c-${category})`}
              opacity={i === n - 1 ? 1 : 0.5}
            />
            {v > 0 && (
              <text className="val" x={x + bw / 2} y={y - 5} textAnchor="middle">
                {v}
              </text>
            )}
            {(i === 0 || i === n - 1 || i === Math.floor(n / 2)) && (
              <text x={x + bw / 2} y="118" textAnchor="middle">
                {label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
