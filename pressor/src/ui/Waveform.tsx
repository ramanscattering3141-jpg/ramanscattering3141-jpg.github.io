// The arterial pressure trace.
//
// Every point comes from circulation.waveform(), which builds the pulse from the simulated stroke
// volume, resistance, compliance and heart rate. Nothing here is animated or invented: when the
// model's stroke volume falls, the pulse pressure on this trace narrows because the model said so.

import { useRef } from 'preact/hooks';
import { waveform } from '../engine/circulation';
import type { Haemodynamics } from '../engine/types';

const WINDOW_SECONDS = 6;
const SAMPLES_PER_SECOND = 60;
const CYCLE_SAMPLES = 96;

export function Waveform(props: { haemo: Haemodynamics; arterialTone: number; t: number; height?: number }) {
  const buf = useRef<number[]>([]);
  const lastT = useRef(props.t);
  const phase = useRef(0);

  const cycle = waveform(props.haemo, props.arterialTone, CYCLE_SAMPLES);
  let dt = props.t - lastT.current;
  if (dt < 0 || dt > 30) {
    // The clock jumped (a reset, a scenario, or a skip forward): start the trace again.
    buf.current = [];
    dt = 0;
  }
  lastT.current = props.t;
  const wanted = Math.min(WINDOW_SECONDS * SAMPLES_PER_SECOND, Math.round(dt * SAMPLES_PER_SECOND));
  const stepSeconds = wanted > 0 ? dt / wanted : 0;
  for (let i = 0; i < wanted; i++) {
    phase.current = (phase.current + (stepSeconds * props.haemo.heartRate) / 60) % 1;
    buf.current.push(cycle[Math.floor(phase.current * CYCLE_SAMPLES) % CYCLE_SAMPLES]);
  }
  const capacity = WINDOW_SECONDS * SAMPLES_PER_SECOND;
  if (buf.current.length === 0) {
    // First paint, or just after a reset: fill the window from the current cycle so the trace is
    // not blank while the clock catches up.
    for (let i = 0; i < capacity; i++) buf.current.push(cycle[Math.floor((i * props.haemo.heartRate) / 60 / SAMPLES_PER_SECOND * CYCLE_SAMPLES) % CYCLE_SAMPLES]);
  }
  if (buf.current.length > capacity) buf.current = buf.current.slice(buf.current.length - capacity);

  const pts = buf.current;
  const h = props.height ?? 112;
  const w = 600;
  const lo = Math.min(0, Math.min(...pts) - 5);
  const hi = Math.max(140, Math.max(...pts) + 8);
  const y = (p: number) => h - ((p - lo) / (hi - lo)) * h;
  const x = (i: number) => (i / (capacity - 1)) * w;
  const offset = capacity - pts.length;
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i + offset).toFixed(1)} ${y(p).toFixed(1)}`).join(' ');

  // Horizontal guides at 0, 50, 100, 150 mmHg, whichever fall inside the range.
  const guides = [0, 50, 100, 150].filter((g) => g >= lo && g <= hi);

  return (
    <svg class="waveform" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Arterial pressure waveform">
      {guides.map((g) => (
        <g key={g}>
          <line x1="0" x2={w} y1={y(g)} y2={y(g)} stroke="#1e3a49" stroke-width="1" />
          <text x="3" y={y(g) - 2} fill="#56768a" font-size="9">
            {g}
          </text>
        </g>
      ))}
      <path d={d} fill="none" stroke="var(--trace-art)" stroke-width="1.6" vector-effect="non-scaling-stroke" />
    </svg>
  );
}
