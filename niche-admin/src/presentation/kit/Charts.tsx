import type { ReactNode } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
}

export interface ChartSeries {
  name: string;
  points: ChartPoint[];
  /** Index into the chart palette (CSS tokens), so two series never share a colour. */
  tone: 0 | 1;
}

const WIDTH = 600;
const HEIGHT = 180;
const PAD = 8;

/** Maps values to SVG coordinates; a flat or empty series sits on the baseline. */
export function scale(values: number[], count: number, max: number): [number, number][] {
  return values.map((value, index) => {
    const x = count <= 1 ? WIDTH / 2 : PAD + (index * (WIDTH - PAD * 2)) / (count - 1);
    const y = max <= 0 ? HEIGHT - PAD : HEIGHT - PAD - (Math.max(value, 0) / max) * (HEIGHT - PAD * 2);
    return [x, y];
  });
}

const SPARK_W = 100;
const SPARK_H = 28;

/** Sparkline coordinates scaled between the series minimum and maximum; a flat series sits mid-height. */
export function sparkPoints(values: number[]): [number, number][] {
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  return values.map((value, index) => [values.length <= 1 ? SPARK_W / 2 : (index * SPARK_W) / (values.length - 1), range === 0 ? SPARK_H / 2 : SPARK_H - 2 - ((value - min) / range) * (SPARK_H - 4)]);
}

/** Decorative trend line for a KPI; the number beside it carries the information, so it is hidden from assistive tech. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const line = sparkPoints(values).map((xy) => xy.join(',')).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <polygon className="spark__area" points={`0,${SPARK_H} ${line} ${SPARK_W},${SPARK_H}`} />
      <polyline className="spark__line" points={line} fill="none" />
    </svg>
  );
}

/** Line chart as inline SVG with a data table behind a disclosure, so the numbers are readable without the picture. */
export function LineChart({ title, series, format, tableLabel }: { title: string; series: ChartSeries[]; format: (value: number) => string; tableLabel: string }) {
  const labels = series[0]?.points.map((point) => point.label) ?? [];
  const max = Math.max(0, ...series.flatMap((s) => s.points.map((point) => point.value)));
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${title}: ${series.map((s) => s.name).join(', ')}`} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75].map((share) => (
          <line key={share} x1={PAD} x2={WIDTH - PAD} y1={HEIGHT * share} y2={HEIGHT * share} className="chart__grid" />
        ))}
        <line x1={PAD} x2={WIDTH - PAD} y1={HEIGHT - PAD} y2={HEIGHT - PAD} className="chart__axis" />
        {series.slice(0, 1).map((s) => {
          const xy = scale(s.points.map((p) => p.value), s.points.length, max);
          return s.points.length > 1 ? <polygon key={`${s.name}-area`} className="chart__area" points={`${PAD},${HEIGHT - PAD} ${xy.map((point) => point.join(',')).join(' ')} ${WIDTH - PAD},${HEIGHT - PAD}`} /> : null;
        })}
        {series.map((s) => (
          <polyline key={s.name} className="chart__line" data-tone={s.tone} fill="none" points={scale(s.points.map((p) => p.value), s.points.length, max).map((xy) => xy.join(',')).join(' ')} />
        ))}
      </svg>
      <ul className="chart__legend">
        {series.map((s) => (
          <li key={s.name} data-tone={s.tone}>
            {s.name}
          </li>
        ))}
      </ul>
      <details className="chart__data">
        <summary>{tableLabel}</summary>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{title}</th>
              {series.map((s) => (
                <th key={s.name} scope="col">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((label, index) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {series.map((s) => (
                  <td key={s.name}>{format(s.points[index]?.value ?? 0)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Ranked horizontal bars (best sellers, categories, order statuses); the bar width is a share of the largest value. */
export function BarList({ title, points, format, children }: { title: string; points: ChartPoint[]; format: (value: number) => string; children?: ReactNode }) {
  const max = Math.max(1, ...points.map((point) => point.value));
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <ul className="bars">
        {points.map((point) => (
          <li key={point.label}>
            <span className="bars__label">{point.label}</span>
            <span className="bars__track" aria-hidden="true">
              <span className="bars__fill" style={{ transform: `scaleX(${point.value / max})` }} />
            </span>
            <span className="bars__value">{format(point.value)}</span>
          </li>
        ))}
      </ul>
      {children}
    </figure>
  );
}
