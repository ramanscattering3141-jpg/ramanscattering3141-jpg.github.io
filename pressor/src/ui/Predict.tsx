// Predict before you titrate.
//
// Commit to a direction for each variable, then start the infusion. The comparison afterwards is
// made against the model's own numbers, and where you were wrong the mechanism panel is the place
// the discrepancy gets explained.

import { useState } from 'preact/hooks';
import { DRUGS, doseToRate, formatDose, rateToDose } from '../engine/pharmacology';
import { explainDoseChange } from '../engine/explain';
import { receptorActivityByDrug } from '../engine/simulate';
import { DRUG_IDS, type DrugId } from '../engine/types';
import { useSim, type Prediction } from '../store';
import { Card, Seg } from './kit';

type Dir = 'up' | 'down' | 'same';

const VARS: Array<{ key: keyof Prediction; label: string; read: (h: ReturnType<typeof pick>) => number; dp: number; unit: string; threshold: number }> = [
  { key: 'map', label: 'MAP', read: (h) => h.map, dp: 0, unit: 'mmHg', threshold: 2 },
  { key: 'hr', label: 'Heart rate', read: (h) => h.hr, dp: 0, unit: '/min', threshold: 3 },
  { key: 'co', label: 'Cardiac output', read: (h) => h.co, dp: 2, unit: 'L/min', threshold: 0.15 },
  { key: 'svr', label: 'SVR', read: (h) => h.svr, dp: 0, unit: 'dyn·s·cm⁻⁵', threshold: 60 },
  { key: 'sv', label: 'Stroke volume', read: (h) => h.sv, dp: 0, unit: 'mL', threshold: 3 },
];

function pick(h: { map: number; heartRate: number; cardiacOutput: number; svr: number; strokeVolume: number }) {
  return { map: h.map, hr: h.heartRate, co: h.cardiacOutput, svr: h.svr, sv: h.strokeVolume };
}

const DIRS: Array<{ value: Dir; label: string }> = [
  { value: 'up', label: 'Rises' },
  { value: 'same', label: 'No change' },
  { value: 'down', label: 'Falls' },
];

export function Predict() {
  const sim = useSim();
  const [drug, setDrug] = useState<DrugId>('norepinephrine');
  const [dose, setDose] = useState<number>(DRUGS.norepinephrine.doseRange.typicalStart);
  const [guess, setGuess] = useState<Prediction>({ map: 'up', hr: 'same', co: 'same', svr: 'up', sv: 'same' });
  const committed = sim.prediction;

  const commit = () => {
    const d = DRUGS[drug];
    sim.setPrediction({ drug, dose, prediction: guess, before: sim.frame });
    sim.setPump(drug, {
      on: true,
      rateMlPerHour: doseToRate(d, dose, sim.pumps[drug].perMl, sim.patient.weightKg),
    });
    sim.setRunning(true);
  };

  if (!committed) {
    const d = DRUGS[drug];
    return (
      <Card title="Predict, then titrate">
        <p class="small muted">
          Decide what each variable will do before you change anything. The model does not know your
          prediction and will not bend to it.
        </p>
        <div class="row" style="margin-bottom:8px">
          <select value={drug} onChange={(e) => {
            const id = (e.target as HTMLSelectElement).value as DrugId;
            setDrug(id);
            setDose(DRUGS[id].doseRange.typicalStart);
          }}>
            {DRUG_IDS.map((id) => (
              <option key={id} value={id}>
                {DRUGS[id].name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step={d.doseRange.step}
            value={dose}
            onChange={(e) => setDose(Number((e.target as HTMLInputElement).value))}
          />
          <span class="tiny muted">{d.doseUnit}</span>
        </div>
        <table class="data">
          <tbody>
            {VARS.map((v) => (
              <tr key={v.key}>
                <td>{v.label}</td>
                <td style="text-align:right">
                  <Seg
                    label={v.label}
                    options={DIRS}
                    value={guess[v.key]}
                    onChange={(dir) => setGuess({ ...guess, [v.key]: dir })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div class="row" style="margin-top:8px">
          <button type="button" class="btn primary" onClick={commit}>
            Start {d.name} at {formatDose(d, dose)} {d.doseUnit}
          </button>
        </div>
      </Card>
    );
  }

  const before = pick(committed.before.haemo);
  const now = pick(sim.frame.haemo);
  const elapsed = sim.state.t - committed.before.state.t;
  const perDrug = receptorActivityByDrug(sim.state);
  const currentDose = sim.pumps[committed.drug].on
    ? rateToDose(DRUGS[committed.drug], sim.pumps[committed.drug].rateMlPerHour, sim.pumps[committed.drug].perMl, sim.patient.weightKg)
    : 0;
  const explanation = explainDoseChange(committed.drug, 0, currentDose, committed.before, sim.frame, perDrug);
  const score = VARS.filter((v) => {
    const delta = now[v.key] - before[v.key];
    const actual: Dir = delta > v.threshold ? 'up' : delta < -v.threshold ? 'down' : 'same';
    return actual === committed.prediction[v.key];
  }).length;

  return (
    <Card
      title="Prediction versus result"
      right={
        <button type="button" class="btn tiny" onClick={() => sim.setPrediction(null)}>
          New prediction
        </button>
      }
    >
      <p class="small">
        {DRUGS[committed.drug].name}, {Math.round(elapsed)} s of simulated time so far. {score} of {VARS.length}{' '}
        directions matched.
        {elapsed < 120 && ' Some of these are still moving: the effect site has not equilibrated.'}
      </p>
      <div class="scroll-x">
        <table class="data">
          <thead>
            <tr>
              <th>Variable</th>
              <th class="num">Before</th>
              <th class="num">Now</th>
              <th>You said</th>
              <th>Model</th>
            </tr>
          </thead>
          <tbody>
            {VARS.map((v) => {
              const delta = now[v.key] - before[v.key];
              const actual: Dir = delta > v.threshold ? 'up' : delta < -v.threshold ? 'down' : 'same';
              const right = actual === committed.prediction[v.key];
              return (
                <tr key={v.key}>
                  <td>{v.label}</td>
                  <td class="num">{before[v.key].toFixed(v.dp)}</td>
                  <td class="num">{now[v.key].toFixed(v.dp)}</td>
                  <td>{DIRS.find((d) => d.value === committed.prediction[v.key])!.label}</td>
                  <td style={`color:${right ? 'var(--good)' : 'var(--bad)'}`}>
                    {DIRS.find((d) => d.value === actual)!.label}
                    {!right && ' ✗'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details class="more" open={score < VARS.length}>
        <summary>Why the model did that</summary>
        <p class="small" style="font-weight:600">{explanation.headline}</p>
        {explanation.sections.map((s) => (
          <div key={s.heading} class="mech-step">
            <div class="step-title">{s.heading}</div>
            {s.body.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        ))}
      </details>
    </Card>
  );
}
