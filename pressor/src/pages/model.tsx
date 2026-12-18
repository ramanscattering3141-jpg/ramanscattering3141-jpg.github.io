// What the model assumes, in full. Every number the engine uses is listed here with a label saying
// whether it is measured, derived from measured quantities, or an assumption made to get a working
// simulation. The assumptions are the ones to argue with.

import { documentedConstants } from '../engine/config';
import { COUPLING } from '../engine/effects';
import { DRUGS } from '../engine/pharmacology';
import { DRUG_IDS, RECEPTOR_LABEL, RECEPTORS } from '../engine/types';
import { Card, Pill, RefList } from '../ui/kit';

export function ModelPage() {
  const constants = documentedConstants();
  const groups = [...new Set(constants.map((c) => c.group))];

  return (
    <main class="page">
      <h1>The model</h1>
      <p class="small" style="max-width:70ch">
        A lumped-parameter circulation solved every 100 ms. Venous return follows the gradient from mean
        systemic filling pressure to right atrial pressure; each ventricle is a time-varying elastance that
        ejects against the arterial elastance of its circuit; the two ventricles are joined through the
        pulmonary compartment and through the shared septum. Drugs act only by changing the patient's own
        properties — tone, capacitance, contractility, relaxation, rate — never by adding a blood-pressure
        effect of their own.
      </p>

      <Card title="Core equations" class="stack">
        <ul class="tight small">
          <li>Cardiac output = heart rate × stroke volume ÷ 1000</li>
          <li>MAP ≈ (cardiac output × SVR ÷ 80) + CVP, with SVR in dyn·s·cm⁻⁵</li>
          <li>Mean systemic filling pressure = (systemic blood volume − unstressed volume) ÷ systemic compliance</li>
          <li>Venous return = (mean systemic filling pressure − right atrial pressure) ÷ resistance to venous return</li>
          <li>Stroke volume = [Ees × (EDV − V₀) − downstream pressure] ÷ (Ees + Ea), with Ea = R ÷ (T − t<sub>s</sub>/2)</li>
          <li>End-diastolic pressure = stiffness × P₀ × (e^(k(V − V₀)) − 1)</li>
          <li>DO₂ = cardiac output × (1.34 × haemoglobin × SaO₂ + dissolved O₂); SvO₂ = SaO₂ − VO₂ ÷ (CO × content)</li>
        </ul>
        <p class="tiny muted">
          Right atrial pressure is found by bisection on the pressure at which right ventricular output equals
          venous return; the left ventricle is then solved against the pulmonary venous pressure that results.
        </p>
      </Card>

      <Card title="Dose–response parameters" class="scroll-x">
        <p class="small">
          Each drug acts through a Hill function of the <em>delivered dose</em> for each receptor. These
          parameters are not measured receptor affinities, and the model makes no claim that they are. They
          were chosen so that the clinical dose ranges produce changes of the size reported in human
          haemodynamic studies, and so that each drug's relative receptor balance matches its described
          pharmacology.
        </p>
        <table class="data">
          <thead>
            <tr>
              <th>Drug</th>
              <th>Dose unit</th>
              <th class="num">Range</th>
              {RECEPTORS.map((r) => (
                <th key={r} class="num">
                  {RECEPTOR_LABEL[r]}
                  <div class="tiny muted">EC₅₀ · E<sub>max</sub></div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DRUG_IDS.map((id) => {
              const d = DRUGS[id];
              return (
                <tr key={id}>
                  <td style={`color:${d.colour}; font-weight:600`}>{d.short}</td>
                  <td class="tiny">{d.doseUnit}</td>
                  <td class="num tiny">
                    {d.doseRange.min}–{d.doseRange.max}
                  </td>
                  {RECEPTORS.map((r) => {
                    const dr = d.receptors[r];
                    return (
                      <td key={r} class="num tiny">
                        {dr ? `${dr.ec50} · ${dr.emax}` : '—'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card title="Pharmacokinetics" class="scroll-x">
        <table class="data">
          <thead>
            <tr>
              <th>Drug</th>
              <th class="num">Plasma τ (min)</th>
              <th class="num">k<sub>e0</sub> (/min)</th>
              <th class="num">Renal fraction</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {DRUG_IDS.map((id) => {
              const d = DRUGS[id];
              return (
                <tr key={id}>
                  <td style={`color:${d.colour}; font-weight:600`}>{d.short}</td>
                  <td class="num">{d.pk.plasmaTau}</td>
                  <td class="num">{d.pk.ke0}</td>
                  <td class="num">{d.pk.renalFraction.toFixed(2)}</td>
                  <td class="tiny">{d.pk.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card title="Receptor-to-physiology coupling" class="stack">
        <p class="small">
          The gains below are the only route from a receptor to the circulation. A negative gain opposes the
          property. They are gains, not measurements.
        </p>
        {Object.entries(COUPLING).map(([key, term]) => (
          <div key={key}>
            <div class="row" style="gap:6px">
              <strong class="small">{term.label}</strong>
              {(Object.entries(term.gains) as Array<[string, number]>).map(([r, g]) => (
                <Pill key={r} title={`${g > 0 ? 'increases' : 'opposes'} ${term.label.toLowerCase()}`}>
                  {RECEPTOR_LABEL[r as keyof typeof RECEPTOR_LABEL]} {g > 0 ? '+' : '−'}
                  {Math.abs(g).toFixed(2)}
                </Pill>
              ))}
            </div>
            <p class="tiny muted">{term.note}</p>
          </div>
        ))}
      </Card>

      <Card title="Configuration constants" class="scroll-x">
        <p class="small">
          Labelled by how well established each value is. <Pill>measured</Pill> values come from human
          physiological measurement, <Pill>derived</Pill> ones follow from those, and{' '}
          <Pill kind="assumption">assumption</Pill> marks a number chosen to make the model behave, for which
          a different value would be defensible.
        </p>
        {groups.map((g) => (
          <div key={g}>
            <div class="card-title" style="margin-top:8px">{g}</div>
            <table class="data">
              <thead>
                <tr>
                  <th>Constant</th>
                  <th class="num">Value</th>
                  <th>Unit</th>
                  <th>Basis</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {constants
                  .filter((c) => c.group === g)
                  .map((c) => (
                    <tr key={c.key}>
                      <td class="tiny">{c.key}</td>
                      <td class="num">{c.value}</td>
                      <td class="tiny muted">{c.unit}</td>
                      <td>
                        <Pill kind={c.certainty === 'assumption' ? 'assumption' : ''}>{c.certainty}</Pill>
                      </td>
                      <td class="tiny">{c.note}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ))}
      </Card>

      <Card title="Noradrenaline-equivalent dose">
        <p class="small">
          The summary figure on the simulator converts the running infusions to a single noradrenaline-equivalent
          dose: adrenaline 1:1, phenylephrine 10:1 on a per-kilogram basis, and vasopressin 0.04 units/min counted
          as 0.1 mcg/kg/min. Equivalence tables of this kind are conventions for describing vasopressor burden,
          not statements of equal potency at the receptor, and published versions of them differ.
        </p>
      </Card>

      <Card title="What the model leaves out">
        <ul class="tight small">
          <li>No pulsatile ventricular interaction beat to beat: the septal term is a steady-state stiffening.</li>
          <li>No coronary circulation, so myocardial ischaemia appears only as an index, never as a fall in contractility.</li>
          <li>No autoregulation of regional beds, and no renal, splanchnic or cerebral flow.</li>
          <li>No tachyphylaxis, receptor downregulation, acidosis-induced catecholamine resistance or steroid effect.</li>
          <li>No arrhythmia: the arrhythmia index rises with β₁ activity and rate, but the rhythm never changes.</li>
          <li>No fluid shifts, capillary leak or redistribution between compartments other than the two modelled.</li>
          <li>Vasopressin's V₂ effects are described in the drug pages but are not simulated: the model has no kidney.</li>
        </ul>
      </Card>

      <Card title="Principal sources for the structure">
        <RefList
          ids={[
            'guyton1955',
            'magder2016',
            'suga1974',
            'sunagawa1983',
            'sunagawa1985',
            'smith2004',
            'persichini2012',
            'monnet2011',
            'hamzaoui2010',
          ]}
        />
      </Card>
    </main>
  );
}
