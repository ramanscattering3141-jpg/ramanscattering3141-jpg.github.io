// Section A: the physiology laboratory. The same engine, with the drugs out of the way.

import { Monitor } from '../ui/Monitor';
import { PhysioPanel } from '../ui/PhysioPanel';
import { TrendChart } from '../ui/TrendChart';
import { GuytonPlot } from '../ui/GuytonPlot';
import { Card, Disclaimer, RefList } from '../ui/kit';
import { describeState } from '../engine/explain';
import { NORMAL } from '../engine/config';
import { useSim } from '../store';
import type { PatientParams } from '../engine/types';

const EXPERIMENTS: Array<{ title: string; note: string; patch: Partial<PatientParams> }> = [
  {
    title: 'Bleed 1.5 litres',
    note: 'Watch the filling pressure fall before the arterial pressure does: the reflex defends the pressure, not the flow.',
    patch: { bloodVolumeL: NORMAL.bloodVolumeL - 1.5, haemoglobin: 95 },
  },
  {
    title: 'Venodilate without changing volume',
    note: 'The same blood is in the circulation, but more of it is unstressed, so mean systemic filling pressure falls and venous return falls with it.',
    patch: { venousCapacitance: 1.3 },
  },
  {
    title: 'Halve left ventricular contractility',
    note: 'Stroke volume falls, the ventricle operates further up its filling curve, and the wedge pressure rises.',
    patch: { lvContractility: NORMAL.lvContractility / 2 },
  },
  {
    title: 'Triple pulmonary vascular resistance',
    note: 'The right ventricle is afterload-sensitive: output falls, right atrial pressure rises, and the left ventricle is starved of preload.',
    patch: { pulmonaryTone: 3 },
  },
  {
    title: 'Vasodilatory shock',
    note: 'Arterial tone at 0.45. Cardiac output rises, but the pressure does not, because pressure is flow times resistance.',
    patch: { arterialTone: 0.45, venousCapacitance: 1.2 },
  },
  {
    title: 'Switch the baroreflex off',
    note: 'Useful when you want to see a drug\u2019s direct effect without the compensation that normally hides half of it.',
    patch: { baroreflexGain: 0 },
  },
];

export function PhysiologyPage() {
  const sim = useSim();
  const state = describeState(sim.frame);
  const baseline = {
    map: sim.baseline.haemo.map,
    hr: sim.baseline.haemo.heartRate,
    co: sim.baseline.haemo.cardiacOutput,
    svr: sim.baseline.haemo.svr,
    sv: sim.baseline.haemo.strokeVolume,
    cvp: sim.baseline.haemo.cvp,
    wedge: sim.baseline.haemo.wedge,
  };

  return (
    <main class="page">
      <h1 class="visually-first">Physiology laboratory</h1>
      <Disclaimer />
      <div class="sim-layout">
        <div class="sim-col">
          <Monitor frame={sim.frame} />
          <Card title="Venous return and cardiac function">
            <GuytonPlot haemo={sim.frame.haemo} />
          </Card>
          <Card title="Trends">
            <TrendChart
              trend={sim.trend}
              baseline={baseline}
              keys={['map', 'co', 'sv', 'cvp', 'wedge', 'hr']}
            />
          </Card>
          <Card title="Derived quantities">
            <table class="data">
              <tbody>
                <tr>
                  <td>Mean systemic filling pressure</td>
                  <td class="num">{sim.frame.haemo.pmsf.toFixed(1)}</td>
                  <td class="tiny muted">mmHg</td>
                </tr>
                <tr>
                  <td>Pressure gradient for venous return</td>
                  <td class="num">{(sim.frame.haemo.pmsf - sim.frame.haemo.cvp).toFixed(1)}</td>
                  <td class="tiny muted">mmHg</td>
                </tr>
                <tr>
                  <td>LV end-diastolic volume</td>
                  <td class="num">{sim.frame.haemo.lvEdv.toFixed(0)}</td>
                  <td class="tiny muted">mL</td>
                </tr>
                <tr>
                  <td>RV end-diastolic volume</td>
                  <td class="num">{sim.frame.haemo.rvEdv.toFixed(0)}</td>
                  <td class="tiny muted">mL</td>
                </tr>
                <tr>
                  <td>Arterial elastance (Ea)</td>
                  <td class="num">{sim.frame.haemo.arterialElastance.toFixed(2)}</td>
                  <td class="tiny muted">mmHg/mL</td>
                </tr>
                <tr>
                  <td>Ventriculo-arterial coupling (Ea/Ees)</td>
                  <td class="num">{sim.frame.haemo.coupling.toFixed(2)}</td>
                  <td class="tiny muted">optimal ≈ 0.6–1.0</td>
                </tr>
                <tr>
                  <td>Septal load on the left ventricle</td>
                  <td class="num">×{sim.frame.haemo.septalLoad.toFixed(2)}</td>
                  <td class="tiny muted">ventricular interdependence</td>
                </tr>
                <tr>
                  <td>Oxygen delivery (DO₂)</td>
                  <td class="num">{sim.frame.haemo.do2.toFixed(0)}</td>
                  <td class="tiny muted">mL/min</td>
                </tr>
                <tr>
                  <td>Rate–pressure product</td>
                  <td class="num">{sim.frame.haemo.ratePressureProduct.toFixed(0)}</td>
                  <td class="tiny muted">a crude index of myocardial oxygen demand</td>
                </tr>
              </tbody>
            </table>
          </Card>
        </div>

        <div class="sim-col">
          <Card title="Patient parameters">
            <PhysioPanel />
            <div class="row" style="margin-top:8px">
              <button type="button" class="btn" onClick={() => sim.reset()}>
                Healthy adult
              </button>
            </div>
          </Card>

          <Card title="Experiments">
            <div class="stack" style="gap:6px">
              {EXPERIMENTS.map((e) => (
                <div key={e.title}>
                  <button
                    type="button"
                    class="btn tiny"
                    onClick={() => sim.setPatient(e.patch, e.title)}
                  >
                    {e.title}
                  </button>
                  <div class="tiny muted">{e.note}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="What the model makes of this patient">
            <ul class="tight small">
              {state.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Card>

          <Card title="Where the structure comes from">
            <p class="small">
              The circulation is a lumped two-compartment loop. Venous return follows the gradient from mean
              systemic filling pressure to right atrial pressure; each ventricle is a time-varying elastance
              coupled to the arterial elastance of the circuit it ejects into; the two are joined by the
              pulmonary compartment and by the shared septum.
            </p>
            <RefList ids={['guyton1955', 'magder2016', 'suga1974', 'sunagawa1983', 'sunagawa1985', 'smith2004']} />
          </Card>
        </div>
      </div>
    </main>
  );
}
