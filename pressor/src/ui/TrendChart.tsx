// Trends. Small multiples rather than one chart with five axes: each variable keeps its own scale,
// and the dashed line is the value this patient started with, so the comparison with baseline is
// always on screen.

import type { TrendPoint } from '../store';
import { clockText } from './kit';

export interface SeriesSpec {
  key: keyof Omit<TrendPoint, 't'>;
  label: string;
  unit: string;
  colour: string;
  dp: number;
}

export const SERIES: SeriesSpec[] = [
  { key: 'map', label: 'MAP', unit: 'mmHg', colour: 'var(--trace-art)', dp: 0 },
  { key: 'hr', label: 'Heart rate', unit: '/min', colour: 'var(--trace-hr)', dp: 0 },
  { key: 'co', label: 'Cardiac output', unit: 'L/min', colour: 'var(--trace-co)', dp: 1 },
  { key: 'svr', label: 'SVR', unit: 'dyn·s·cm⁻⁵', colour: 'var(--trace-svr)', dp: 0 },
  { key: 'sv', label: 'Stroke volume', unit: 'mL', colour: 'var(--trace-sv)', dp: 0 },
  { key: 'cvp', label: 'CVP', unit: 'mmHg', colour: 'var(--trace-cvp)', dp: 1 },
  { key: 'wedge', label: 'PAOP', unit: 'mmHg', colour: 'var(--dr-mil)', dp: 1 },
  { key: 'lactate', label: 'Lactate', unit: 'mmol/L', colour: 'var(--bad)', dp: 1 },
  { key: 'svo2', label: 'SvO₂', unit: '%', colour: 'var(--dr-vaso)', dp: 0 },
];

function Spark(props: { points: TrendPoint[]; spec: SeriesSpec; baseline?: number }) {
  const { spec } = props;
  const vals = props.points.map((p) => p[spec.key]);
  const w = 260;
  const h = 64;
  if (vals.length < 2) {
    return (
      <div>
        <div class="tiny muted">{spec.label}</div>
        <div class="tiny muted">collecting…</div>
      </div>
    );
  }
  const all = props.baseline === undefined ? vals : [...vals, props.baseline];
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const pad = Math.max((hi - lo) * 0.15, Math.abs(hi) * 0.02 + 0.1);
  lo -= pad;
  hi += pad;
  const t0 = props.points[0].t;
  const t1 = props.points[props.points.length - 1].t;
  const span = Math.max(1, t1 - t0);
  const x = (t: number) => ((t - t0) / span) * w;
  const y = (v: number) => h - ((v - lo) / (hi - lo)) * h;
  const d = props.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)} ${y(p[spec.key]).toFixed(1)}`).join(' ');
  const last = vals[vals.length - 1];
  return (
    <div>
      <div class="row tiny" style="gap:6px; justify-content:space-between">
        <span>
          <span class="swatch" style={`background:${spec.colour}`} /> {spec.label}
        </span>
        <span class="num" style={`color:${spec.colour}; font-weight:650`}>
          {last.toFixed(spec.dp)} <span class="muted">{spec.unit}</span>
        </span>
      </div>
      <svg class="chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style="height:64px" role="img" aria-label={`${spec.label} over time`}>
        {props.baseline !== undefined && (
          <line
            x1="0"
            x2={w}
            y1={y(props.baseline)}
            y2={y(props.baseline)}
            stroke="var(--ink-faint)"
            stroke-width="1"
            stroke-dasharray="3 3"
            vector-effect="non-scaling-stroke"
          />
        )}
        <path d={d} fill="none" stroke={spec.colour} stroke-width="1.6" vector-effect="non-scaling-stroke" />
      </svg>
      {props.baseline !== undefined && (
        <div class="tiny muted num">
          baseline {props.baseline.toFixed(spec.dp)} · now {last.toFixed(spec.dp)} (
          {last - props.baseline >= 0 ? '+' : '−'}
          {Math.abs(last - props.baseline).toFixed(spec.dp)})
        </div>
      )}
    </div>
  );
}

export function TrendChart(props: { trend: TrendPoint[]; baseline?: Partial<Record<SeriesSpec['key'], number>>; keys?: SeriesSpec['key'][] }) {
  const specs = props.keys ? SERIES.filter((s) => props.keys!.includes(s.key)) : SERIES;
  const span = props.trend.length > 1 ? props.trend[props.trend.length - 1].t - props.trend[0].t : 0;
  return (
    <div class="stack" style="gap:8px">
      <div class="grid3">
        {specs.map((s) => (
          <Spark key={s.key} points={props.trend} spec={s} baseline={props.baseline?.[s.key]} />
        ))}
      </div>
      <div class="tiny muted">
        Window {clockText(span)} · dashed line is this patient's starting value
      </div>
    </div>
  );
}
