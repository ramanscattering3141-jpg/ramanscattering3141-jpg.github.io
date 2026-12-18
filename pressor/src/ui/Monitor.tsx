// The patient monitor. It displays what the engine calculated and nothing else.

import { Waveform } from './Waveform';
import type { Frame } from '../engine/simulate';
import { clockText } from './kit';

type Level = '' | 'caution' | 'alarm';

function Vital(props: { label: string; value: string; unit?: string; level?: Level; title?: string }) {
  return (
    <div class={`vital ${props.level ?? ''}`} title={props.title}>
      <div class="label">
        {props.label}
        {props.unit && <span class="unit">{props.unit}</span>}
      </div>
      <div class="value">{props.value}</div>
    </div>
  );
}

function band(v: number, cautionLow: number, alarmLow: number, cautionHigh: number, alarmHigh: number): Level {
  if (v <= alarmLow || v >= alarmHigh) return 'alarm';
  if (v <= cautionLow || v >= cautionHigh) return 'caution';
  return '';
}

export function Monitor(props: { frame: Frame; showDetail?: boolean }) {
  const h = props.frame.haemo;
  const detail = props.showDetail ?? true;
  return (
    <div class="monitor">
      <div class="monitor-grid">
        <Vital
          label="HR"
          value={h.heartRate.toFixed(0)}
          unit="/min"
          level={band(h.heartRate, 50, 40, 120, 150)}
          title="Heart rate"
        />
        <Vital
          label="ABP"
          value={`${h.systolic.toFixed(0)}/${h.diastolic.toFixed(0)}`}
          level={band(h.systolic, 90, 75, 180, 210)}
          title="Systolic and diastolic arterial pressure"
        />
        <Vital
          label="MAP"
          value={h.map.toFixed(0)}
          unit="mmHg"
          level={band(h.map, 65, 55, 110, 130)}
          title="Mean arterial pressure"
        />
        <Vital label="CO" value={h.cardiacOutput.toFixed(1)} unit="L/min" level={band(h.cardiacOutput, 3.5, 2.5, 9, 12)} title="Cardiac output" />
        <Vital label="SV" value={h.strokeVolume.toFixed(0)} unit="mL" level={band(h.strokeVolume, 45, 30, 140, 170)} title="Stroke volume" />
        <Vital
          label="SVR"
          value={h.svr.toFixed(0)}
          unit="dyn·s·cm⁻⁵"
          level={band(h.svr, 700, 500, 1600, 2200)}
          title="Systemic vascular resistance"
        />
        <Vital label="CVP" value={h.cvp.toFixed(0)} unit="mmHg" level={band(h.cvp, -99, -99, 12, 18)} title="Central venous pressure" />
        <Vital
          label="Lactate"
          value={h.lactate.toFixed(1)}
          unit="mmol/L"
          level={band(h.lactate, -99, -99, 2, 4)}
          title="Arterial lactate"
        />
        {detail && (
          <>
            <Vital label="PAOP" value={h.wedge.toFixed(0)} unit="mmHg" level={band(h.wedge, -99, -99, 18, 25)} title="Pulmonary artery occlusion pressure (left-sided filling pressure)" />
            <Vital label="PVR" value={h.pvr.toFixed(0)} unit="dyn·s·cm⁻⁵" level={band(h.pvr, -99, -99, 250, 400)} title="Pulmonary vascular resistance" />
            <Vital
              label="SvO₂"
              value={(h.svo2 * 100).toFixed(0)}
              unit="%"
              level={band(h.svo2 * 100, 60, 50, 999, 999)}
              title="Mixed venous oxygen saturation"
            />
          </>
        )}
      </div>
      <Waveform haemo={h} arterialTone={props.frame.effective.arterialTone} t={props.frame.state.t} />
      <div class="sweep">
        <span>Arterial pressure · 6 s</span>
        <span>{clockText(props.frame.state.t)}</span>
      </div>
    </div>
  );
}
