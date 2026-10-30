import { useState } from 'react';
import type { Observation } from '@app/contracts';
import { flagOf, formatRange, formatValue } from '../chartData';
import { formatMonthDay, formatShort } from '../format';

const W = 320;
const H = 120;
const PAD = { left: 34, right: 10, top: 10, bottom: 20 };

// One measurement over time. The shaded band is the reference range; out-of-range points are filled and flagged H/L.
export function TrendChart({ series }: { series: Observation[] }) {
  const points = [...series].sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt));
  const [hovered, setHovered] = useState<number | null>(null);
  if (points.length === 0) return null;
  const first = points[0];
  const { low, high } = first.referenceRange;
  const times = points.map((point) => new Date(point.effectiveAt).getTime());
  const values = points.map((point) => point.value);
  const min = Math.min(...values, low);
  const max = Math.max(...values, high);
  const span = max - min || 1;
  const yMin = min - span * 0.12;
  const yMax = max + span * 0.12;
  const tSpan = times[times.length - 1] - times[0] || 1;
  const x = (time: number) => points.length === 1 ? (PAD.left + W - PAD.right) / 2 : PAD.left + ((time - times[0]) / tSpan) * (W - PAD.left - PAD.right);
  const y = (value: number) => PAD.top + (1 - (value - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const active = points[hovered ?? points.length - 1];
  const activeFlag = flagOf(active);
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(times[index]).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const label = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(1);
  return <figure className="trend-chart">
    <figcaption><strong>{first.code.display}</strong><span>Ref {formatRange(first)} {first.unit}</span></figcaption>
    <p className="trend-readout"><b>{formatValue(active)} {first.unit}</b>{activeFlag && <em className="cell-flag">{activeFlag}</em>}<span>{formatShort(active.effectiveAt)}{hovered === null ? ' · latest' : ''}</span></p>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${first.code.display} trend, ${points.length} values from ${formatShort(first.effectiveAt)} to ${formatShort(points[points.length - 1].effectiveAt)}`} onMouseLeave={() => setHovered(null)}>
      <rect className="trend-band" x={PAD.left} width={W - PAD.left - PAD.right} y={y(Math.min(high, yMax))} height={Math.max(0, y(Math.max(low, yMin)) - y(Math.min(high, yMax)))} />
      <line className="trend-axis" x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} />
      {[low, high].map((value) => <text key={value} className="trend-tick" x={PAD.left - 5} y={y(value) + 3} textAnchor="end">{label(value)}</text>)}
      <text className="trend-tick" x={PAD.left} y={H - 5}>{formatMonthDay(first.effectiveAt)}</text>
      {points.length > 1 && <text className="trend-tick" x={W - PAD.right} y={H - 5} textAnchor="end">{formatMonthDay(points[points.length - 1].effectiveAt)}</text>}
      {hovered !== null && <line className="trend-crosshair" x1={x(times[hovered])} x2={x(times[hovered])} y1={PAD.top} y2={H - PAD.bottom} />}
      <path className="trend-line" d={path} />
      {points.map((point, index) => <circle key={point.id} className={flagOf(point) ? 'trend-point trend-point-abnormal' : 'trend-point'} cx={x(times[index])} cy={y(point.value)} r={index === hovered ? 5 : 4} />)}
      {/* Hit targets wider than the marks: each point owns the strip halfway to its neighbours */}
      {points.map((point, index) => {
        const left = index === 0 ? PAD.left : (x(times[index - 1]) + x(times[index])) / 2;
        const right = index === points.length - 1 ? W - PAD.right : (x(times[index]) + x(times[index + 1])) / 2;
        return <rect key={point.id} className="trend-hit" x={left} width={Math.max(1, right - left)} y={0} height={H} onMouseEnter={() => setHovered(index)} />;
      })}
    </svg>
  </figure>;
}
