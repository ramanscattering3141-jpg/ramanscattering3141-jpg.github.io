// The cardiovascular model.
//
// Two compartments (systemic and pulmonary) and two ventricles, each a time-varying elastance pump.
// Nothing in here knows about drugs: it takes a set of effective properties and returns a circulation.
//
// The three ideas the whole model rests on:
//
//  1. VENOUS RETURN. Blood volume above the unstressed volume generates the mean systemic filling
//     pressure, Pmsf = (V − V₀)/C. Flow back to the heart is (Pmsf − Pra)/Rvr (Guyton 1955). Venous
//     tone changes V₀, so venoconstriction raises preload without any change in blood volume.
//  2. THE CARDIAC FUNCTION CURVE. Each ventricle's stroke volume follows from its end-diastolic
//     volume, its end-systolic elastance and the arterial elastance it ejects into:
//     SV = Ees·(EDV − V₀)/(Ees + Ea) (Suga & Sagawa 1974; Sunagawa 1983). The weaker the ventricle,
//     the more of its stroke volume a rise in afterload costs.
//  3. THE INTERSECTION. Right atrial pressure settles where venous return equals right ventricular
//     output. The model solves for that point every step rather than assuming it.
//
// The two compartments hold different volumes, and the difference between right and left output
// moves blood between them. That is what makes right ventricular failure reduce left ventricular
// preload, instead of having to be written in by hand.

import { CIRC, RESISTANCE, WOOD_TO_DYN, METAB } from './config';
import type { Haemodynamics } from './types';

/** The patient's properties after the drugs and reflexes have acted on them. */
export interface EffectiveParams {
  weightKg: number;
  bloodVolumeMl: number;
  /** Multiplies the unstressed systemic volume. Above 1 = venodilated. */
  venousCapacitance: number;
  lvEes: number;
  rvEes: number;
  lvStiffness: number;
  rvStiffness: number;
  /** Multiplies the reference systemic resistance. */
  arterialTone: number;
  /** Multiplies the reference pulmonary resistance. */
  pulmonaryTone: number;
  heartRate: number;
  vo2: number;
  haemoglobin: number;
  sao2: number;
}

/** Volumes carried between steps. */
export interface CompartmentVolumes {
  systemic: number;
  pulmonary: number;
}

const PULMONARY_UNSTRESSED = 150; // mL, a fixed unstressed pulmonary blood volume
const SYSTEMIC_UNSTRESSED_FRACTION = 0.72;

/** Systolic duration, seconds. Systole shortens with rate, but much less than diastole does. */
export function systolicTime(heartRate: number): number {
  const cycle = 60 / heartRate;
  return Math.min(0.5 * cycle, 0.16 + 0.2 * cycle);
}

/**
 * End-diastolic volume a ventricle would reach, given unlimited filling time.
 *
 * The end-diastolic pressure–volume relation is exponential: P = s·P₀·(e^{k(V − V₀)} − 1), inverted
 * here to give volume from pressure. Diastolic stiffness s scales the pressure a given volume
 * generates, which shifts the curve up and to the left: a stiff ventricle needs a higher filling
 * pressure for the same end-diastolic volume, and gains less volume for each further mmHg.
 */
function edvFromPressure(pressure: number, p0: number, k: number, v0: number, stiffness: number): number {
  const p = Math.max(0, pressure);
  const scale = p0 * Math.max(0.3, stiffness);
  return v0 + Math.log(1 + p / scale) / k;
}

/** The fraction of possible filling that a given diastole achieves. */
export function fillingFraction(heartRate: number): number {
  const diastole = Math.max(0.04, 60 / heartRate - systolicTime(heartRate));
  return 1 - Math.exp(-diastole / CIRC.fillingTimeConstant.value);
}

/**
 * Effective arterial elastance: the load the ventricle sees, from the downstream resistance and the
 * length of the cycle (Sunagawa 1983). R is in mmHg·s/mL, so Ea comes out in mmHg/mL.
 */
export function arterialElastance(resistanceWood: number, heartRate: number): number {
  const rSeconds = resistanceWood * 0.06; // mmHg/(L/min) → mmHg·s/mL
  const cycle = 60 / heartRate;
  return rSeconds / Math.max(0.2, cycle - systolicTime(heartRate) * 0.5);
}

