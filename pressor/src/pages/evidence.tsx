// Clinical evidence. Three kinds of claim are kept apart on purpose: what physiology shows, what
// randomised trials measured, and what a guideline panel recommends.

import { useState } from 'preact/hooks';
import { GUIDELINES, TRIALS, guidelinesByDrug, trialsByDrug, type TrialCard } from '../content/evidence';
import { DRUG_CONTENT } from '../content/drugs';
import { DRUGS } from '../engine/pharmacology';
import { DRUG_IDS, RECEPTOR_LABEL, type DrugId, type Receptor } from '../engine/types';
import { ref } from '../content/refs';
import { Card, Pill, RefLine, RefList } from '../ui/kit';
import { href } from '../router';

function Trial(props: { trial: TrialCard }) {
  const r = ref(props.trial.refId);
  return (
    <Card
      title={r.shortName ?? `${r.authors.split(',')[0]} ${r.year}`}
      right={<Pill kind={r.kind === 'rct' ? 'rct' : r.kind}>{r.kind === 'rct' ? 'Randomised trial' : r.kind}</Pill>}
    >
      <p class="small" style="font-weight:600">{r.title}</p>
      <table class="data">
        <tbody>
          <tr>
            <th style="width:9em">Design</th>
            <td>{props.trial.design}</td>
          </tr>
          <tr>
            <th>Population</th>
            <td>{props.trial.population}</td>
          </tr>
          <tr>
            <th>Intervention</th>
            <td>{props.trial.intervention}</td>
          </tr>
          <tr>
            <th>Comparator</th>
            <td>{props.trial.comparator}</td>
          </tr>
          <tr>
            <th>Primary outcome</th>
            <td>{props.trial.primaryOutcome}</td>
          </tr>
        </tbody>
      </table>
      <div class="card-title" style="margin-top:8px">Main findings</div>
      <ul class="tight small">
        {props.trial.findings.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <div class="card-title">Limitations</div>
      <ul class="tight small">
        {props.trial.limitations.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <div class="grid2" style="margin-top:6px">
        <div class="alert good">
          <strong>What it establishes.</strong> {props.trial.whatItEstablishes}
        </div>
        <div class="alert warn">
          <strong>What it does not.</strong> {props.trial.whatItDoesNot}
        </div>
      </div>
      <div style="margin-top:8px">
        <RefLine id={props.trial.refId} />
      </div>
    </Card>
  );
}

export function EvidencePage(props: { query: URLSearchParams }) {
  const initial = (props.query.get('drug') as DrugId) ?? null;
  const [drug, setDrug] = useState<DrugId | null>(DRUG_IDS.includes(initial as DrugId) ? initial : null);

  const trials = drug ? trialsByDrug(drug) : TRIALS;
  const guidelines = drug ? guidelinesByDrug(drug) : GUIDELINES;
  const content = drug ? DRUG_CONTENT[drug] : null;

  return (
    <main class="page">
      <h1 class="visually-first">Clinical evidence</h1>
      <div class="row" style="margin-bottom:12px">
        <button type="button" class={`btn tiny ${drug === null ? 'on' : ''}`} onClick={() => setDrug(null)}>
          Everything
        </button>
        {DRUG_IDS.map((id) => (
          <button key={id} type="button" class={`btn tiny ${drug === id ? 'on' : ''}`} onClick={() => setDrug(id)}>
            {DRUGS[id].short}
          </button>
        ))}
      </div>

      {content && drug && (
        <Card title={`${DRUGS[drug].name} — pharmacology`} class="stack">
          <p class="small">{content.summary}</p>
          <div class="grid2">
            <div>
              <div class="card-title">Receptors</div>
              <ul class="tight small">
                {(Object.entries(content.receptorNotes) as Array<[Receptor, string]>).map(([r, note]) => (
                  <li key={r}>
                    <strong>{RECEPTOR_LABEL[r]}</strong> — {note}
                  </li>
                ))}
              </ul>
              <div class="card-title">Inside the cell</div>
              <ul class="tight small">
                {content.cellular.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div class="card-title">Vessels</div>
              <ul class="tight small">
                {content.vascular.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
            <div>
              <div class="card-title">Heart</div>
              <ul class="tight small">
                {content.cardiac.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div class="card-title">Pulmonary circulation</div>
              <p class="small">{content.pulmonary}</p>
              <div class="card-title">Adverse effects</div>
              <ul class="tight small">
                {content.adverse.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
          <div class="grid2">
            <div>
              <div class="card-title">Where it is reasonable</div>
              <ul class="tight small">
                {content.indications.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
            <div>
              <div class="card-title">Where the evidence runs out</div>
              <ul class="tight small">
                {content.limitations.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
          <p class="tiny muted">{DRUGS[drug].pk.note}</p>
          <details class="more">
            <summary>Sources for this drug</summary>
            <RefList ids={content.refs} />
          </details>
          <p class="tiny">
            <a href={href('/', {})}>Open the simulator</a> and titrate it, or{' '}
            <a href={href('/compare')}>compare it against the others</a> in the same patient.
          </p>
        </Card>
      )}

      <h2 style="margin-top:16px">Guideline recommendations</h2>
      <p class="small muted">
        Recommendations are what a panel concluded after weighing the trials; they are not themselves
        experimental results, and the strength of a recommendation is separate from the certainty of the
        evidence behind it. The numbering and wording below are the Surviving Sepsis Campaign's own.
      </p>
      <div class="stack">
        {guidelines.map((g) => {
          const r = ref(g.refId);
          return (
            <Card key={`${g.refId}-${g.number}`} title={`${r.shortName ?? r.journal} · recommendation ${g.number}`}>
              <div class="row" style="margin-bottom:4px">
                <Pill kind="guideline">{g.strength === 'insufficient evidence' ? 'No recommendation' : `${g.strength} recommendation`}</Pill>
                {g.certainty && <Pill>certainty: {g.certainty}</Pill>}
                {g.status && <Pill>{g.status}</Pill>}
              </div>
              <p class="small">{g.text}</p>
              {g.remark && <p class="tiny muted">{g.remark}</p>}
              <RefLine id={g.refId} />
            </Card>
          );
        })}
        {guidelines.length === 0 && (
          <p class="small muted">
            No guideline recommendation in this collection addresses this drug directly. That absence is
            itself worth knowing: it usually means the comparative outcome evidence does not exist.
          </p>
        )}
      </div>

      <h2 style="margin-top:16px">Trials and comparative studies</h2>
      <div class="stack">
        {trials.map((t) => (
          <Trial key={t.refId} trial={t} />
        ))}
        {trials.length === 0 && (
          <p class="small muted">
            No randomised outcome trial in this collection studied this drug as the intervention. What exists
            for it is physiological and pharmacological work, listed above.
          </p>
        )}
      </div>
    </main>
  );
}
