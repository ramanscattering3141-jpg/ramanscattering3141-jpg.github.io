// Section C: clinical scenarios. Each one is a set of parameters for the same engine, not a script.
// There is no single right answer and nothing is marked: the debrief explains what the physiology
// was doing, and the simulator lets you check it.

import { useMemo, useState } from 'preact/hooks';
import { SCENARIOS, scenarioById } from '../engine/scenarios';
import { DRUGS } from '../engine/pharmacology';
import { Card, Disclaimer, RefList } from '../ui/kit';
import { Monitor } from '../ui/Monitor';
import { href, navigate } from '../router';
import { useSim } from '../store';
import { settle } from '../engine/simulate';

export function ScenariosPage(props: { query: URLSearchParams }) {
  const sim = useSim();
  const selectedId = props.query.get('case') ?? sim.scenarioId ?? SCENARIOS[0].id;
  const scenario = scenarioById.get(selectedId) ?? SCENARIOS[0];
  const [showDebrief, setShowDebrief] = useState(false);
  const loaded = sim.scenarioId === scenario.id;
  // A preview of the presenting haemodynamics, settled but not yet loaded into the live patient.
  const settled = useMemo(() => settle(scenario.params).frame, [scenario.id]);
  const preview = loaded ? sim.frame : settled;

  const start = () => {
    sim.loadScenario(scenario.id, scenario.params, scenario.title);
    setShowDebrief(false);
    navigate('/');
  };

  return (
    <main class="page">
      <h1 class="visually-first">Clinical scenarios</h1>
      <Disclaimer />
      <div class="row" style="margin-bottom:12px">
        {SCENARIOS.map((s) => (
          <a
            key={s.id}
            class={`btn tiny ${s.id === scenario.id ? 'on' : ''}`}
            href={href('/scenarios', { case: s.id })}
          >
            {s.title}
          </a>
        ))}
      </div>

      <div class="sim-layout">
        <div class="sim-col">
          <Card title="Presentation">
            <h2>{scenario.title}</h2>
            <p class="small muted">{scenario.oneLine}</p>
            {scenario.presentation.map((p) => (
              <p key={p} class="small">
                {p}
              </p>
            ))}
            <div class="card-title" style="margin-top:8px">At the bedside</div>
            <ul class="tight small">
              {scenario.bedside.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            <div class="row" style="margin-top:10px">
              <button type="button" class="btn primary" onClick={start}>
                {loaded ? 'Restart this patient' : 'Load this patient'}
              </button>
              {loaded && (
                <a class="btn" href={href('/')}>
                  Back to the simulator
                </a>
              )}
            </div>
          </Card>

          <Card title={loaded ? 'This patient now' : 'Presenting haemodynamics'}>
            <Monitor frame={preview} />
            {!loaded && (
              <p class="tiny muted" style="margin-top:6px">
                Calculated by settling the model on this scenario's parameters. Loading the patient starts the
                clock from here.
              </p>
            )}
          </Card>
        </div>

        <div class="sim-col">
          <Card title="Drugs this case is about">
            <ul class="tight small">
              {scenario.explore.map((id) => (
                <li key={id} style={`color:${DRUGS[id].colour}`}>
                  <span style="color:var(--ink)">{DRUGS[id].name}</span>
                </li>
              ))}
            </ul>
            <p class="tiny muted">
              Nothing stops you using the others. Comparing a drug that suits the problem with one that does
              not is most of the point.
            </p>
          </Card>

          <Card title="Things worth trying">
            <ul class="tight small">
              {scenario.experiments.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Card>

          <Card
            title="Debrief"
            right={
              <button type="button" class="btn tiny" onClick={() => setShowDebrief(!showDebrief)}>
                {showDebrief ? 'Hide' : 'Reveal'}
              </button>
            }
          >
            {showDebrief ? (
              <>
                <p class="small" style="font-weight:600">
                  {scenario.problem}
                </p>
                <ul class="tight small">
                  {scenario.debrief.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                <details class="more" open>
                  <summary>Sources for this case</summary>
                  <RefList ids={scenario.refs} />
                </details>
              </>
            ) : (
              <p class="tiny muted">
                Titrate first. The debrief says what the haemodynamic problem actually was and which of the
                model's relationships produced what you saw.
              </p>
            )}
          </Card>

          {scenario.stages && scenario.stages.length > 0 && (
            <Card title="This patient changes with time">
              <ul class="tight small">
                {scenario.stages.map((s) => (
                  <li key={s.label}>
                    At {s.atMinute} min — {s.label}
                  </li>
                ))}
              </ul>
              <p class="tiny muted">
                The change happens on the simulation clock, so it will arrive sooner at a higher speed.
              </p>
            </Card>
          )}
        </div>
      </div>
    </main>
  );
}
