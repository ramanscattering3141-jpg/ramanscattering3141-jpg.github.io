// The simulation store: one running patient, shared by every page.
//
// The interface never computes a haemodynamic number. It holds the patient's parameters and the
// pump settings, hands them to the engine, and displays what comes back.

import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NORMAL } from './engine/config';
import { DRUGS, doseToRate, rateToDose } from './engine/pharmacology';
import { advance, evaluate, initialState, noInfusions, settle, STEP, type Frame } from './engine/simulate';
import { DRUG_IDS, type DrugId, type Infusion, type PatientParams, type SimState } from './engine/types';

/** What the pump is set to. The delivered dose is derived from these, never set directly. */
export interface PumpSetting {
  on: boolean;
  /** Concentration of the made-up syringe or bag, in the drug's concentration unit. */
  perMl: number;
  /** Pump rate, mL/hour. */
  rateMlPerHour: number;
}

export type Pumps = Record<DrugId, PumpSetting>;

export function defaultPumps(weightKg: number): Pumps {
  const out = {} as Pumps;
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    out[id] = {
      on: false,
      perMl: drug.concentrations[0].perMl,
      rateMlPerHour: doseToRate(drug, drug.doseRange.typicalStart, drug.concentrations[0].perMl, weightKg),
    };
  }
  return out;
}

export type Loading = Partial<Record<DrugId, { dose: number; untilT: number }>>;

export function pumpsToInfusions(
  pumps: Pumps,
  weightKg: number,
  loading?: Loading,
  t = 0,
): Record<DrugId, Infusion> {
  const out = noInfusions();
  for (const id of DRUG_IDS) {
    const p = pumps[id];
    let dose = p.on ? rateToDose(DRUGS[id], p.rateMlPerHour, p.perMl, weightKg) : 0;
    let on = p.on;
    const load = loading?.[id];
    if (load && t < load.untilT) {
      // A loading dose is a second infusion running into the same patient for its stated time.
      dose += load.dose;
      on = true;
    }
    out[id] = { on, dose };
  }
  return out;
}

/** The dose, in the drug's own units, that its conventional loading infusion delivers. */
export function loadingDose(id: DrugId, weightKg: number): number | null {
  const drug = DRUGS[id];
  if (!drug.loading) return null;
  const mcgPerMinute = (drug.loading.mcgPerKg * weightKg) / drug.loading.overMinutes;
  return drug.doseUnit === 'mcg/kg/min' ? mcgPerMinute / weightKg : mcgPerMinute;
}

export interface TrendPoint {
  t: number;
  map: number;
  hr: number;
  co: number;
  svr: number;
  sv: number;
  cvp: number;
  wedge: number;
  lactate: number;
  svo2: number;
}

export interface LogEntry {
  id: number;
  t: number;
  kind: 'drug' | 'physiology' | 'scenario' | 'note';
  text: string;
  drug?: DrugId;
  oldDose?: number;
  newDose?: number;
  /** Frames either side of the change, for the explanation panel. */
  before?: Frame;
  after?: Frame;
  /** Filled in once the patient has had time to respond. */
  settled?: Frame;
}

export interface Prediction {
  map: 'up' | 'down' | 'same';
  hr: 'up' | 'down' | 'same';
  co: 'up' | 'down' | 'same';
  svr: 'up' | 'down' | 'same';
  sv: 'up' | 'down' | 'same';
}

export const SPEEDS = [1, 2, 5, 15, 60] as const;
export type Speed = (typeof SPEEDS)[number];

