// Drug definitions: receptor activity, dose–response parameters, pharmacokinetics and the dosing
// conventions the infusion panel offers.
//
// IMPORTANT, and stated on the page as well: the receptor potencies below are NOT measured receptor
// affinities. They are dose–response parameters chosen so that each drug's receptor profile turns on
// across its clinical infusion range in the order that human studies describe (for example,
// adrenaline's β effects appearing at lower doses than its α effects). Where a parameter is an
// assumption it says so, and every one of them is exposed here so it can be changed and argued with.

import type { DoseUnit, DrugId, Receptor } from './types';

export interface DoseResponse {
  /** Intrinsic activity at this receptor, 0–1. 0 = no meaningful activity. */
  emax: number;
  /** Dose giving half-maximal activity, in the drug's dose unit. */
  ec50: number;
  /** Hill coefficient. */
  hill: number;
}

export interface Concentration {
  /** Micrograms (or units) per millilitre of the made-up syringe or bag. */
  perMl: number;
  label: string;
}

export interface Drug {
  id: DrugId;
  name: string;
  /** British/International non-proprietary name, where it differs from the US name. */
  altName?: string;
  short: string;
  colour: string;
  doseUnit: DoseUnit;
  /** Educational default dose range; institutions differ, so these are starting points only. */
  doseRange: { min: number; max: number; step: number; typicalStart: number };
  /** Concentrations the panel offers. The first is the default. */
  concentrations: Concentration[];
  concentrationUnit: 'mcg/mL' | 'units/mL';
  receptors: Partial<Record<Receptor, DoseResponse>>;
  pk: {
    /** Time constant of the plasma compartment, minutes (≈ half-life / ln 2). */
    plasmaTau: number;
    /** Effect-site equilibration rate constant, per minute. */
    ke0: number;
    /** Fraction of clearance that is renal: scales the plasma time constant with creatinine clearance. */
    renalFraction: number;
    /** Human-readable summary shown in the mechanism panel. */
    note: string;
  };
  /** Whether a loading dose is conventional (milrinone), and its size. */
  loading?: { mcgPerKg: number; overMinutes: number; note: string };
}

