import { Card, Disclaimer, RefList } from '../ui/kit';
import { REFS } from '../content/refs';
import { href } from '../router';

export function AboutPage() {
  const ids = Object.keys(REFS);
  return (
    <main class="page narrow">
      <h1>About PressorLab</h1>
      <Disclaimer>
        PressorLab simulates a simplified mathematical patient. Its numbers illustrate physiological
        relationships; they are not validated clinical predictions, they have not been checked against any
        patient, and they must not be used to guide treatment, choose a drug or set a dose for anyone. It is
        not a medical device and not a clinical decision-support system.
      </Disclaimer>

      <Card title="What it is for">
        <p class="small">
          Learning why a drug does what it does. Most vasopressor teaching is a table: this drug raises the
          pressure, that one raises the output. The table is not wrong, but it hides the mechanism, and the
          mechanism is what tells you when the table will mislead you. Here a drug has receptors and nothing
          else; the pressure change is a consequence, calculated from the same circulation every time, so the
          same drug in a different patient gives a different answer — as it does at the bedside.
        </p>
        <p class="small">
          Three places to start: the <a href={href('/')}>medication laboratory</a> if you want to titrate, the{' '}
          <a href={href('/physiology')}>physiology laboratory</a> if you want to see the circulation without
          drugs in the way, and the <a href={href('/scenarios')}>scenarios</a> if you want a patient to be
          wrong about.
        </p>
      </Card>

      <Card title="How to read the numbers">
        <ul class="tight small">
          <li>
            The engine is deterministic. The same patient, the same dose and the same elapsed time always give
            the same answer; there is no noise and no randomness anywhere.
          </li>
          <li>
            Everything on the monitor is calculated, including the arterial waveform. When the pulse pressure
            narrows it is because the model's stroke volume fell.
          </li>
          <li>
            The mechanism panel never asserts a direction. It reads the change off the numbers, so if the
            model does something a textbook would not predict, the panel says so rather than papering over it.
          </li>
          <li>
            Doses are delivered doses. Changing the concentration of the bag while holding the delivered dose
            changes nothing in the patient, which is the one piece of pump arithmetic worth internalising.
          </li>
          <li>
            Concentrations and dose ranges are educational defaults, not anyone's protocol. Local practice
            differs and the defaults here are configurable in the source.
          </li>
        </ul>
      </Card>

      <Card title="Limitations worth keeping in mind">
        <ul class="tight small">
          <li>
            A lumped model has no regional circulation. It cannot tell you anything about gut, kidney or brain
            perfusion, which is where several of these drugs do their real damage.
          </li>
          <li>
            Dose–response parameters are fitted to produce clinically described behaviour. They are not
            measured affinities and the model does not pretend to know receptor occupancy.
          </li>
          <li>
            Lactate is modelled as delivery-dependent production plus a β₂ term plus whatever the illness
            contributes. Real lactate kinetics are more complicated and considerably less obedient.
          </li>
          <li>
            Nothing adapts. There is no tolerance, no receptor downregulation, no acidosis-induced
            catecholamine resistance, and the patient never gets better on their own.
          </li>
          <li>
            The full list of constants, with how well established each one is, is on{' '}
            <a href={href('/model')}>the model page</a>.
          </li>
        </ul>
      </Card>

      <Card title="Evidence">
        <p class="small">
          Every reference in the application was checked against its PubMed record. Trial findings are reported
          as the sources state them, including the ones that found no difference, and guideline wording is
          quoted rather than paraphrased. Where a mechanism is described without an outcome trial behind it —
          vasopressin's relative pulmonary sparing, for instance — the pages say so.
        </p>
        <p class="small">
          The physiological, randomised and guideline claims are deliberately kept apart on the{' '}
          <a href={href('/evidence')}>evidence pages</a>. They answer different questions and conflating them is
          how teaching goes wrong.
        </p>
      </Card>

      <Card title={`All references (${ids.length})`}>
        <RefList ids={ids} />
      </Card>

      <Card title="Technical">
        <p class="small">
          TypeScript and Preact, no runtime dependencies beyond that. The engine in <code>src/engine</code> is
          independent of the interface and is exercised by unit tests covering the core equations, the
          dose-and-concentration arithmetic, the direction of each drug's effects and the stability of the
          integration. It is one of several physiology laboratories hosted on this site, alongside the ECG
          and renal laboratories.
        </p>
      </Card>
    </main>
  );
}
