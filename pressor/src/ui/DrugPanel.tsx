// An infusion pump.
//
// The pump holds a concentration and a rate. The delivered dose is calculated from them, and the
// dose is the only thing the engine ever sees. That is deliberate: make up the drug at a different
// concentration, keep the delivered dose the same, and the patient does exactly the same thing —
// which is the point of the "keep delivered dose" switch below.

import { useState } from 'preact/hooks';
import { DRUG_CONTENT } from '../content/drugs';
import { DRUGS, doseToRate, formatDose, rateToDose, receptorEffect } from '../engine/pharmacology';
import { RECEPTOR_LABEL, RECEPTORS, type DrugId, type Receptor } from '../engine/types';
import type { PumpSetting } from '../store';
import { loadingDose, useSim } from '../store';

function Receptors(props: { id: DrugId; activity: Record<Receptor, number> }) {
  const drug = DRUGS[props.id];
  const shown = RECEPTORS.filter((r) => drug.receptors[r]);
  return (
    <div class="receptor-bars">
      {shown.map((r) => (
        <>
          <span key={`${r}-l`} class="muted">
            {RECEPTOR_LABEL[r]}
          </span>
          <span key={`${r}-b`} class="bar">
            <span style={`width:${Math.min(100, props.activity[r] * 100).toFixed(0)}%`} />
          </span>
          <span key={`${r}-v`} class="num muted" style="text-align:right">
            {(props.activity[r] * 100).toFixed(0)}%
          </span>
        </>
      ))}
    </div>
  );
}

export function DrugPanel(props: { id: DrugId; perDrug: Record<DrugId, Record<Receptor, number>>; compact?: boolean }) {
  const sim = useSim();
  const drug = DRUGS[props.id];
  const pump: PumpSetting = sim.pumps[props.id];
  const [keepDose, setKeepDose] = useState(true);
  const [showMech, setShowMech] = useState(false);
  const weight = sim.patient.weightKg;
  const dose = rateToDose(drug, pump.rateMlPerHour, pump.perMl, weight);
  const content = DRUG_CONTENT[props.id];
  const load = loadingDose(props.id, weight);
  const loadingNow = sim.loading[props.id] && sim.state.t < sim.loading[props.id]!.untilT;

  const setRate = (mlPerHour: number) => sim.setPump(props.id, { rateMlPerHour: Math.max(0, mlPerHour) });
  const setDose = (d: number) =>
    sim.setPump(props.id, { rateMlPerHour: doseToRate(drug, Math.max(0, d), pump.perMl, weight) });
  const setConcentration = (perMl: number) => {
    if (keepDose) {
      // Same drug, same dose, different bag: the rate changes and the patient does not notice.
      sim.setPump(props.id, { perMl, rateMlPerHour: doseToRate(drug, dose, perMl, weight) });
    } else {
      sim.setPump(props.id, { perMl });
    }
  };

  // The in-use fraction of each receptor's maximum, at the dose currently reaching the effect site.
  const effectLevel = sim.state.effect[props.id];
  const atSite = {} as Record<Receptor, number>;
  for (const r of RECEPTORS) atSite[r] = receptorEffect(drug.receptors[r], effectLevel);

  return (
    <div class={`pump ${pump.on ? 'running' : ''}`} style={`--drug:${drug.colour}`}>
      <div class="pump-head">
        <span class="name">{drug.name}</span>
        {drug.altName && <span class="alt">{drug.altName}</span>}
        <span class="spacer" />
        <span class="dose-readout">
          {pump.on ? formatDose(drug, dose) : '—'} <span class="tiny muted">{drug.doseUnit}</span>
        </span>
      </div>

      <div class="row" style="gap:6px; margin-top:4px">
        <button
          type="button"
          class={`btn tiny ${pump.on ? 'on' : ''}`}
          onClick={() => sim.setPump(props.id, { on: !pump.on })}
        >
          {pump.on ? 'Running' : 'Start'}
        </button>
        {pump.on && (
          <button type="button" class="btn tiny" onClick={() => sim.setPump(props.id, { on: false })}>
            Stop
          </button>
        )}
        {load !== null && pump.on && (
          <button
            type="button"
            class={`btn tiny ${loadingNow ? 'on' : ''}`}
            title={drug.loading!.note}
            onClick={() => sim.bolus(props.id)}
            disabled={!!loadingNow}
          >
            {loadingNow ? 'Loading…' : `Loading dose (${drug.loading!.mcgPerKg} mcg/kg)`}
          </button>
        )}
        <span class="spacer" style="flex:1" />
        <button type="button" class="btn tiny" onClick={() => setShowMech(!showMech)} aria-expanded={showMech}>
          {showMech ? 'Hide mechanism' : 'Mechanism'}
        </button>
      </div>

      <div class="pump-fields">
        <label for={`conc-${props.id}`}>Concentration</label>
        <span class="row" style="gap:6px">
          <select
            id={`conc-${props.id}`}
            value={String(pump.perMl)}
            onChange={(e) => setConcentration(Number((e.target as HTMLSelectElement).value))}
          >
            {drug.concentrations.map((c) => (
              <option key={c.perMl} value={String(c.perMl)}>
                {c.label}
              </option>
            ))}
            {!drug.concentrations.some((c) => c.perMl === pump.perMl) && (
              <option value={String(pump.perMl)}>{pump.perMl} {drug.concentrationUnit}</option>
            )}
          </select>
          <label class="tiny muted" style="display:flex; gap:4px; align-items:center">
            <input type="checkbox" checked={keepDose} onChange={(e) => setKeepDose((e.target as HTMLInputElement).checked)} />
            keep delivered dose
          </label>
        </span>

        <label for={`rate-${props.id}`}>Rate</label>
        <span class="row" style="gap:6px">
          <input
            id={`rate-${props.id}`}
            type="number"
            min="0"
            step="0.1"
            value={Number(pump.rateMlPerHour.toFixed(2))}
            onChange={(e) => setRate(Number((e.target as HTMLInputElement).value))}
          />
          <span class="tiny muted">mL/h</span>
        </span>

        <label for={`dose-${props.id}`}>Dose</label>
        <span>
          <input
            id={`dose-${props.id}`}
            type="range"
            min={0}
            max={drug.doseRange.max}
            step={drug.doseRange.step}
            value={dose}
            onInput={(e) => setDose(Number((e.target as HTMLInputElement).value))}
          />
          <span class="tiny muted">
            0 – {drug.doseRange.max} {drug.doseUnit} · educational range, institutions differ
          </span>
        </span>
      </div>

      {(pump.on || effectLevel > 0.0001) && <Receptors id={props.id} activity={atSite} />}

      {pump.on && effectLevel > 0 && Math.abs(effectLevel - dose) / Math.max(dose, 1e-9) > 0.05 && (
        <div class="tiny muted">
          Effect site is at {formatDose(drug, effectLevel)} {drug.doseUnit} and still moving towards{' '}
          {formatDose(drug, dose)}.
        </div>
      )}

      {showMech && (
        <details class="more" open>
          <summary>{drug.name} mechanism</summary>
          <p class="small">{content.summary}</p>
          <ul class="tight small">
            {(Object.entries(content.receptorNotes) as Array<[Receptor, string]>).map(([r, note]) => (
              <li key={r}>
                <strong>{RECEPTOR_LABEL[r]}</strong> — {note}
              </li>
            ))}
          </ul>
          <p class="small muted">{drug.pk.note}</p>
          {content.doseDependence && <p class="small">{content.doseDependence}</p>}
        </details>
      )}
    </div>
  );
}
