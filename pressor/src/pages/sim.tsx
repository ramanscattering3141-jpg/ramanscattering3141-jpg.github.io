// The medication laboratory: the page the application opens on.

import { useState } from 'preact/hooks';
import { Monitor } from '../ui/Monitor';
import { DrugPanel } from '../ui/DrugPanel';
import { MechanismPanel } from '../ui/MechanismPanel';
import { TrendChart } from '../ui/TrendChart';
import { Predict } from '../ui/Predict';
import { Card, clockText, Disclaimer } from '../ui/kit';
import { PhysioPanel } from '../ui/PhysioPanel';
import { receptorActivityByDrug } from '../engine/simulate';
import { DRUGS, formatDose, norepinephrineEquivalent, rateToDose } from '../engine/pharmacology';
import { DRUG_IDS } from '../engine/types';
import { scenarioById } from '../engine/scenarios';
import { href } from '../router';
import { useSim } from '../store';

export function SimPage() {
  const sim = useSim();
  const perDrug = receptorActivityByDrug(sim.state);
  const [showPredict, setShowPredict] = useState(false);
  const scenario = sim.scenarioId ? scenarioById.get(sim.scenarioId) : undefined;

  const doses = {} as Record<(typeof DRUG_IDS)[number], number>;
  for (const id of DRUG_IDS) {
    doses[id] = sim.pumps[id].on
      ? rateToDose(DRUGS[id], sim.pumps[id].rateMlPerHour, sim.pumps[id].perMl, sim.patient.weightKg)
      : 0;
  }
  const nee = norepinephrineEquivalent(doses, sim.patient.weightKg);
  const running = DRUG_IDS.filter((id) => sim.pumps[id].on);

  const baselineValues = {
    map: sim.baseline.haemo.map,
    hr: sim.baseline.haemo.heartRate,
    co: sim.baseline.haemo.cardiacOutput,
    svr: sim.baseline.haemo.svr,
    sv: sim.baseline.haemo.strokeVolume,
    cvp: sim.baseline.haemo.cvp,
    wedge: sim.baseline.haemo.wedge,
    lactate: sim.baseline.haemo.lactate,
    svo2: sim.baseline.haemo.svo2 * 100,
  };

  return (
    <main class="page">
      <h1 class="visually-first">Medication laboratory</h1>
      <Disclaimer />
      {scenario && (
        <Card
          title={`Scenario — ${scenario.title}`}
          right={<a class="tiny" href={href('/scenarios', { case: scenario.id })}>Full brief and debrief</a>}
          class="stack"
        >
          <p class="small">{scenario.oneLine}</p>
        </Card>
      )}
      <div class="sim-layout" style="margin-top:12px">
        <div class="sim-col">
          <Monitor frame={sim.frame} />
          <Card
            title="Trends"
            right={
              <span class="tiny muted">
                {sim.running ? `running at ${sim.speed}×` : 'paused'} · {clockText(sim.state.t)}
              </span>
            }
          >
            <TrendChart trend={sim.trend} baseline={baselineValues} />
          </Card>
          <Card title="What has been done">
            <div class="log">
              {sim.log.length === 0 && <p class="tiny muted">Nothing yet.</p>}
              {sim.log.map((e) => (
                <div key={e.id} class="log-entry">
                  <time>{clockText(e.t)}</time>
                  <span>
                    {e.text}
                    {e.drug && e.newDose !== undefined && (
                      <span class="muted">
                        {' '}
                        → {e.newDose === 0 ? 'off' : `${formatDose(DRUGS[e.drug], e.newDose)} ${DRUGS[e.drug].doseUnit}`}
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div class="sim-col">
          <Card
            title="Infusions"
            right={
              running.length > 0 ? (
                <span class="tiny muted" title="Noradrenaline-equivalent dose: a rough common scale for vasopressor burden. The conversion factors are an explicit assumption of this model and are listed under The model.">

                  NE-equivalent {nee.toFixed(2)} mcg/kg/min
                </span>
              ) : undefined
            }
          >
            <div class="stack" style="gap:8px">
              {DRUG_IDS.map((id) => (
                <DrugPanel key={id} id={id} perDrug={perDrug} />
              ))}
            </div>
          </Card>

          <MechanismPanel />

          <Card
            title="Prediction exercise"
            right={
              <button type="button" class="btn tiny" onClick={() => setShowPredict(!showPredict)}>
                {showPredict ? 'Hide' : 'Open'}
              </button>
            }
          >
            {showPredict ? (
              <Predict />
            ) : (
              <p class="tiny muted">
                Commit to what each variable will do before you start an infusion, then see how the model
                answered.
              </p>
            )}
          </Card>

          <Card title="This patient" right={<a class="tiny" href={href('/physiology')}>Physiology laboratory</a>}>
            <details class="more" open={false}>
              <summary>Adjust the patient's own physiology</summary>
              <PhysioPanel
                only={['bloodVolumeL', 'venousCapacitance', 'lvContractility', 'rvContractility', 'arterialTone', 'pulmonaryTone', 'intrinsicHeartRate']}
              />
            </details>
          </Card>
        </div>
      </div>
    </main>
  );
}
