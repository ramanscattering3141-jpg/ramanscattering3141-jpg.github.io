// The simulation: a clock, the drug compartments, the reflexes and the integration of the two
// blood-volume compartments. Deterministic — the same inputs always give the same patient.

import { CIRC, METAB, NORMAL, REFLEX } from './config';
import { solve, type EffectiveParams, type Solution } from './circulation';
import { aerobicLactate, arrhythmiaIndex, ischaemiaIndex, modifiers, type DrugModifiers } from './effects';
import { DRUGS, receptorEffect } from './pharmacology';
import { DRUG_IDS, RECEPTORS, type DrugId, type Infusion, type PatientParams, type ReceptorActivity, type SimState } from './types';

/** Fixed internal step, seconds. Small enough for the fastest process in the model (the reflexes). */
export const STEP = 0.1;

/**
 * Body surface area from weight alone (Costeff's approximation, which needs no height):
 * BSA ≈ (4W + 7)/(W + 90). Close enough for a cardiac index, and the only place height would be used.
 */
export function bsa(weightKg: number): number {
  return (4 * weightKg + 7) / (weightKg + 90);
}

export function zeroDrugRecord(): Record<DrugId, number> {
  return {
    norepinephrine: 0,
    epinephrine: 0,
    dobutamine: 0,
    milrinone: 0,
    vasopressin: 0,
    phenylephrine: 0,
  };
}

export function noInfusions(): Record<DrugId, Infusion> {
  const out = {} as Record<DrugId, Infusion>;
  for (const id of DRUG_IDS) out[id] = { on: false, dose: 0 };
  return out;
}

/** A fresh state for a patient, with the compartments already at their resting split. */
export function initialState(p: PatientParams): SimState {
  const totalMl = p.bloodVolumeL * 1000;
  return {
    t: 0,
    effect: zeroDrugRecord(),
    plasma: zeroDrugRecord(),
    systemicVolume: totalMl * 0.91,
    pulmonaryVolume: totalMl * 0.09,
    reflex: 0,
    // Start at the steady state the patient's own production and clearance imply, so a scenario
    // does not open with a lactate that is still on its way somewhere.
    lactate:
      METAB.lactateBaseline.value +
      p.lactateProduction / (0.5 * p.weightKg * METAB.lactateClearanceRate.value * Math.max(0.1, p.lactateClearance)),
    cyclePhase: 0,
    exposure: zeroDrugRecord(),
  };
}

/** Receptor activation summed over the drugs on board. */
export function receptorActivity(state: SimState): ReceptorActivity {
  const out = { a1: 0, a2: 0, b1: 0, b2: 0, v1: 0, pde3: 0 } as ReceptorActivity;
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    const level = state.effect[id];
    for (const r of RECEPTORS) {
      const e = receptorEffect(drug.receptors[r], level);
      // Two drugs at the same receptor do not simply add: occupancy saturates. Combine as
      // competing agonists on a shared pool, so two half-maximal drugs give less than a full effect.
      out[r] = out[r] + e - out[r] * e;
    }
  }
  return out;
}

/** Per-drug receptor activation, for the mechanism panel. */
export function receptorActivityByDrug(state: SimState): Record<DrugId, ReceptorActivity> {
  const out = {} as Record<DrugId, ReceptorActivity>;
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    const act = { a1: 0, a2: 0, b1: 0, b2: 0, v1: 0, pde3: 0 } as ReceptorActivity;
    for (const r of RECEPTORS) act[r] = receptorEffect(drug.receptors[r], state.effect[id]);
    out[id] = act;
  }
  return out;
}

/** The patient's properties after drugs and reflexes. */
export function effectiveParams(p: PatientParams, state: SimState, mods: DrugModifiers): EffectiveParams {
  const reflexHr = 1 + state.reflex * REFLEX.hrGain.value;
  const reflexTone = 1 + state.reflex * REFLEX.toneGain.value;
  const reflexVenous = 1 - state.reflex * REFLEX.venousGain.value;
  return {
    weightKg: p.weightKg,
    bloodVolumeMl: p.bloodVolumeL * 1000,
    venousCapacitance: p.venousCapacitance * mods.venousCapacitance * reflexVenous,
    lvEes: p.lvContractility * mods.contractility,
    rvEes: p.rvContractility * mods.contractility,
    lvStiffness: p.lvStiffness * mods.stiffness,
    rvStiffness: mods.stiffness,
    arterialTone: p.arterialTone * mods.arterialTone * reflexTone,
    pulmonaryTone: p.pulmonaryTone * mods.pulmonaryTone,
    heartRate: Math.min(METAB.maxHeartRate.value, p.intrinsicHeartRate * mods.chronotropy * reflexHr),
    vo2: p.vo2,
    haemoglobin: p.haemoglobin,
    sao2: p.sao2,
  };
}

export interface Frame {
  state: SimState;
  haemo: Solution;
  receptors: ReceptorActivity;
  modifiers: DrugModifiers;
  effective: EffectiveParams;
  arrhythmiaRisk: number;
  ischaemiaRisk: number;
  /** True when oxygen delivery has fallen below the supply-dependent threshold. */
  oxygenDebt: boolean;
}

