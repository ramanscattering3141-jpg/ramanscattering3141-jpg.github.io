// Every physiological constant the model uses, in one place, with where it comes from and how
// confident we are in it. The interface shows these labels, so a learner can see which numbers are
// textbook values and which are assumptions chosen to make the model behave sensibly.
//
// Certainty labels:
//   'measured'   — a value with a reasonably well-established range in human physiology.
//   'derived'    — fixed by requiring the model to reproduce a normal resting circulation.
//   'assumption' — chosen by us for model behaviour; the magnitude is not established.

import type { PatientParams } from './types';

export type Certainty = 'measured' | 'derived' | 'assumption';

export interface Documented {
  value: number;
  unit: string;
  certainty: Certainty;
  note: string;
}

const d = (value: number, unit: string, certainty: Certainty, note: string): Documented => ({
  value,
  unit,
  certainty,
  note,
});

/** Circulatory constants. */
export const CIRC = {
  systemicCompliance: d(
    110,
    'mL/mmHg',
    'measured',
    'Total systemic (mostly venous) compliance in an adult, of the order of 1.5–2 mL/mmHg per kg. Magder 2016.',
  ),
  pulmonaryCompliance: d(
    20,
    'mL/mmHg',
    'derived',
    'Compliance of the pulmonary vascular bed, set so that a wedge pressure of about 8 mmHg holds a normal pulmonary blood volume.',
  ),
  resistanceToVenousReturn: d(
    1.4,
    'mmHg/(L/min)',
    'measured',
    'Pmsf ≈ 10 mmHg and Pra ≈ 3 mmHg at a cardiac output of 5 L/min give (10 − 3)/5 ≈ 1.4. Guyton 1955; Magder 2016.',
  ),
  unstressedFraction: d(
    0.7,
    'fraction of blood volume',
    'measured',
    'About 70% of the blood volume is unstressed at rest, so only ~30% generates mean systemic filling pressure.',
  ),
  lvV0: d(10, 'mL', 'measured', 'LV volume-axis intercept of the end-systolic pressure–volume relation.'),
  rvV0: d(15, 'mL', 'assumption', 'RV volume-axis intercept; the RV pressure–volume relation is less well characterised than the LV.'),
  lvEdpvrP0: d(
    0.36,
    'mmHg',
    'derived',
    'Scale of the exponential end-diastolic pressure–volume relation. With the exponent below it puts the normal LV at about 125 mL at a filling pressure of 8 mmHg, 145 mL at 16 mmHg and 175 mL at 40 mmHg — that is, the curve flattens, so a rising filling pressure buys less and less extra volume.',
  ),
  lvEdpvrK: d(0.0315, 'per mL', 'derived', 'Exponent of the LV end-diastolic pressure–volume relation.'),
  lvV0Diastolic: d(25, 'mL', 'derived', 'Unstressed diastolic LV volume (the volume at zero transmural filling pressure).'),
  rvEdpvrP0: d(0.3, 'mmHg', 'assumption', 'As for the LV but a more compliant chamber.'),
  rvEdpvrK: d(0.025, 'per mL', 'assumption', 'As for the LV but a more compliant chamber.'),
  rvV0Diastolic: d(30, 'mL', 'assumption', 'Unstressed diastolic RV volume.'),
  pulmonaryVenousResistance: d(
    0.3,
    'mmHg/(L/min)',
    'derived',
    'Resistance between the pulmonary capillaries and the left atrium.',
  ),
  /**
   * Filling time matters: at fast rates diastole shortens, which limits end-diastolic volume. The
   * model uses a diastolic filling time constant; above about 140 beats/min filling falls away.
   */
  fillingTimeConstant: d(0.16, 's', 'derived', 'Time constant of ventricular filling; sets the heart rate above which short diastole limits end-diastolic volume.'),
  systolicFraction: d(
    0.35,
    'fraction of the cycle at 75 beats/min',
    'measured',
    'Systole occupies roughly a third of the cycle at rest and shortens less than diastole as rate rises.',
  ),
  ventricularInterdependence: d(
    0.55,
    'fractional rise in LV stiffness per 100 mL of RV dilation',
    'assumption',
    'The septum is shared. A distended right ventricle, within a pericardium that does not stretch acutely, shifts the septum leftwards and makes the left ventricle stiffer at any given volume. The magnitude here is an assumption; the direction is not.',
  ),
  rvDilationThreshold: d(150, 'mL', 'assumption', 'RV end-diastolic volume above which the model starts applying the septal effect.'),
  arterialComplianceRef: d(
    1.6,
    'mL/mmHg',
    'measured',
    'Total arterial compliance in a healthy adult; it sets pulse pressure for a given stroke volume. Falls with age and with vasoconstriction.',
  ),
} as const;