/**
 * Stroke volume from preload, contractility, afterload and the pressure the ventricle ejects
 * against.
 *
 * Ees·(EDV − V₀) is the pressure the ventricle could generate if it did not eject at all. The
 * ventricle ejects until its own falling pressure meets the pressure in the vessel ahead of it,
 * which is the downstream pressure plus Ea·SV. Hence
 *
 *   SV = (Ees·(EDV − V₀) − P_downstream) / (Ees + Ea)
 *
 * For the left ventricle the downstream pressure is the central venous pressure and barely matters.
 * For the right ventricle it is the left atrial pressure, and it matters a great deal: a left
 * ventricle that cannot clear its atrium raises right ventricular afterload and limits right
 * ventricular output. That is the feedback that keeps a failing left heart from flooding the lungs
 * without limit.
 */
export function strokeVolume(edv: number, ees: number, ea: number, v0: number, downstream = 0): number {
  return Math.max(0, (ees * (edv - v0) - downstream) / (ees + ea));
}

export interface Solution extends Haemodynamics {
  /** Flow out of the right ventricle, L/min (differs from the left during a transient). */
  rvOutput: number;
  /** Multiplier the shared septum is adding to left ventricular stiffness. 1 = none. */
  septalLoad: number;
  /** The venous-return and cardiac-function curves, for the Guyton plot. */
  curves: { pra: number; venousReturn: number; cardiacOutput: number }[];
}

/**
 * Solve the circulation for one instant, given the compartment volumes.
 * Right atrial pressure is found by bisection on the intersection of venous return and right
 * ventricular output, which is deterministic and converges in about twenty halvings.
 */
export function solve(p: EffectiveParams, vol: CompartmentVolumes): Solution {
  const hr = Math.max(25, Math.min(220, p.heartRate));
  const svrWood = RESISTANCE.systemic.value * Math.max(0.1, p.arterialTone);
  const pvrWood = RESISTANCE.pulmonary.value * Math.max(0.1, p.pulmonaryTone);
  const fill = fillingFraction(hr);

  // Systemic venous compartment.
  const unstressedSys = SYSTEMIC_UNSTRESSED_FRACTION * p.bloodVolumeMl * Math.max(0.3, p.venousCapacitance);
  const pmsf = Math.max(0, (vol.systemic - unstressedSys) / CIRC.systemicCompliance.value);

  // Left atrial (≈ wedge) pressure from the pulmonary compartment.
  const wedge = Math.max(0, (vol.pulmonary - PULMONARY_UNSTRESSED) / CIRC.pulmonaryCompliance.value);

  // Right ventricle first: output rises with Pra, venous return falls with it. Find where they
  // cross. The left ventricle is solved afterwards, because how distended the right ventricle is
  // changes how stiff the left ventricle is through the shared septum.
  const eaRv = arterialElastance(pvrWood, hr);
  const rvOutputAt = (pra: number) => {
    const edvFull = edvFromPressure(pra, CIRC.rvEdpvrP0.value, CIRC.rvEdpvrK.value, CIRC.rvV0Diastolic.value, p.rvStiffness);
    const edv = CIRC.rvV0Diastolic.value + (edvFull - CIRC.rvV0Diastolic.value) * fill;
    // The right ventricle must lift blood past the left atrium: the wedge pressure is its
    // downstream pressure, so a congested left heart limits right ventricular output.
    const sv = strokeVolume(edv, p.rvEes, eaRv, CIRC.rvV0.value, wedge);
    return { edv, sv, flow: (sv * hr) / 1000 };
  };
  const venousReturnAt = (pra: number) => Math.max(0, (pmsf - pra) / CIRC.resistanceToVenousReturn.value);

  let lo = 0;
  let hi = Math.max(1, pmsf);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    // Above the crossing point the heart ejects more than the veins return.
    if (rvOutputAt(mid).flow > venousReturnAt(mid)) hi = mid;
    else lo = mid;
  }
  const pra = (lo + hi) / 2;
  const rv = rvOutputAt(pra);
  const rvOutput = Math.min(rv.flow, venousReturnAt(pra));

  // Ventricular interdependence: a distended right ventricle pushes the septum into the left
  // ventricle, which raises left ventricular diastolic stiffness. This is why filling a failing
  // right ventricle can reduce left ventricular filling rather than improve it.
  const septalLoad =
    1 +
    CIRC.ventricularInterdependence.value *
      Math.max(0, (rv.edv - CIRC.rvDilationThreshold.value) / 100);

  // Left ventricle. Its load does not depend on Pra, so once the septal effect is known it can be
  // solved directly.
  const eaLv = arterialElastance(svrWood, hr);
  const lvEdvFull = edvFromPressure(
    wedge,
    CIRC.lvEdpvrP0.value,
    CIRC.lvEdpvrK.value,
    CIRC.lvV0Diastolic.value,
    p.lvStiffness * septalLoad,
  );
  const lvEdv = CIRC.lvV0Diastolic.value + (lvEdvFull - CIRC.lvV0Diastolic.value) * fill;
  const svLv = strokeVolume(lvEdv, p.lvEes, eaLv, CIRC.lvV0.value, 0);
  const coLv = (svLv * hr) / 1000;

  // Pressures.
  const map = coLv * svrWood + pra;
  const mpap = rvOutput * pvrWood + wedge;

  // Pulse pressure from stroke volume and arterial compliance. Vasoconstriction stiffens the
  // arterial tree, so the same stroke volume gives a wider pulse pressure at a high resistance.
  const cArt = CIRC.arterialComplianceRef.value / (0.55 + 0.45 * Math.max(0.3, p.arterialTone));
  const tau = svrWood * 0.06 * cArt; // seconds
  const cycle = 60 / hr;
  const decay = Math.exp(-cycle / Math.max(0.05, tau));
  const pulse = (svLv / cArt) * (1 - decay) / (1 - decay * 0.55);
  const systolic = map + pulse * 0.62;
  const diastolic = Math.max(5, map - pulse * 0.38);

  // Oxygen transport.
  // Oxygen transport. Consumption is met until extraction reaches its ceiling; beyond that the
  // body takes what it can and runs an oxygen debt, which is where lactate comes from.
  const cao2 = METAB.hbO2Capacity.value * (p.haemoglobin / 10) * p.sao2 * 10; // mL O₂ per litre
  const do2 = coLv * cao2;
  const achievedVo2 = Math.min(p.vo2, do2 * METAB.maxExtraction.value);
  const oxygenDebt = p.vo2 - achievedVo2;
  const extraction = do2 > 0 ? achievedVo2 / do2 : METAB.maxExtraction.value;
  const svo2 = Math.max(0.03, p.sao2 * (1 - extraction));

  const curves: Solution['curves'] = [];
  const top = Math.max(2, pmsf) * 1.05;
  for (let i = 0; i <= 24; i++) {
    const x = (top * i) / 24;
    curves.push({ pra: x, venousReturn: venousReturnAt(x), cardiacOutput: rvOutputAt(x).flow });
  }

  return {
    heartRate: hr,
    strokeVolume: svLv,
    cardiacOutput: coLv,
    map,
    systolic,
    diastolic,
    svr: ((map - pra) / Math.max(0.1, coLv)) * WOOD_TO_DYN,
    pvr: ((mpap - wedge) / Math.max(0.1, rvOutput)) * WOOD_TO_DYN,
    cvp: pra,
    pmsf,
    wedge,
    mpap,
    lvEdv,
    rvEdv: rv.edv,
    rvStrokeVolume: rv.sv,
    arterialElastance: eaLv,
    coupling: eaLv / Math.max(0.1, p.lvEes),
    do2,
    svo2,
    oxygenDebt,
    lactate: 0, // filled in by the simulation, which carries lactate between steps
    ratePressureProduct: hr * systolic,
    strokeWork: svLv * (map - wedge),
    rvOutput,
    septalLoad,
    curves,
  };
}