/** Everything the interface needs for the current instant, without advancing time. */
export function evaluate(p: PatientParams, state: SimState): Frame {
  const receptors = receptorActivity(state);
  const mods = modifiers(receptors);
  const eff = effectiveParams(p, state, mods);
  const haemo = solve(eff, { systemic: state.systemicVolume, pulmonary: state.pulmonaryVolume });
  haemo.lactate = state.lactate;
  const vasoExposure = state.exposure.norepinephrine * 10 + state.exposure.phenylephrine / 10 + state.exposure.vasopressin * 100;
  return {
    state,
    haemo,
    receptors,
    modifiers: mods,
    effective: eff,
    arrhythmiaRisk: arrhythmiaIndex(receptors, haemo.heartRate),
    ischaemiaRisk: ischaemiaIndex(receptors, vasoExposure),
    oxygenDebt: haemo.oxygenDebt > 1,
  };
}

/**
 * Advance the simulation by one internal step. Returns a new state; the caller keeps the old one if
 * it wants to compare. `boluses` is a one-off amount added straight to the plasma compartment, used
 * for the milrinone loading dose.
 */
export function step(
  p: PatientParams,
  state: SimState,
  infusions: Record<DrugId, Infusion>,
  boluses?: Partial<Record<DrugId, number>>,
): SimState {
  const dtMin = STEP / 60;
  const next: SimState = {
    ...state,
    t: state.t + STEP,
    effect: { ...state.effect },
    plasma: { ...state.plasma },
    exposure: { ...state.exposure },
  };

  // Pharmacokinetics. The plasma compartment chases the delivered dose with the drug's own time
  // constant; the effect site then chases the plasma. Both are first order, so a change of rate
  // takes several time constants to show its full effect and the same to wash out.
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    const target = infusions[id].on ? infusions[id].dose : 0;
    // Renal elimination: a low creatinine clearance lengthens the plasma time constant in
    // proportion to the fraction of the drug the kidney handles.
    const renalFactor =
      1 + drug.pk.renalFraction * (Math.max(10, 100) / Math.max(10, p.creatinineClearance) - 1);
    const tau = drug.pk.plasmaTau * renalFactor;
    next.plasma[id] = state.plasma[id] + ((target - state.plasma[id]) / tau) * dtMin;
    if (boluses?.[id]) next.plasma[id] += boluses[id]!;
    next.effect[id] = state.effect[id] + (next.plasma[id] - state.effect[id]) * drug.pk.ke0 * dtMin;
    next.exposure[id] = state.exposure[id] + next.effect[id] * dtMin;
  }

  const receptors = receptorActivity(next);
  const mods = modifiers(receptors);
  const eff = effectiveParams(p, next, mods);
  const h = solve(eff, { systemic: state.systemicVolume, pulmonary: state.pulmonaryVolume });

  // Move blood between the compartments by the difference between right and left output. This is
  // what couples the two ventricles: a failing right ventricle empties the pulmonary compartment,
  // and the left ventricle then has nothing to eject.
  const netMlPerSecond = ((h.rvOutput - h.cardiacOutput) * 1000) / 60;
  const totalMl = p.bloodVolumeL * 1000;
  let pulmonary = state.pulmonaryVolume + netMlPerSecond * STEP;
  pulmonary = Math.max(60, Math.min(totalMl * 0.35, pulmonary));
  next.pulmonaryVolume = pulmonary;
  next.systemicVolume = totalMl - pulmonary;

  // Baroreflex: a first-order chase towards the output the current pressure error calls for.
  const error = (REFLEX.setpointMap.value - h.map) / REFLEX.errorScale.value;
  const targetReflex = Math.max(-1, Math.min(1, error)) * p.baroreflexGain;
  next.reflex = state.reflex + ((targetReflex - state.reflex) / REFLEX.tau.value) * STEP;

  // Lactate: anaerobic production when oxygen delivery is inadequate, plus the β₂-driven aerobic
  // production that makes adrenaline raise lactate in a patient who is not hypoperfused at all,
  // plus the patient's own non-hypoxic production. Cleared first order.
  // Lactate comes from three places the model keeps separate: oxygen delivery that has fallen
  // below the critical index, β₂-driven aerobic glycolysis, and whatever the illness itself is
  // producing. Only the first falls when an inotrope raises the cardiac output.
  const do2Index = h.do2 / bsa(p.weightKg);
  const deliveryDeficit = Math.max(0, METAB.criticalDo2Index.value - do2Index) * bsa(p.weightKg);
  const production =
    deliveryDeficit * METAB.lactatePerDo2Deficit.value +
    (h.oxygenDebt / 100) * METAB.lactatePerO2Debt.value +
    aerobicLactate(receptors) +
    p.lactateProduction;
  const clearance = METAB.lactateClearanceRate.value * p.lactateClearance * (next.lactate - METAB.lactateBaseline.value);
  // Production is mmol/min and clearance is per minute, so both are scaled to the step in minutes.
  const volumeOfDistribution = 0.5 * p.weightKg; // litres
  next.lactate = Math.max(0.2, state.lactate + (production / volumeOfDistribution - clearance) * dtMin);

  next.cyclePhase = (state.cyclePhase + (STEP * h.heartRate) / 60) % 1;
  return next;
}

/** Run the simulation forward by `seconds`, returning the final state. */
export function advance(
  p: PatientParams,
  state: SimState,
  infusions: Record<DrugId, Infusion>,
  seconds: number,
  boluses?: Partial<Record<DrugId, number>>,
): SimState {
  let s = state;
  const steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 0; i < steps; i++) s = step(p, s, infusions, i === 0 ? boluses : undefined);
  return s;
}

/** Settle a patient to a steady state, for a scenario's starting point. */
export function settle(p: PatientParams, infusions = noInfusions(), minutes = 12): { state: SimState; frame: Frame } {
  let s = initialState(p);
  s = advance(p, s, infusions, minutes * 60);
  s.t = 0;
  return { state: s, frame: evaluate(p, s) };
}

export { NORMAL, CIRC };
