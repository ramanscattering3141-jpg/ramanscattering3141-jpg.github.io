import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { href, useLocation } from './router';
import { scenarioById } from './engine/scenarios';
import { SimContext, useSimulation, SPEEDS, type Speed } from './store';
import { applyTheme, loadTheme, type Theme } from './ui/theme';
import { clockText, Seg } from './ui/kit';
import { SimPage } from './pages/sim';
import { PhysiologyPage } from './pages/physiology';
import { ScenariosPage } from './pages/scenarios';
import { ComparePage } from './pages/compare';
import { EvidencePage } from './pages/evidence';
import { ModelPage } from './pages/model';
import { AboutPage } from './pages/about';

const TABS: Array<{ path: string; label: string }> = [
  { path: '/', label: 'Medications' },
  { path: '/physiology', label: 'Physiology' },
  { path: '/scenarios', label: 'Scenarios' },
  { path: '/compare', label: 'Compare' },
  { path: '/evidence', label: 'Evidence' },
  { path: '/model', label: 'The model' },
  { path: '/about', label: 'About' },
];

export function App() {
  const sim = useSimulation();
  const loc = useLocation();
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const applied = useRef(new Set<string>());

  useEffect(() => applyTheme(theme), [theme]);

  // A scenario can deteriorate on a timer: apply any stage whose moment has arrived, once.
  useEffect(() => {
    if (!sim.scenarioId) {
      applied.current.clear();
      return;
    }
    const scenario = scenarioById.get(sim.scenarioId);
    if (!scenario?.stages) return;
    for (const stage of scenario.stages) {
      const key = `${sim.scenarioId}:${stage.label}`;
      if (applied.current.has(key)) continue;
      if (sim.state.t >= stage.atMinute * 60) {
        applied.current.add(key);
        sim.setPatient(stage.patch, stage.message);
      }
    }
  }, [sim.scenarioId, Math.floor(sim.state.t)]);

  useEffect(() => {
    document.title =
      sim.frame.haemo.map < 65
        ? `MAP ${sim.frame.haemo.map.toFixed(0)} · PressorLab`
        : 'PressorLab';
  }, [Math.round(sim.frame.haemo.map)]);

  // Memoised by route: the provider re-renders on every tick, and without this every page would be
  // diffed sixty times a second. Components that read the simulation subscribe through the context
  // and update on their own.
  const page = useMemo(() => {
    switch (loc.path) {
      case '/physiology':
        return <PhysiologyPage />;
      case '/scenarios':
        return <ScenariosPage query={loc.query} />;
      case '/compare':
        return <ComparePage />;
      case '/evidence':
        return <EvidencePage query={loc.query} />;
      case '/model':
        return <ModelPage />;
      case '/about':
        return <AboutPage />;
      default:
        return <SimPage />;
    }
  }, [loc.path, loc.query.toString()]);

  return (
    <SimContext.Provider value={sim}>
      <div class="shell">
        <header class="topbar">
          <a class="brand" href={href('/')}>
            <span>
              Pressor<span class="mark">Lab</span>
            </span>
            <small>cardiovascular pharmacology simulator</small>
          </a>
          <nav class="tabs">
            {TABS.map((t) => (
              <a key={t.path} href={href(t.path)} aria-current={loc.path === t.path ? 'page' : undefined}>
                {t.label}
              </a>
            ))}
          </nav>
          <span class="spacer" />
          <span class="clock" title="Simulation clock">
            {clockText(sim.state.t)}
          </span>
          <button
            type="button"
            class={`btn tiny ${sim.running ? 'on' : ''}`}
            onClick={() => sim.setRunning(!sim.running)}
          >
            {sim.running ? 'Pause' : 'Run'}
          </button>
          <Seg
            label="Speed"
            options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))}
            value={sim.speed}
            onChange={(s) => sim.setSpeed(s as Speed)}
          />
          <button type="button" class="btn tiny" onClick={() => sim.skipMinutes(5)} title="Advance the clock five minutes, for the slower drugs">
            +5 min
          </button>
          <button type="button" class="btn tiny" onClick={() => sim.reset()} title="Back to a healthy adult with no infusions">
            Reset
          </button>
          <Seg
            label="Colour theme"
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={theme}
            onChange={(t) => setTheme(t as Theme)}
          />
        </header>
        {page}
        <footer class="foot">
          PressorLab is an educational simulation of cardiovascular physiology and pharmacology. It is not a
          medical device, and nothing in it is clinical advice. ·{' '}
          <a href={href('/about')}>About and limitations</a> · <a href={href('/model')}>What the model assumes</a>
        </footer>
      </div>
    </SimContext.Provider>
  );
}