/**
 * One arterial pressure waveform cycle, as a two-element Windkessel: the ventricle ejects into a
 * compliance that drains through the systemic resistance. The shape follows from the simulated
 * stroke volume, resistance, compliance and rate — it is not an animation.
 */
export function waveform(h: Haemodynamics, arterialTone: number, samples = 160): number[] {
  const cycle = 60 / h.heartRate;
  const ts = systolicTime(h.heartRate);
  const cArt = CIRC.arterialComplianceRef.value / (0.55 + 0.45 * Math.max(0.3, arterialTone));
  const rSeconds = (h.svr / WOOD_TO_DYN) * 0.06;
  const dt = cycle / samples;
  // Ejection follows a half-sine over systole, so the integral is the stroke volume.
  const peakFlow = (Math.PI * h.strokeVolume) / (2 * ts);
  let p = h.diastolic;
  const out: number[] = [];
  // Two passes: the first settles the starting pressure, the second is the waveform shown.
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1) out.length = 0;
    for (let i = 0; i < samples; i++) {
      const t = i * dt;
      const inflow = t < ts ? peakFlow * Math.sin((Math.PI * t) / ts) : 0;
      const outflow = (p - h.cvp) / rSeconds;
      p += ((inflow - outflow) / cArt) * dt;
      if (pass === 1) out.push(p);
    }
  }
  // A dicrotic notch at valve closure: the small backflow as the aortic valve shuts.
  const notch = Math.round((ts / cycle) * samples);
  for (let i = 0; i < 5 && notch + i < out.length; i++) {
    out[notch + i] -= (h.systolic - h.diastolic) * 0.06 * Math.sin((Math.PI * i) / 5);
  }
  return out;
}
