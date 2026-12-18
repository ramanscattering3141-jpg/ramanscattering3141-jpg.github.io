// Medication comparison: the same patient, one drug at a time, run to a steady state.
//
// Each column is a separate run of the engine from the identical starting physiology, so the
// differences between columns are the drugs and nothing else. Change the patient on the physiology
// page and run it again to see the same drugs behave differently.

import { useState } from 'preact/hooks';
import { DRUGS, formatDose, receptorEffect } from '../engine/pharmacology';
import { noInfusions, settle, type Frame } from '../engine/simulate';
import { DRUG_IDS, RECEPTORS, RECEPTOR_LABEL, type DrugId } from '../engine/types';
import { Card, Disclaimer } from '../ui/kit';
import { useSim } from '../store';

const ROWS: Array<{ label: string; unit: string; dp: number; read: (f: Frame) => number; good: 'up' | 'down' | 'none' }> = [
  { label: 'MAP', unit: 'mmHg', dp: 0, read: (f) => f.haemo.map, good: 'none' },
  { label: 'Heart rate', unit: '/min', dp: 0, read: (f) => f.haemo.heartRate, good: 'none' },
  { label: 'Cardiac output', unit: 'L/min', dp: 2, read: (f) => f.haemo.cardiacOutput, good: 'none' },
  { label: 'Stroke volume', unit: 'mL', dp: 0, read: (f) => f.haemo.strokeVolume, good: 'none' },
  { label: 'SVR', unit: 'dyn·s·cm⁻⁵', dp: 0, read: (f) => f.haemo.svr, good: 'none' },
  { label: 'PVR', unit: 'dyn·s·cm⁻⁵', dp: 0, read: (f) => f.haemo.pvr, good: 'none' },
  { label: 'CVP', unit: 'mmHg', dp: 1, read: (f) => f.haemo.cvp, good: 'none' },
  { label: 'PAOP', unit: 'mmHg', dp: 1, read: (f) => f.haemo.wedge, good: 'none' },
  { label: 'Mean systemic filling pressure', unit: 'mmHg', dp: 1, read: (f) => f.haemo.pmsf, good: 'none' },
  { label: 'SvO₂', unit: '%', dp: 0, read: (f) => f.haemo.svo2 * 100, good: 'up' },
  { label: 'Lactate', unit: 'mmol/L', dp: 1, read: (f) => f.haemo.lactate, good: 'down' },
  { label: 'Ea/Ees', unit: '', dp: 2, read: (f) => f.haemo.coupling, good: 'none' },
  { label: 'Rate–pressure product', unit: '', dp: 0, read: (f) => f.haemo.ratePressureProduct, good: 'down' },
];

