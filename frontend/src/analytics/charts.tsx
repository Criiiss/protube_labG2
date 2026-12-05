import { formatNumber } from './format';

// simple svg charts, hovering a point shows its value
const W = 640;
const H = 180;
const PAD = 28;

export interface Point {
  label: string;
  value: number;
  text: string;
}

export function LineChart({ points, title, max }: { points: Point[]; title: string; max?: number }) {
  if (!points.length) return <p className="analytics-muted">No hay datos en este periodo.</p>;
  const top = max ?? Math.max(1, ...points.map((point) => point.value));
  const x = (index: number) => PAD + (index * (W - 2 * PAD)) / Math.max(points.length - 1, 1);
  const y = (value: number) => H - PAD - (value / top) * (H - 2 * PAD);
  const step = (W - 2 * PAD) / Math.max(points.length - 1, 1);
  return (
    <svg className="analytics-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      <line className="analytics-axis" x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} />
      <line className="analytics-grid" x1={PAD} x2={W - PAD} y1={PAD} y2={PAD} />
      <text className="analytics-tick" x={PAD} y={PAD - 8}>
        {formatNumber(top)}
      </text>
      <polyline
        className="analytics-line"
        points={points.map((point, index) => `${x(index)},${y(point.value)}`).join(' ')}
      />
      {points.map((point, index) => (
        <g key={index} className="analytics-hit">
          <rect x={x(index) - step / 2} y={0} width={Math.max(step, 4)} height={H} />
          <circle cx={x(index)} cy={y(point.value)} r={4} />
          <title>{`${point.label}: ${point.text}`}</title>
        </g>
      ))}
      <text className="analytics-tick" x={PAD} y={H - 8}>
        {points[0].label}
      </text>
      <text className="analytics-tick" x={W - PAD} y={H - 8} textAnchor="end">
        {points[points.length - 1].label}
      </text>
    </svg>
  );
}

export function ColumnChart({ points, title }: { points: Point[]; title: string }) {
  const top = Math.max(1, ...points.map((point) => point.value));
  const width = (W - 2 * PAD) / Math.max(points.length, 1);
  return (
    <svg className="analytics-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      <line className="analytics-axis" x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} />
      <text className="analytics-tick" x={PAD} y={PAD - 8}>
        {formatNumber(top)}
      </text>
      {points.map((point, index) => {
        const height = (point.value / top) * (H - 2 * PAD);
        return (
          <g key={index} className="analytics-hit">
            <rect className="analytics-hit-area" x={PAD + index * width} y={0} width={width} height={H} />
            <rect
              className="analytics-bar"
              x={PAD + index * width + 1}
              y={H - PAD - height}
              width={Math.max(width - 2, 1)}
              height={height}
              rx={2}
            />
            <title>{`${point.label}: ${point.text}`}</title>
          </g>
        );
      })}
      {points.length > 0 && (
        <>
          <text className="analytics-tick" x={PAD} y={H - 8}>
            {points[0].label}
          </text>
          <text className="analytics-tick" x={W - PAD} y={H - 8} textAnchor="end">
            {points[points.length - 1].label}
          </text>
        </>
      )}
    </svg>
  );
}

export function BarList({ items, empty }: { items: { label: string; value: number; text: string }[]; empty: string }) {
  if (!items.length) return <p className="analytics-muted">{empty}</p>;
  const top = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="analytics-bars">
      {items.map((item) => (
        <li key={item.label}>
          <span className="analytics-bar-label">{item.label}</span>
          <span className="analytics-bar-track" aria-hidden="true">
            <span style={{ width: `${(item.value / top) * 100}%` }} />
          </span>
          <span className="analytics-bar-value">{item.text}</span>
        </li>
      ))}
    </ul>
  );
}
