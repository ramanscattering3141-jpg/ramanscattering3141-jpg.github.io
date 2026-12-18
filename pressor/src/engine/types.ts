// Types shared by the circulation model, the drug model and the simulation loop.
// The engine knows nothing about the interface: it takes a patient, a set of infusions expressed as
// delivered doses, and returns haemodynamics.

/** The six receptor-level actions the drug model works through. */
export type Receptor = 'a1' | 'a2' | 'b1' | 'b2' | 'v1' | 'pde3';

export const RECEPTORS: Receptor[] = ['a1', 'a2', 'b1', 'b2', 'v1', 'pde3'];

export const RECEPTOR_LABEL: Record<Receptor, string> = {
  a1: 'α₁',
  a2: 'α₂',
  b1: 'β₁',
  b2: 'β₂',
  v1: 'V₁ₐ',
  pde3: 'PDE-3',
};

export type DrugId = 'norepinephrine' | 'epinephrine' | 'dobutamine' | 'milrinone' | 'vasopressin' | 'phenylephrine';

export const DRUG_IDS: DrugId[] = [
  'norepinephrine',
  'epinephrine',
  'dobutamine',
  'milrinone',
  'vasopressin',
  'phenylephrine',
];

/** Dose units. The engine always works in the drug's own `doseUnit`. */
export type DoseUnit = 'mcg/kg/min' | 'mcg/min' | 'units/min';

/**
 * The patient's own cardiovascular properties, before any drug.
 * These are the sliders of the physiology laboratory; a scenario is a set of values for them.
 */
export interface PatientParams {
  weightKg: number;
  /** Total circulating blood volume, litres. ~70 mL/kg in a healthy adult. */
  bloodVolumeL: number;
  /**
   * Unstressed-volume multiplier: the fraction of blood volume that fills the vessels without
   * generating pressure. Higher venous capacitance (venodilation) means more unstressed volume and
   * therefore a lower mean systemic filling pressure at the same blood volume.
   * 1.0 = reference; > 1 = venodilated (sepsis, anaesthesia); < 1 = venoconstricted.
   */
  venousCapacitance: number;
  /** End-systolic elastance of the left ventricle, mmHg/mL. Contractility. */
  lvContractility: number;
  /** End-systolic elastance of the right ventricle, mmHg/mL. */
  rvContractility: number;
  /** Passive LV stiffness multiplier (diastolic function). 1 = normal, > 1 = stiff. */
  lvStiffness: number;
  /** Systemic arteriolar tone multiplier. 1 = reference SVR; < 1 = vasoplegia. */
  arterialTone: number;
  /** Pulmonary arteriolar tone multiplier. 1 = reference PVR. */
  pulmonaryTone: number;
  /** Intrinsic sinus rate, beats/min, before reflexes and drugs. */
  intrinsicHeartRate: number;
  /** Strength of the arterial baroreflex. 0 = abolished (e.g. deep sedation, autonomic failure). */
  baroreflexGain: number;
  /** Whole-body oxygen consumption, mL/min. Raised in sepsis, agitation, fever. */
  vo2: number;
  /** Haemoglobin, g/L. Determines arterial oxygen content with SaO₂. */
  haemoglobin: number;
  /** Arterial oxygen saturation, fraction (0–1). */
  sao2: number;
  /** Non-hypoxic lactate production (e.g. sepsis), mmol/min. */
  lactateProduction: number;
  /** Lactate clearance multiplier: 1 = normal liver/kidney clearance. */
  lactateClearance: number;
  /** Creatinine clearance, mL/min: scales renal elimination of milrinone. */
  creatinineClearance: number;
}

/** What one infusion is doing, in the drug's own dose unit. */
export interface Infusion {
  on: boolean;
  /** Delivered dose in the drug's `doseUnit`. */
  dose: number;
}

/** The slowly-changing state the simulation integrates. */
export interface SimState {
  /** Seconds of simulated time since reset. */
  t: number;
  /** Effect-site "concentration" per drug, in the drug's own dose units (see pharmacology.ts). */
  effect: Record<DrugId, number>;
  /** Plasma compartment, same units; drives the effect site. */
  plasma: Record<DrugId, number>;
  /** Stressed volume held in the systemic compartment, mL. */
  systemicVolume: number;
  /** Stressed volume held in the pulmonary compartment, mL. */
  pulmonaryVolume: number;
  /** Baroreflex output, −1 … +1. Positive = sympathetic outflow above baseline. */
  reflex: number;
  /** Arterial lactate, mmol/L. */
  lactate: number;
  /** Phase of the cardiac cycle, 0–1, used only to draw the arterial waveform. */
  cyclePhase: number;
  /** Cumulative drug exposure, dose·minutes, for the ischaemia warnings. */
  exposure: Record<DrugId, number>;
}

/** Everything the monitor and the explanation panel read. */
export interface Haemodynamics {
  heartRate: number;
  strokeVolume: number;
  cardiacOutput: number;
  map: number;
  systolic: number;
  diastolic: number;
  /** Systemic vascular resistance, dyn·s·cm⁻⁵. */
  svr: number;
  /** Pulmonary vascular resistance, dyn·s·cm⁻⁵. */
  pvr: number;
  /** Central venous pressure = right atrial pressure, mmHg. */
  cvp: number;
  /** Mean systemic filling pressure, mmHg. */
  pmsf: number;
  /** Pulmonary artery occlusion ("wedge") pressure ≈ left atrial pressure, mmHg. */
  wedge: number;
  /** Mean pulmonary artery pressure, mmHg. */
  mpap: number;
  /** LV end-diastolic volume, mL. */
  lvEdv: number;
  /** RV end-diastolic volume, mL. */
  rvEdv: number;
  /** RV stroke volume, mL (differs from LV transiently). */
  rvStrokeVolume: number;
  /** Arterial elastance seen by the LV, mmHg/mL. */
  arterialElastance: number;
  /** Ventriculo-arterial coupling ratio Ea/Ees. */
  coupling: number;
  /** Oxygen delivery, mL/min. */
  do2: number;
  /** Mixed venous saturation, fraction. */
  svo2: number;
  /** Oxygen consumption that delivery could not meet, mL/min. Zero unless perfusion is critical. */
  oxygenDebt: number;
  lactate: number;
  /** Rate–pressure product, a surrogate for myocardial oxygen demand. */
  ratePressureProduct: number;
  /** LV stroke work, mL·mmHg. */
  strokeWork: number;
}

/** Aggregate receptor activation, 0–1 per receptor, summed over the drugs on board. */
export type ReceptorActivity = Record<Receptor, number>;