export const DRUGS: Record<DrugId, Drug> = {
  norepinephrine: {
    id: 'norepinephrine',
    name: 'Norepinephrine',
    altName: 'noradrenaline',
    short: 'NE',
    colour: 'var(--dr-ne)',
    doseUnit: 'mcg/kg/min',
    doseRange: { min: 0, max: 2, step: 0.01, typicalStart: 0.05 },
    concentrations: [
      { perMl: 16, label: '16 mcg/mL (4 mg in 250 mL)' },
      { perMl: 32, label: '32 mcg/mL (8 mg in 250 mL)' },
      { perMl: 64, label: '64 mcg/mL (16 mg in 250 mL)' },
      { perMl: 128, label: '128 mcg/mL (32 mg in 250 mL)' },
    ],
    concentrationUnit: 'mcg/mL',
    receptors: {
      a1: { emax: 1.0, ec50: 0.3, hill: 1.2 },
      a2: { emax: 0.6, ec50: 0.6, hill: 1.2 },
      b1: { emax: 0.7, ec50: 0.5, hill: 1.2 },
      b2: { emax: 0.08, ec50: 1.2, hill: 1.2 },
    },
    pk: {
      plasmaTau: 1.6,
      ke0: 1.2,
      renalFraction: 0,
      note: 'Cleared in minutes by reuptake and by COMT and MAO, so a change of rate takes effect within a few minutes and washes out just as quickly.',
    },
  },

  epinephrine: {
    id: 'epinephrine',
    name: 'Epinephrine',
    altName: 'adrenaline',
    short: 'Epi',
    colour: 'var(--dr-epi)',
    doseUnit: 'mcg/kg/min',
    doseRange: { min: 0, max: 1, step: 0.01, typicalStart: 0.03 },
    concentrations: [
      { perMl: 16, label: '16 mcg/mL (4 mg in 250 mL)' },
      { perMl: 32, label: '32 mcg/mL (8 mg in 250 mL)' },
      { perMl: 64, label: '64 mcg/mL (16 mg in 250 mL)' },
    ],
    concentrationUnit: 'mcg/mL',
    receptors: {
      // β before α as the dose rises: this is the ordering the model is built to show.
      b1: { emax: 1.0, ec50: 0.04, hill: 1.2 },
      b2: { emax: 1.0, ec50: 0.05, hill: 1.2 },
      a1: { emax: 1.0, ec50: 0.25, hill: 1.3 },
      a2: { emax: 0.7, ec50: 0.4, hill: 1.3 },
    },
    pk: {
      plasmaTau: 1.5,
      ke0: 1.3,
      renalFraction: 0,
      note: 'Like norepinephrine, cleared within minutes by reuptake, COMT and MAO.',
    },
  },

  dobutamine: {
    id: 'dobutamine',
    name: 'Dobutamine',
    short: 'Dob',
    colour: 'var(--dr-dob)',
    doseUnit: 'mcg/kg/min',
    doseRange: { min: 0, max: 20, step: 0.5, typicalStart: 2.5 },
    concentrations: [
      { perMl: 1000, label: '1000 mcg/mL (250 mg in 250 mL)' },
      { perMl: 2000, label: '2000 mcg/mL (500 mg in 250 mL)' },
      { perMl: 4000, label: '4000 mcg/mL (1 g in 250 mL)' },
    ],
    concentrationUnit: 'mcg/mL',
    receptors: {
      b1: { emax: 1.0, ec50: 7, hill: 1.2 },
      b2: { emax: 0.45, ec50: 12, hill: 1.2 },
      a1: { emax: 0.3, ec50: 18, hill: 1.2 },
    },
    pk: {
      plasmaTau: 2.9,
      ke0: 0.9,
      renalFraction: 0,
      note: 'Half-life of about two minutes; cleared by COMT and conjugation, so the effect follows the rate within minutes.',
    },
  },

  milrinone: {
    id: 'milrinone',
    name: 'Milrinone',
    short: 'Milri',
    colour: 'var(--dr-mil)',
    doseUnit: 'mcg/kg/min',
    doseRange: { min: 0, max: 0.75, step: 0.0125, typicalStart: 0.25 },
    concentrations: [
      { perMl: 200, label: '200 mcg/mL (20 mg in 100 mL)' },
      { perMl: 100, label: '100 mcg/mL (10 mg in 100 mL)' },
      { perMl: 400, label: '400 mcg/mL (40 mg in 100 mL)' },
    ],
    concentrationUnit: 'mcg/mL',
    receptors: {
      pde3: { emax: 1.0, ec50: 0.35, hill: 1.4 },
    },
    pk: {
      // Bailey 1994: elimination half-life of the order of 50 minutes after cardiac surgery, longer in
      // heart failure; Woolfrey 1995 and Cox 2013 describe accumulation with renal dysfunction.
      plasmaTau: 110,
      ke0: 0.6,
      renalFraction: 0.85,
      note: 'Eliminated largely unchanged by the kidney. Without a loading dose it takes hours to reach a steady state, and in renal dysfunction it accumulates and its effects persist long after the infusion is stopped.',
    },
    loading: {
      mcgPerKg: 50,
      overMinutes: 10,
      note: 'A 50 mcg/kg load over 10 minutes brings the effect on within the hour instead of over several hours, at the cost of a sharper fall in blood pressure.',
    },
  },

  vasopressin: {
    id: 'vasopressin',
    name: 'Vasopressin',
    altName: 'argipressin, antidiuretic hormone',
    short: 'Vaso',
    colour: 'var(--dr-vaso)',
    doseUnit: 'units/min',
    doseRange: { min: 0, max: 0.06, step: 0.005, typicalStart: 0.03 },
    concentrations: [
      { perMl: 0.4, label: '0.4 units/mL (20 units in 50 mL)' },
      { perMl: 1, label: '1 unit/mL (20 units in 20 mL)' },
      { perMl: 0.2, label: '0.2 units/mL (20 units in 100 mL)' },
    ],
    concentrationUnit: 'units/mL',
    receptors: {
      v1: { emax: 1.0, ec50: 0.03, hill: 1.4 },
    },
    pk: {
      plasmaTau: 20,
      ke0: 0.35,
      renalFraction: 0.3,
      note: 'Half-life of the order of 10–20 minutes, so it takes longer to take effect and longer to wash out than the catecholamines. It is given at a fixed dose rather than titrated in most protocols.',
    },
  },

  phenylephrine: {
    id: 'phenylephrine',
    name: 'Phenylephrine',
    short: 'Phenyl',
    colour: 'var(--dr-phe)',
    doseUnit: 'mcg/min',
    doseRange: { min: 0, max: 400, step: 5, typicalStart: 30 },
    concentrations: [
      { perMl: 100, label: '100 mcg/mL (10 mg in 100 mL)' },
      { perMl: 200, label: '200 mcg/mL (20 mg in 100 mL)' },
      { perMl: 40, label: '40 mcg/mL (10 mg in 250 mL)' },
    ],
    concentrationUnit: 'mcg/mL',
    receptors: {
      a1: { emax: 1.0, ec50: 120, hill: 1.3 },
      // α₂ activity is weak and is not what the drug is used for; β activity is not meaningful.
      a2: { emax: 0.15, ec50: 350, hill: 1.3 },
    },
    pk: {
      plasmaTau: 4,
      ke0: 1.4,
      renalFraction: 0.2,
      note: 'Not a catecholamine: it is not a substrate for COMT, so it lasts somewhat longer than norepinephrine, but an infusion still reaches a steady state within about ten minutes.',
    },
  },
};