export function ComparePage() {
  const sim = useSim();
  const [selected, setSelected] = useState<DrugId[]>(['norepinephrine', 'vasopressin', 'epinephrine']);
  const [doses, setDoses] = useState<Record<DrugId, number>>(() => {
    const d = {} as Record<DrugId, number>;
    for (const id of DRUG_IDS) d[id] = DRUGS[id].doseRange.typicalStart;
    return d;
  });
  const [results, setResults] = useState<{ baseline: Frame; byDrug: Partial<Record<DrugId, Frame>>; patientNote: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    // Deliberately synchronous: the engine is fast enough, and a deterministic result that appears
    // all at once is easier to read than one that fills in.
    setTimeout(() => {
      const baseline = settle(sim.patient).frame;
      const byDrug: Partial<Record<DrugId, Frame>> = {};
      for (const id of selected) {
        const inf = noInfusions();
        inf[id] = { on: true, dose: doses[id] };
        byDrug[id] = settle(sim.patient, inf, 25).frame;
      }
      setResults({
        baseline,
        byDrug,
        patientNote: sim.scenarioId ? `scenario: ${sim.scenarioId}` : 'the patient currently loaded',
      });
      setBusy(false);
    }, 0);
  };

  const toggle = (id: DrugId) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <main class="page">
      <h1 class="visually-first">Medication comparison</h1>
      <Disclaimer />
      <div class="grid2">
        <Card title="Drugs to compare">
          <div class="stack" style="gap:6px">
            {DRUG_IDS.map((id) => {
              const d = DRUGS[id];
              const on = selected.includes(id);
              return (
                <div key={id} class="row" style={`gap:8px; --drug:${d.colour}`}>
                  <button type="button" class={`btn tiny ${on ? 'on' : ''}`} onClick={() => toggle(id)} style="min-width:7.5em">
                    {d.short}
                  </button>
                  <input
                    type="number"
                    min="0"
                    step={d.doseRange.step}
                    value={doses[id]}
                    onChange={(e) => setDoses({ ...doses, [id]: Math.max(0, Number((e.target as HTMLInputElement).value)) })}
                  />
                  <span class="tiny muted">{d.doseUnit}</span>
                </div>
              );
            })}
          </div>
          <div class="row" style="margin-top:10px">
            <button type="button" class="btn primary" disabled={busy || selected.length === 0} onClick={run}>
              {busy ? 'Running…' : 'Run comparison'}
            </button>
            <span class="tiny muted">
              Each column is run on the patient as they are now, for 25 simulated minutes, from the same
              starting point.
            </span>
          </div>
        </Card>

        <Card title="Receptor profiles at the doses chosen">
          <div class="scroll-x">
            <table class="data">
              <thead>
                <tr>
                  <th>Drug</th>
                  {RECEPTORS.map((r) => (
                    <th key={r} class="num">
                      {RECEPTOR_LABEL[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selected.map((id) => (
                  <tr key={id}>
                    <td style={`color:${DRUGS[id].colour}; font-weight:600`}>{DRUGS[id].short}</td>
                    {RECEPTORS.map((r) => {
                      const v = receptorEffect(DRUGS[id].receptors[r], doses[id]);
                      return (
                        <td key={r} class="num" style={v < 0.02 ? 'color:var(--ink-faint)' : ''}>
                          {v < 0.005 ? '—' : `${(v * 100).toFixed(0)}%`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="tiny muted">
            Fraction of each receptor's modelled maximum effect at the dose in the box, from the dose–response
            curves in the pharmacology module. These are the model's parameters, chosen to reproduce the
            clinically described behaviour of each drug — they are not measured receptor occupancies.
          </p>
        </Card>
      </div>

      {results && (
        <Card title="Result" class="scroll-x" >
          <table class="data">
            <thead>
              <tr>
                <th>Variable</th>
                <th class="num">Baseline</th>
                {selected.map((id) => (
                  <th key={id} class="num" style={`color:${DRUGS[id].colour}`}>
                    {DRUGS[id].short}
                    <div class="tiny muted">
                      {formatDose(DRUGS[id], doses[id])} {DRUGS[id].doseUnit}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <td>
                    {row.label} {row.unit && <span class="tiny muted">{row.unit}</span>}
                  </td>
                  <td class="num">{row.read(results.baseline).toFixed(row.dp)}</td>
                  {selected.map((id) => {
                    const f = results.byDrug[id];
                    if (!f) return <td key={id} class="num">—</td>;
                    const v = row.read(f);
                    const delta = v - row.read(results.baseline);
                    return (
                      <td key={id} class="num">
                        {v.toFixed(row.dp)}
                        <span class="tiny muted">
                          {' '}
                          ({delta >= 0 ? '+' : '−'}
                          {Math.abs(delta).toFixed(row.dp)})
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p class="tiny muted" style="margin-top:6px">
            Run on {results.patientNote}. Nothing here is a recommendation: a column that raises the pressure
            most is not therefore the best drug, and the oxygen columns are often where the difference lies.
          </p>
        </Card>
      )}
    </main>
  );
}
