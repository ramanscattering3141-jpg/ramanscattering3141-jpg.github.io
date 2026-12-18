// How receptor activation becomes physiology.
//
// This is the only place where a drug touches the circulation, and it touches it through receptors
// alone: nothing here knows which drug is running. A drug that raises blood pressure does so because
// its receptor profile raises arteriolar tone or recruits venous volume, never because it has been
// given a blood-pressure effect of its own.
//
// The coefficients are gains, not measurements. They set how far each receptor can move each
// property between no occupancy and full occupancy, and were chosen so that the clinical dose ranges
// in pharmacology.ts produce changes of the size reported in human haemodynamic studies. They are
// listed in COUPLING so the interface can show them and so they can be argued with.

import type { ReceptorActivity } from './types';

export interface CouplingTerm {
  /** Receptor → gain. A negative gain opposes the property. */
  gains: Partial<Record<keyof ReceptorActivity, number>>;
  label: string;
  note: string;
}

export const COUPLING: Record<string, CouplingTerm> = {
  arterialTone: {
    gains: { a1: 1.4, a2: 0.45, v1: 1.5, b2: -0.5, pde3: -0.55 },
    label: 'Arteriolar tone',
    note: 'α₁ and V₁ₐ contract arteriolar smooth muscle, β₂ and PDE-3 inhibition relax it. V₁ₐ is given a slightly larger gain than α₁ because vasopressin raises resistance without any opposing β effect.',
  },
  venousTone: {
    gains: { a1: 1.0, a2: 0.3, v1: 0.6, b2: -0.35, pde3: -0.5 },
    label: 'Venous tone',
    note: 'Venoconstriction shifts blood from the unstressed to the stressed compartment, raising mean systemic filling pressure and venous return. This is how norepinephrine increases preload (Persichini 2012; Monnet 2011).',
  },
  contractility: {
    gains: { b1: 1.0, pde3: 0.85 },
    label: 'Contractility (Ees)',
    note: 'β₁ raises contractility through Gs–adenylyl cyclase–cAMP; PDE-3 inhibition raises the same cAMP by preventing its breakdown, which is why milrinone works in a β-blocked or desensitised heart.',
  },
  chronotropy: {
    gains: { b1: 0.42, b2: 0.12, pde3: 0.15 },
    label: 'Heart rate',
    note: 'Direct effect on the sinus node, before the baroreflex. A drug that raises blood pressure can therefore slow the heart overall even while stimulating β₁.',
  },
  lusitropy: {
    gains: { b1: 0.3, pde3: 0.55 },
    label: 'Relaxation (lusitropy)',
    note: 'Faster calcium reuptake into the sarcoplasmic reticulum lowers the filling pressure needed for a given end-diastolic volume. PDE-3 inhibition is the stronger lusitrope.',
  },
  pulmonaryTone: {
    gains: { a1: 0.7, a2: 0.2, v1: 0.25, b2: -0.4, pde3: -0.9 },
    label: 'Pulmonary arteriolar tone',
    note: 'The pulmonary bed is not the systemic bed. Vasopressin constricts human pulmonary artery much less than radial artery (Currigan 2014), and PDE-3 inhibition is a relatively strong pulmonary vasodilator — the reason milrinone is reached for in right ventricular failure.',
  },
};

function sum(term: CouplingTerm, r: ReceptorActivity): number {
  let s = 0;
  for (const [rec, gain] of Object.entries(term.gains)) s += (gain as number) * r[rec as keyof ReceptorActivity];
  return s;
}

/** Multipliers the circulation model applies to the patient's own properties. */
export interface DrugModifiers {
  arterialTone: number;
  /** Multiplies venous capacitance: below 1 means venoconstriction (less unstressed volume). */
  venousCapacitance: number;
  contractility: number;
  chronotropy: number;
  /** Multiplies passive stiffness: below 1 means better relaxation. */
  stiffness: number;
  pulmonaryTone: number;
}

export function modifiers(r: ReceptorActivity): DrugModifiers {
  return {
    arterialTone: Math.max(0.25, 1 + sum(COUPLING.arterialTone, r)),
    venousCapacitance: 1 / Math.max(0.4, 1 + sum(COUPLING.venousTone, r)),
    contractility: Math.max(0.5, 1 + sum(COUPLING.contractility, r)),
    chronotropy: Math.max(0.6, 1 + sum(COUPLING.chronotropy, r)),
    stiffness: 1 / Math.max(0.6, 1 + sum(COUPLING.lusitropy, r)),
    pulmonaryTone: Math.max(0.3, 1 + sum(COUPLING.pulmonaryTone, r)),
  };
}

/**
 * β₂ stimulation raises lactate without tissue hypoxia, by stimulating the Na⁺/K⁺-ATPase and
 * aerobic glycolysis in skeletal muscle (Levy 2005). mmol/min added to lactate production.
 *
 * The coefficient is an assumption, calibrated so that full β₂ occupancy raises steady-state
 * lactate by about 1 mmol/L in a patient whose oxygen delivery is adequate — the order of the rise
 * reported with adrenaline infusions. The individual response varies several-fold, so this
 * reproduces the direction and the rough size, not any particular patient's number.
 */
export function aerobicLactate(r: ReceptorActivity): number {
  return 2.4 * r.b2;
}

/** A relative, unitless arrhythmia-risk index driven by β₁ stimulation and by rate. */
export function arrhythmiaIndex(r: ReceptorActivity, heartRate: number): number {
  return 1.6 * r.b1 + 0.3 * r.b2 + Math.max(0, (heartRate - 100) / 60);
}

/**
 * A relative index of the risk of digital, mesenteric and myocardial ischaemia from sustained
 * vasoconstriction. Exposure is in receptor-occupancy·minutes, so it builds while a high dose runs.
 */
export function ischaemiaIndex(r: ReceptorActivity, vasoconstrictorExposureMin: number): number {
  return 1.2 * r.a1 + 1.4 * r.v1 + vasoconstrictorExposureMin / 240;
}