export interface Sim {
  patient: PatientParams;
  setPatient: (p: Partial<PatientParams>, note?: string) => void;
  pumps: Pumps;
  setPump: (id: DrugId, p: Partial<PumpSetting>) => void;
  state: SimState;
  frame: Frame;
  /** The frame at the moment the scenario or reset was loaded, for before/after comparison. */
  baseline: Frame;
  trend: TrendPoint[];
  log: LogEntry[];
  running: boolean;
  setRunning: (b: boolean) => void;
  speed: Speed;
  setSpeed: (s: Speed) => void;
  reset: (p?: PatientParams, label?: string) => void;
  /** Start the drug's conventional loading infusion (milrinone). */
  bolus: (id: DrugId) => void;
  /** Loading infusions still running, by drug, with the simulation time they end. */
  loading: Partial<Record<DrugId, { dose: number; untilT: number }>>;
  /** Jump forward without waiting, for the slow drugs. */
  skipMinutes: (minutes: number) => void;
  scenarioId: string | null;
  loadScenario: (id: string, p: PatientParams, title: string) => void;
  prediction: { drug: DrugId; dose: number; prediction: Prediction; before: Frame } | null;
  setPrediction: (p: Sim['prediction']) => void;
  /** Mark a note in the log. */
  note: (text: string) => void;
}

export const SimContext = createContext<Sim | null>(null);

export function useSim(): Sim {
  const s = useContext(SimContext);
  if (!s) throw new Error('useSim used outside the simulation provider');
  return s;
}

const TREND_SECONDS = 1800;