/** Receptor activation from an effect-site level, 0–1. */
export function receptorEffect(dr: DoseResponse | undefined, level: number): number {
  if (!dr || level <= 0) return 0;
  const c = Math.pow(level, dr.hill);
  const e = Math.pow(dr.ec50, dr.hill);
  return (dr.emax * c) / (c + e);
}

/**
 * Infusion-pump arithmetic. Deliberately separate from the physiology: the engine is driven by the
 * delivered dose only, so two syringes of different concentration running at rates that deliver the
 * same dose produce exactly the same simulated patient.
 */
export function rateToDose(drug: Drug, mlPerHour: number, perMl: number, weightKg: number): number {
  const perMinute = (mlPerHour * perMl) / 60; // mcg/min or units/min
  if (drug.doseUnit === 'mcg/kg/min') return perMinute / weightKg;
  return perMinute;
}

export function doseToRate(drug: Drug, dose: number, perMl: number, weightKg: number): number {
  const perMinute = drug.doseUnit === 'mcg/kg/min' ? dose * weightKg : dose;
  return (perMinute * 60) / perMl;
}

/** Formats a dose with a sensible number of decimals for its unit. */
export function formatDose(drug: Drug, dose: number): string {
  if (drug.doseUnit === 'units/min') return dose.toFixed(3);
  if (drug.doseUnit === 'mcg/min') return dose.toFixed(0);
  return dose < 1 ? dose.toFixed(3) : dose.toFixed(2);
}

/**
 * Norepinephrine-equivalent dose, as used in the shock literature to express total vasopressor load.
 * The conversion factors differ between publications; these follow the commonly used set and are an
 * approximation, not a pharmacological equivalence.
 */
export function norepinephrineEquivalent(doses: Record<DrugId, number>, weightKg: number): number {
  const phenylPerKg = doses.phenylephrine / weightKg; // mcg/min → mcg/kg/min
  return (
    doses.norepinephrine +
    doses.epinephrine +
    phenylPerKg / 10 +
    (doses.vasopressin / 0.04) * 0.1
  );
}