/** Reflex constants. */
export const REFLEX = {
  errorScale: d(30, 'mmHg', 'assumption', 'The deviation from the set point that saturates the reflex.'),
  setpointMap: d(85, 'mmHg', 'assumption', 'Operating point of the arterial baroreflex in this model.'),
  tau: d(12, 's', 'measured', 'Time constant of the heart-rate limb of the baroreflex: seconds, not minutes.'),
  hrGain: d(
    0.3,
    'fraction of intrinsic rate per unit reflex output',
    'assumption',
    'How much the heart rate moves for a full reflex excursion. Chosen so that a 20 mmHg fall in MAP raises the rate by roughly 15–25 beats/min at normal gain.',
  ),
  toneGain: d(
    0.35,
    'fraction of arterial tone per unit reflex output',
    'assumption',
    'Reflex change in arteriolar tone.',
  ),
  venousGain: d(
    0.2,
    'fraction of venous tone per unit reflex output',
    'assumption',
    'Reflex venoconstriction, which recruits unstressed volume.',
  ),
} as const;

/** Metabolic constants. */
export const METAB = {
  hbO2Capacity: d(1.34, 'mL O₂ per g Hb', 'measured', 'Oxygen carried by fully saturated haemoglobin.'),
  dissolvedO2: d(0.003, 'mL O₂ per dL per mmHg', 'measured', 'Dissolved oxygen; small, and ignored except at high PaO₂.'),
  maxExtraction: d(
    0.75,
    'fraction of delivered oxygen',
    'measured',
    'The highest oxygen extraction ratio the whole body can reach, used here to stop mixed venous saturation from falling below the roughly 20–25% seen in the worst low-output states. Lactate production is driven by the critical oxygen delivery index below, not by this ceiling.',
  ),
  lactatePerO2Debt: d(
    4,
    'mmol per 100 mL O₂ debt',
    'assumption',
    'Conversion from oxygen debt to lactate production, set so that the degrees of hypoperfusion the model produces give the lactate concentrations seen clinically. Anaerobic glycolysis yields about one lactate per ATP against roughly six ATP per oxygen aerobically, so the order of magnitude is right, but real lactate kinetics in shock are not this simple — clearance falls at the same time as production rises, and adrenergic drive raises lactate without any hypoxia at all.',
  ),
  lactateClearanceRate: d(
    0.06,
    'per min',
    'measured',
    'First-order clearance giving a half-life of the order of 10–20 minutes with normal liver and kidney function.',
  ),
  lactateBaseline: d(1.0, 'mmol/L', 'measured', 'Normal arterial lactate.'),
  criticalDo2Index: d(
    330,
    'mL/min/m²',
    'measured',
    'Oxygen delivery index below which consumption becomes supply-dependent, of the order of 300–350 mL/min/m² in critically ill adults. The threshold is not sharp: it differs between organs and between patients, and splanchnic beds become hypoperfused before the whole body does.',
  ),
  lactatePerDo2Deficit: d(
    0.04,
    'mmol/min per mL/min of deficit',
    'assumption',
    'Lactate produced per millilitre per minute of oxygen delivery below the critical threshold, set so that the degrees of hypoperfusion the model produces give the lactate concentrations seen clinically. The number is a calibration, not a measurement.',
  ),
  maxHeartRate: d(170, 'beats/min', 'assumption', 'Ceiling the model puts on sinus rate, to keep it inside the range the rest of the model was calibrated over.'),
} as const;

/** A healthy 80 kg adult: the reset state of the laboratory. */
export const NORMAL: PatientParams = {
  weightKg: 80,
  bloodVolumeL: 5.6,
  venousCapacitance: 1,
  lvContractility: 2.3,
  rvContractility: 0.65,
  lvStiffness: 1,
  arterialTone: 1,
  pulmonaryTone: 1,
  intrinsicHeartRate: 72,
  baroreflexGain: 1,
  vo2: 250,
  haemoglobin: 140,
  sao2: 0.97,
  lactateProduction: 0,
  lactateClearance: 1,
  creatinineClearance: 100,
};

/** Reference resistances at tone = 1, in mmHg/(L/min). Multiply by 80 for dyn·s·cm⁻⁵. */
export const RESISTANCE = {
  systemic: d(
    15.0,
    'mmHg/(L/min)',
    'derived',
    'A MAP of 85 mmHg, a CVP of 4 mmHg and a cardiac output of 5.4 L/min give (85 − 4)/5.4 ≈ 15, i.e. an SVR of about 1200 dyn·s·cm⁻⁵.',
  ),
  pulmonary: d(
    1.6,
    'mmHg/(L/min)',
    'measured',
    'A mean pulmonary artery pressure of 15 mmHg, a wedge of 8 mmHg and a cardiac output of 5.4 L/min give about 1.3–1.9, i.e. a PVR of 100–150 dyn·s·cm⁻⁵.',
  ),
} as const;

/** Convert mmHg/(L/min) (Wood units) to the dyn·s·cm⁻⁵ the monitor shows. */
export const WOOD_TO_DYN = 80;

/** Everything above, flattened, so the interface can list the model's assumptions. */
export function documentedConstants(): Array<{ group: string; key: string } & Documented> {
  const groups: Array<[string, Record<string, Documented>]> = [
    ['Circulation', CIRC as unknown as Record<string, Documented>],
    ['Reflexes', REFLEX as unknown as Record<string, Documented>],
    ['Metabolism', METAB as unknown as Record<string, Documented>],
    ['Resistances', RESISTANCE as unknown as Record<string, Documented>],
  ];
  const out: Array<{ group: string; key: string } & Documented> = [];
  for (const [group, obj] of groups) {
    for (const [key, v] of Object.entries(obj)) out.push({ group, key, ...v });
  }
  return out;
}
