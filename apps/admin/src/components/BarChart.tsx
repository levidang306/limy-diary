import { useEffect, useRef, useState } from 'react';

import { dayLabel, num } from '../format';

export interface Series {
  name: string;
  /** CSS colour (a --series-N variable). */
  color: string;
  values: number[];
}

const H = 170;
const PAD = { top: 8, right: 8, bottom: 22, left: 40 };
const GAP = 2;

/** A readable upper bound: 1/2/2.5/5 × 10^n. */
function niceMax(v: number): number {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.5, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= v) ?? v;
}

/** Bar with a 4px rounded top and a square base. */
function barPath(x: number, y: number, w: number, h: number, round: boolean): string {
  const r = round ? Math.min(4, h, w / 2) : 0;
  return `M${x},${y + h}V${y + r}${r ? `Q${x},${y} ${x + r},${y}` : ''}H${x + w - r}${
    r ? `Q${x + w},${y} ${x + w},${y + r}` : ''
  }V${y + h}Z`;
}

/**
 * Daily columns (stacked when there are several series), one y-axis, hover tooltip per day and a
 * table view. Values are formatted with `format` everywhere (axis, tooltip, table).
 */
export function BarChart(props: {
  label: string;
  days: string[];
  series: Series[];
  format?: (n: number) => string;
  /** Round the axis in binary units (KB/MB/GB) instead of decimal ones. */
  binary?: boolean;
}) {
  const { days, series } = props;
  const fmt = props.format ?? num;
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totals = days.map((_, i) => series.reduce((s, x) => s + (x.values[i] ?? 0), 0));
  const peak = Math.max(0, ...totals);
  const unit = props.binary && peak > 0 ? 1024 ** Math.floor(Math.log(peak) / Math.log(1024)) : 1;
  const max = niceMax(peak / unit) * unit;
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const band = innerW / Math.max(1, days.length);
  const barW = Math.max(2, Math.min(24, band - GAP));
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max];
  const xTicks =
    days.length > 2
      ? [0, Math.floor((days.length - 1) / 2), days.length - 1]
      : days.map((_, i) => i);

  return (
    <div className="chart" ref={ref}>
      <div className="spread">
        {series.length > 1 ? (
          <div className="legend" aria-hidden="true">
            {series.map((s) => (
              <span key={s.name}>
                <i style={{ background: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        ) : (
          <span />
        )}
        <button className="link small" onClick={() => setTable((t) => !t)}>
          {table ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {table ? (
        <div className="table-wrap" style={{ maxHeight: 260, overflowY: 'auto' }}>
          <table className="data">
            <thead>
              <tr>
                <th>Day</th>
                {series.map((s) => (
                  <th key={s.name} className="num">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}>
                  <td>{dayLabel(d)}</td>
                  {series.map((s) => (
                    <td key={s.name} className="num">
                      {fmt(s.values[i] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <svg
            height={H}
            viewBox={`0 0 ${width} ${H}`}
            role="img"
            aria-label={`${props.label}: ${fmt(totals.reduce((a, b) => a + b, 0))} over ${days.length} days`}
            onMouseLeave={() => setHover(null)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(t)}
                  y2={y(t)}
                  stroke="var(--grid)"
                />
                <text className="tick" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
                  {fmt(t)}
                </text>
              </g>
            ))}
            {days.map((d, i) => {
              let base = 0;
              const x = PAD.left + i * band + (band - barW) / 2;
              const visible = series.filter((s) => (s.values[i] ?? 0) > 0);
              return (
                <g key={d} opacity={hover === null || hover === i ? 1 : 0.45}>
                  {series.map((s) => {
                    const v = s.values[i] ?? 0;
                    if (v <= 0) return null;
                    const top = y(base + v);
                    const h = y(base) - top - (base > 0 ? GAP : 0);
                    base += v;
                    return (
                      <path
                        key={s.name}
                        d={barPath(x, top, barW, Math.max(1, h), s === visible.at(-1))}
                        fill={s.color}
                      />
                    );
                  })}
                  <rect
                    x={PAD.left + i * band}
                    y={PAD.top}
                    width={band}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                  />
                </g>
              );
            })}
            <line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke="var(--border)" />
            {xTicks.map((i) => (
              <text
                key={i}
                className="tick"
                x={PAD.left + i * band + band / 2}
                y={H - 6}
                textAnchor={i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'}
              >
                {dayLabel(days[i]!)}
              </text>
            ))}
          </svg>
          {hover !== null ? (
            <div
              className="tooltip"
              style={{ left: PAD.left + hover * band + band / 2, top: y(totals[hover] ?? 0) }}
            >
              <strong>{dayLabel(days[hover]!)}</strong>
              {series.map((s) => (
                <div key={s.name}>
                  <i style={{ background: s.color }} />
                  {series.length > 1 ? `${s.name}: ` : ''}
                  {fmt(s.values[hover] ?? 0)}
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Horizontal bars for a handful of categories, values printed at the end. */
export function HBars(props: { items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...props.items.map((i) => i.value));
  return (
    <div>
      {props.items.map((i) => (
        <div className="hbar" key={i.label} title={`${i.label}: ${num(i.value)}`}>
          <span className="small">{i.label}</span>
          <div className="track">
            <span style={{ width: `${(i.value / max) * 100}%`, opacity: i.value ? 1 : 0 }} />
          </div>
          <span className="small num" style={{ textAlign: 'right' }}>
            {num(i.value)}
          </span>
        </div>
      ))}
    </div>
  );
}