/** Creates the running simulation. Called once, by the application shell. */
export function useSimulation(): Sim {
  const [patient, setPatientState] = useState<PatientParams>(NORMAL);
  const [pumps, setPumps] = useState<Pumps>(() => defaultPumps(NORMAL.weightKg));
  const [state, setState] = useState<SimState>(() => settle(NORMAL).state);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState<Speed>(5);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<Sim['prediction']>(null);
  const [baseline, setBaseline] = useState<Frame>(() => settle(NORMAL).frame);

  // Refs so the animation loop always sees current values without being restarted.
  const patientRef = useRef(patient);
  const pumpsRef = useRef(pumps);
  const stateRef = useRef(state);
  const runningRef = useRef(running);
  const speedRef = useRef<Speed>(speed);
  const [loading, setLoading] = useState<Loading>({});
  const loadingRef = useRef<Loading>(loading);
  const logIdRef = useRef(1);
  loadingRef.current = loading;
  patientRef.current = patient;
  pumpsRef.current = pumps;
  stateRef.current = state;
  runningRef.current = running;
  speedRef.current = speed;

  const frame = useMemo(() => evaluate(patient, state), [patient, state]);

  // The clock. Real time is multiplied by the speed and consumed in fixed engine steps, so the
  // result does not depend on the frame rate.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    let lastSample = -Infinity;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const realDt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!runningRef.current) return;
      carry += realDt * speedRef.current;
      const steps = Math.min(400, Math.floor(carry / STEP));
      if (steps <= 0) return;
      carry -= steps * STEP;
      let s = stateRef.current;
      const infusions = pumpsToInfusions(pumpsRef.current, patientRef.current.weightKg, loadingRef.current, s.t);
      for (let i = 0; i < steps; i++) {
        s = advance(patientRef.current, s, infusions, STEP);
      }
      stateRef.current = s;
      setState(s);
      if (s.t - lastSample >= 2) {
        lastSample = s.t;
        const f = evaluate(patientRef.current, s);
        const h = f.haemo;
        setTrend((prev) => {
          const next = [
            ...prev,
            {
              t: s.t,
              map: h.map,
              hr: h.heartRate,
              co: h.cardiacOutput,
              svr: h.svr,
              sv: h.strokeVolume,
              cvp: h.cvp,
              wedge: h.wedge,
              lactate: h.lactate,
              svo2: h.svo2 * 100,
            },
          ];
          const cutoff = s.t - TREND_SECONDS;
          return next.filter((p) => p.t >= cutoff);
        });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pushLog = (entry: Omit<LogEntry, 'id'>) => {
    setLog((prev) => [{ ...entry, id: logIdRef.current++ }, ...prev].slice(0, 60));
  };

  const setPump: Sim['setPump'] = (id, patch) => {
    const before = evaluate(patientRef.current, stateRef.current);
    const current = pumpsRef.current[id];
    const next = { ...current, ...patch };
    const weight = patientRef.current.weightKg;
    const oldDose = current.on ? rateToDose(DRUGS[id], current.rateMlPerHour, current.perMl, weight) : 0;
    const newDose = next.on ? rateToDose(DRUGS[id], next.rateMlPerHour, next.perMl, weight) : 0;
    setPumps((prev) => ({ ...prev, [id]: next }));
    // A change of concentration alone, with the rate adjusted to keep the dose, is not a change of
    // treatment: the log only records a change in what is actually delivered.
    if (Math.abs(newDose - oldDose) > Math.max(1e-6, Math.abs(oldDose) * 0.005)) {
      pushLog({
        t: stateRef.current.t,
        kind: 'drug',
        drug: id,
        oldDose,
        newDose,
        text: `${DRUGS[id].name} ${newDose === 0 ? 'stopped' : oldDose === 0 ? 'started' : newDose > oldDose ? 'increased' : 'reduced'}`,
        before,
      });
    }
  };

  const setPatient: Sim['setPatient'] = (patch, label) => {
    setPatientState((prev) => ({ ...prev, ...patch }));
    if (label) pushLog({ t: stateRef.current.t, kind: 'physiology', text: label });
  };

  const reset: Sim['reset'] = (p = NORMAL, label = 'Reset to a healthy adult') => {
    const { state: s, frame: f } = settle(p);
    setPatientState(p);
    setPumps(defaultPumps(p.weightKg));
    stateRef.current = s;
    setState(s);
    setTrend([]);
    setBaseline(f);
    setLoading({});
    setScenarioId(null);
    setPrediction(null);
    setLog([{ id: logIdRef.current++, t: 0, kind: 'note', text: label }]);
  };

  const loadScenario: Sim['loadScenario'] = (id, p, title) => {
    const { state: s, frame: f } = settle(p);
    setPatientState(p);
    setPumps(defaultPumps(p.weightKg));
    stateRef.current = s;
    setState(s);
    setTrend([]);
    setBaseline(f);
    setLoading({});
    setScenarioId(id);
    setPrediction(null);
    setRunning(true);
    setLog([{ id: logIdRef.current++, t: 0, kind: 'scenario', text: title }]);
  };

  const bolus: Sim['bolus'] = (id) => {
    const drug = DRUGS[id];
    const dose = loadingDose(id, patientRef.current.weightKg);
    if (!drug.loading || dose === null) return;
    setLoading((prev) => ({
      ...prev,
      [id]: { dose, untilT: stateRef.current.t + drug.loading!.overMinutes * 60 },
    }));
    pushLog({
      t: stateRef.current.t,
      kind: 'drug',
      drug: id,
      text: `${drug.name} loading infusion, ${drug.loading.mcgPerKg} mcg/kg over ${drug.loading.overMinutes} min`,
      before: evaluate(patientRef.current, stateRef.current),
    });
  };

  const skipMinutes: Sim['skipMinutes'] = (minutes) => {
    const infusions = pumpsToInfusions(
      pumpsRef.current,
      patientRef.current.weightKg,
      loadingRef.current,
      stateRef.current.t,
    );
    const s = advance(patientRef.current, stateRef.current, infusions, minutes * 60);
    stateRef.current = s;
    setState(s);
    pushLog({ t: s.t, kind: 'note', text: `Skipped forward ${minutes} minutes` });
  };

  const note: Sim['note'] = (text) => pushLog({ t: stateRef.current.t, kind: 'note', text });

  return {
    patient,
    setPatient,
    pumps,
    setPump,
    state,
    frame,
    baseline,
    trend,
    log,
    running,
    setRunning,
    speed,
    setSpeed,
    reset,
    bolus,
    loading,
    skipMinutes,
    scenarioId,
    loadScenario,
    prediction,
    setPrediction,
    note,
  };
}

export { initialState, DRUGS };
