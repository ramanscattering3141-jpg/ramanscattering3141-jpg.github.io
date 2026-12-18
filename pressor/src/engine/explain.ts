// The explanation engine.
//
// Hard rule, and the reason this file imports the simulation rather than the other way round: every
// statement it makes about a direction of change is read off the numbers the model produced. It
// describes receptors and mechanisms from the pharmacology, but it never asserts that something
// rose or fell — it looks. If the model says stroke volume fell when the textbook says it should
// have risen, the explanation says it fell, and says why that happened in this patient.

import { DRUGS, formatDose } from './pharmacology';
import { COUPLING } from './effects';
import type { Frame } from './simulate';
import { RECEPTOR_LABEL, type DrugId, type Receptor } from './types';

export interface ExplanationSection {
  heading: string;
  body: string[];
}

export interface Explanation {
  /** One line summarising what was done and what happened. */
  headline: string;
  sections: ExplanationSection[];
  /** Warnings generated from the simulated state, not from the drug's reputation. */
  warnings: string[];
}

/** How much a variable has to move before the explanation calls it a change. */
const THRESHOLD = {
  map: 2,
  co: 0.15,
  sv: 3,
  hr: 3,
  svr: 60,
  pvr: 15,
  cvp: 0.7,
  wedge: 1,
  pmsf: 0.5,
  lactate: 0.3,
  svo2: 0.02,
};

function direction(delta: number, threshold: number): 'up' | 'down' | 'flat' {
  if (delta > threshold) return 'up';
  if (delta < -threshold) return 'down';
  return 'flat';
}

function word(d: 'up' | 'down' | 'flat', up = 'rose', down = 'fell', flat = 'barely changed'): string {
  return d === 'up' ? up : d === 'down' ? down : flat;
}

function n(x: number, dp = 0): string {
  return x.toFixed(dp);
}

function signed(x: number, dp = 0, unit = ''): string {
  const s = x >= 0 ? '+' : '−';
  return `${s}${Math.abs(x).toFixed(dp)}${unit}`;
}

/** The receptors a drug is meaningfully occupying right now, strongest first. */
export function activeReceptors(frame: Frame, id: DrugId, perDrug: Record<DrugId, Record<Receptor, number>>): Array<[Receptor, number]> {
  return (Object.entries(perDrug[id]) as Array<[Receptor, number]>)
    .filter(([, v]) => v > 0.02)
    .sort((a, b) => b[1] - a[1]);
}

/**
 * Explain a change in one infusion, by comparing the state before with the state after.
 * `perDrug` is receptorActivityByDrug(after.state).
 */
export function explainDoseChange(
  id: DrugId,
  oldDose: number,
  newDose: number,
  before: Frame,
  after: Frame,
  perDrug: Record<DrugId, Record<Receptor, number>>,
): Explanation {
  const drug = DRUGS[id];
  const b = before.haemo;
  const a = after.haemo;
  const d = {
    map: a.map - b.map,
    co: a.cardiacOutput - b.cardiacOutput,
    sv: a.strokeVolume - b.strokeVolume,
    hr: a.heartRate - b.heartRate,
    svr: a.svr - b.svr,
    pvr: a.pvr - b.pvr,
    cvp: a.cvp - b.cvp,
    wedge: a.wedge - b.wedge,
    pmsf: a.pmsf - b.pmsf,
    lactate: a.lactate - b.lactate,
    svo2: a.svo2 - b.svo2,
  };
  const dir = {
    map: direction(d.map, THRESHOLD.map),
    co: direction(d.co, THRESHOLD.co),
    sv: direction(d.sv, THRESHOLD.sv),
    hr: direction(d.hr, THRESHOLD.hr),
    svr: direction(d.svr, THRESHOLD.svr),
    pvr: direction(d.pvr, THRESHOLD.pvr),
    cvp: direction(d.cvp, THRESHOLD.cvp),
    wedge: direction(d.wedge, THRESHOLD.wedge),
    pmsf: direction(d.pmsf, THRESHOLD.pmsf),
    lactate: direction(d.lactate, THRESHOLD.lactate),
  };

  const verb = newDose > oldDose ? (oldDose === 0 ? 'started' : 'increased') : newDose === 0 ? 'stopped' : 'reduced';
  const doseText = newDose > 0 ? `${formatDose(drug, newDose)} ${drug.doseUnit}` : 'off';
  const headline =
    `${drug.name} ${verb}${newDose > 0 ? ` to ${doseText}` : ''}. ` +
    `MAP ${word(dir.map)} ${dir.map === 'flat' ? '' : `by ${n(Math.abs(d.map))} mmHg `}` +
    `to ${n(a.map)} mmHg; cardiac output ${word(dir.co)} to ${n(a.cardiacOutput, 1)} L/min.`;

  const active = activeReceptors(after, id, perDrug);
  const sections: ExplanationSection[] = [];

  // 1. Receptors
  const receptorLines: string[] = [];
  if (active.length === 0) {
    receptorLines.push(
      newDose === 0
        ? `The infusion is off and ${drug.name.toLowerCase()} is clearing from the effect site. Its receptor occupancy is falling towards zero.`
        : `At this dose receptor occupancy is still negligible. The dose–response curve has not begun to rise.`,
    );
  } else {
    for (const [r, v] of active) {
      receptorLines.push(
        `${RECEPTOR_LABEL[r]}: ${Math.round(v * 100)}% of the maximum effect this drug can produce at that receptor.`,
      );
    }
    if (active.length > 1) {
      receptorLines.push(
        `The balance between them is what makes this drug behave differently from the others, and it is a function of the dose: the receptors do not all switch on together.`,
      );
    }
  }
  sections.push({ heading: 'Which receptors are occupied', body: receptorLines });

  // 2. Cellular
  const cellular: string[] = [];
  for (const [r] of active) {
    cellular.push(cellularLine(r));
  }
  if (cellular.length === 0) cellular.push('No meaningful receptor occupancy, so no second-messenger change to describe.');
  sections.push({ heading: 'What happens inside the cell', body: dedupe(cellular) });

  // 3. Vascular smooth muscle
  const vascular: string[] = [];
  const toneMult = after.modifiers.arterialTone;
  vascular.push(
    `Arteriolar tone is being multiplied by ${toneMult.toFixed(2)} by the drugs on board ` +
      `(${describeGains('arterialTone', after)}). Systemic vascular resistance ${word(dir.svr)} ` +
      `${dir.svr === 'flat' ? '' : `by ${n(Math.abs(d.svr))} `}to ${n(a.svr)} dyn·s·cm⁻⁵.`,
  );
  if (dir.pvr !== 'flat') {
    vascular.push(
      `Pulmonary vascular resistance ${word(dir.pvr)} to ${n(a.pvr)} dyn·s·cm⁻⁵ — the pulmonary bed does not respond in the same proportion as the systemic bed, and for some of these drugs not even in the same direction.`,
    );
  }
  sections.push({ heading: 'Vascular smooth muscle', body: vascular });

  // 4. Venous return
  const venous: string[] = [];
  const cap = after.modifiers.venousCapacitance;
  if (cap < 0.98) {
    venous.push(
      `Venoconstriction: venous capacitance is being multiplied by ${cap.toFixed(2)}, which converts unstressed volume into stressed volume. Mean systemic filling pressure ${word(dir.pmsf)} to ${n(a.pmsf, 1)} mmHg.`,
    );
  } else if (cap > 1.02) {
    venous.push(
      `Venodilation: venous capacitance is being multiplied by ${cap.toFixed(2)}, so more of the blood volume is unstressed and generates no pressure. Mean systemic filling pressure ${word(dir.pmsf)} to ${n(a.pmsf, 1)} mmHg.`,
    );
  } else {
    venous.push(`No meaningful change in venous tone. Mean systemic filling pressure is ${n(a.pmsf, 1)} mmHg.`);
  }
  venous.push(
    `Venous return is (Pmsf − CVP) ÷ resistance to venous return = (${n(a.pmsf, 1)} − ${n(a.cvp, 1)}) ÷ ${n(1.4, 1)} = ${n((a.pmsf - a.cvp) / 1.4, 1)} L/min, and at a steady state that is the cardiac output. CVP ${word(dir.cvp)} to ${n(a.cvp, 1)} mmHg; the pulmonary artery occlusion pressure ${word(dir.wedge)} to ${n(a.wedge, 1)} mmHg.`,
  );
  sections.push({ heading: 'Venous return and preload', body: venous });

  // 5. Heart
  const cardiac: string[] = [];
  const inoMult = after.modifiers.contractility;
  const chronoMult = after.modifiers.chronotropy;
  if (inoMult > 1.02) {
    cardiac.push(
      `Contractility: end-systolic elastance is being multiplied by ${inoMult.toFixed(2)} (${describeGains('contractility', after)}), giving an effective LV Ees of ${n(after.effective.lvEes, 2)} mmHg/mL.`,
    );
  } else {
    cardiac.push(`No direct inotropic effect: LV end-systolic elastance is ${n(after.effective.lvEes, 2)} mmHg/mL, unchanged by the drug.`);
  }
  const reflexNote =
    after.state.reflex > 0.08
      ? 'the baroreflex is adding sympathetic drive because the pressure is below its set point'
      : after.state.reflex < -0.08
        ? 'the baroreflex is withdrawing sympathetic drive and adding vagal tone because the pressure is above its set point'
        : 'the baroreflex is close to neutral';
  cardiac.push(
    `Heart rate ${word(dir.hr)} ${dir.hr === 'flat' ? '' : `by ${n(Math.abs(d.hr))} `}to ${n(a.heartRate)} beats/min. ` +
      `This is the direct chronotropic effect (×${chronoMult.toFixed(2)}) and the reflex together: ${reflexNote}.`,
  );
  if (chronoMult <= 1.01 && dir.hr === 'down' && dir.map === 'up') {
    cardiac.push(
      `Because this drug has no β₁ activity, there is nothing opposing the reflex slowing. That is why the bradycardia is more pronounced than it would be with a drug that also stimulates β₁.`,
    );
  }
  sections.push({ heading: 'Contractility and heart rate', body: cardiac });

  // 6. Stroke volume and cardiac output
  const flow: string[] = [];
  flow.push(
    `Stroke volume ${word(dir.sv)} ${dir.sv === 'flat' ? '' : `by ${n(Math.abs(d.sv))} mL `}to ${n(a.strokeVolume)} mL. ` +
      `It is set by preload (LV end-diastolic volume ${n(a.lvEdv)} mL), contractility (Ees ${n(after.effective.lvEes, 2)}) and afterload (arterial elastance ${n(a.arterialElastance, 2)} mmHg/mL): SV = Ees × (EDV − V₀) ÷ (Ees + Ea).`,
  );
  flow.push(
    `Ventriculo-arterial coupling, Ea/Ees, is now ${a.coupling.toFixed(2)} (${couplingComment(a.coupling)}).`,
  );
  flow.push(
    `Cardiac output = heart rate × stroke volume = ${n(a.heartRate)} × ${n(a.strokeVolume)} ÷ 1000 = ${n(a.cardiacOutput, 2)} L/min (${signed(d.co, 2, ' L/min')}).`,
  );
  if (dir.sv === 'down' && dir.svr === 'up') {
    flow.push(
      `Stroke volume fell as resistance rose. The extra afterload cost this ventricle more than the extra preload gained it — which is what happens when Ees is low, because the fraction Ees/(Ees + Ea) falls fastest in a weak ventricle.`,
    );
  }
  if (dir.sv === 'up' && dir.svr === 'up') {
    flow.push(
      `Stroke volume rose despite the rise in resistance, because the recruited venous volume raised end-diastolic volume by more than the added afterload took away. This patient was on the steep part of the Frank–Starling relationship.`,
    );
  }
  sections.push({ heading: 'Stroke volume and cardiac output', body: flow });

  // 7. Why MAP changed
  const pressure: string[] = [];
  const mapPredicted = (a.cardiacOutput * a.svr) / 80 + a.cvp;
  pressure.push(
    `MAP = (CO × SVR ÷ 80) + CVP = (${n(a.cardiacOutput, 2)} × ${n(a.svr)} ÷ 80) + ${n(a.cvp, 1)} = ${n(mapPredicted)} mmHg.`,
  );
  if (dir.map !== 'flat') {
    const coShare = (d.co / Math.max(0.01, b.cardiacOutput)) * 100;
    const svrShare = (d.svr / Math.max(1, b.svr)) * 100;
    pressure.push(
      `Of the two terms, cardiac output changed by ${signed(coShare, 0, '%')} and systemic vascular resistance by ${signed(svrShare, 0, '%')}. ` +
        (Math.abs(svrShare) > Math.abs(coShare) * 1.5
          ? 'The pressure change is mostly a resistance change.'
          : Math.abs(coShare) > Math.abs(svrShare) * 1.5
            ? 'The pressure change is mostly a flow change.'
            : 'Both contributed.'),
    );
  } else {
    pressure.push('The mean arterial pressure has not moved meaningfully, whatever else has.');
  }
  sections.push({ heading: 'Why the blood pressure changed', body: pressure });

  // 8. Consequences
  const consequences: string[] = [];
  consequences.push(
    `Oxygen delivery is ${n(a.do2)} mL/min and mixed venous saturation ${n(a.svo2 * 100)}% (${signed(d.svo2 * 100, 0, ' points')}). Lactate ${word(dir.lactate, 'is rising', 'is falling', 'is steady')} at ${n(a.lactate, 1)} mmol/L.`,
  );
  if (dir.map === 'up' && (dir.co === 'down' || d.svo2 < -0.02)) {
    consequences.push(
      `The blood pressure improved while the perfusion did not. This is the central trap of vasopressor titration: the monitor shows the pressure, and the pressure is a means, not the end.`,
    );
  }
  if (dir.co === 'up' && dir.map === 'down') {
    consequences.push(
      `Flow improved while the pressure fell. Whether that is a good trade depends on the organ: the kidney and the brain have perfusion-pressure thresholds that flow alone does not satisfy.`,
    );
  }
  consequences.push(`Rate–pressure product ${n(a.ratePressureProduct)}, a surrogate for myocardial oxygen demand.`);
  sections.push({ heading: 'Consequences, wanted and unwanted', body: consequences });

  return { headline, sections, warnings: warningsFor(after) };
}

/** Warnings read off the simulated state. */
export function warningsFor(frame: Frame): string[] {
  const h = frame.haemo;
  const out: string[] = [];
  if (h.map < 60) out.push(`Mean arterial pressure ${n(h.map)} mmHg: below the 65 mmHg the guidelines take as the initial target.`);
  if (h.wedge > 22)
    out.push(
      `Pulmonary artery occlusion pressure ${n(h.wedge, 1)} mmHg: high enough for pulmonary oedema. The filling pressure buying this preload has a cost.`,
    );
  if (h.cvp > 14) out.push(`CVP ${n(h.cvp, 1)} mmHg: venous congestion at this level impairs renal and hepatic perfusion.`);
  if (frame.oxygenDebt)
    out.push(
      `Oxygen delivery has fallen below what consumption requires (${n(h.oxygenDebt)} mL/min of unmet demand). Lactate will rise until flow or oxygen content improves.`,
    );
  if (h.svo2 < 0.55) out.push(`Mixed venous saturation ${n(h.svo2 * 100)}%: tissue extraction is high, so delivery is marginal for the demand.`);
  if (frame.arrhythmiaRisk > 1.2)
    out.push(`Substantial β₁ stimulation at a rate of ${n(h.heartRate)} beats/min: arrhythmia risk and myocardial oxygen demand are both raised.`);
  if (frame.ischaemiaRisk > 1.5)
    out.push(`Sustained, intense vasoconstriction: digital, mesenteric and myocardial ischaemia become a real concern at this exposure.`);
  if (h.heartRate > 140) out.push(`Heart rate ${n(h.heartRate)} beats/min: diastole is short enough that filling is being limited by rate itself.`);
  if (h.coupling > 2) out.push(`Ea/Ees ${h.coupling.toFixed(2)}: the ventricle is badly matched to its load and is working inefficiently.`);
  return out;
}

/** A plain reading of the current state, with no change to compare against. */
export function describeState(frame: Frame): string[] {
  const h = frame.haemo;
  const out: string[] = [];
  const ci = h.cardiacOutput / 1.9;
  out.push(
    `MAP ${n(h.map)} mmHg, cardiac index about ${ci.toFixed(1)} L/min/m², SVR ${n(h.svr)} dyn·s·cm⁻⁵, CVP ${n(h.cvp, 1)} mmHg, wedge ${n(h.wedge, 1)} mmHg.`,
  );
  const lowFlow = ci < 2.2;
  const lowResistance = h.svr < 800;
  const highFilling = h.wedge > 18;
  const highCvp = h.cvp > 12;
  if (lowResistance && !lowFlow) out.push('A low resistance with an adequate or high flow: this is a vasodilatory pattern.');
  if (lowFlow && !lowResistance && highFilling) out.push('A low flow with high filling pressures: this is a left ventricular pump problem.');
  if (lowFlow && highCvp && h.wedge < 8)
    out.push('A high central venous pressure with a low wedge pressure and a low output: the right ventricle is the limiting step.');
  if (lowFlow && h.cvp < 4 && h.wedge < 8 && h.pmsf < 9)
    out.push('Low filling pressures on both sides with a low mean systemic filling pressure: the stressed volume is too small.');
  if (lowFlow && lowResistance) out.push('Both a low resistance and a low flow: there are two problems here, not one.');
  return out;
}

function couplingComment(c: number): string {
  if (c < 0.7) return 'well matched, with plenty of contractile reserve';
  if (c < 1.3) return 'normal';
  if (c < 2) return 'poorly matched: the ventricle is losing stroke volume to its load';
  return 'badly uncoupled: most of the contractile effort is going into pressure rather than flow';
}

function describeGains(term: keyof typeof COUPLING, frame: Frame): string {
  const gains = COUPLING[term].gains;
  const parts: string[] = [];
  for (const [r, g] of Object.entries(gains)) {
    const act = frame.receptors[r as Receptor];
    if (act > 0.02) {
      parts.push(`${RECEPTOR_LABEL[r as Receptor]} ${(g as number) > 0 ? 'raising' : 'lowering'} it`);
    }
  }
  return parts.length ? parts.join(', ') : 'nothing currently acting on it';
}

function cellularLine(r: Receptor): string {
  switch (r) {
    case 'a1':
      return 'α₁ is Gq-coupled: phospholipase C → IP₃ → calcium release from the sarcoplasmic reticulum → calmodulin → myosin light-chain kinase → smooth-muscle contraction.';
    case 'a2':
      return 'Postsynaptic vascular α₂ receptors add to the same contraction; presynaptic α₂ receptors inhibit further noradrenaline release, which this model does not represent.';
    case 'b1':
      return 'β₁ is Gs-coupled: adenylyl cyclase → cAMP → protein kinase A phosphorylates L-type calcium channels, phospholamban and troponin I. More calcium enters and is taken back up faster, so the ventricle contracts harder and relaxes sooner.';
    case 'b2':
      return 'β₂ is Gs-coupled too, but in vascular smooth muscle cAMP causes relaxation. In skeletal muscle β₂ stimulation also drives the Na⁺/K⁺-ATPase and aerobic glycolysis, which raises lactate and lowers potassium without any hypoxia.';
    case 'v1':
      return 'V₁ₐ is Gq-coupled, like α₁, and reaches contraction by the same intracellular route — but through a receptor that is not adrenergic, so it is unaffected by adrenergic receptor downregulation.';
    case 'pde3':
      return 'Phosphodiesterase-3 inhibition raises cAMP by preventing its breakdown rather than by stimulating its production. In the myocyte that means more contractility and faster relaxation; in vascular smooth muscle the same cAMP causes relaxation.';
  }
}

function dedupe(xs: string[]): string[] {
  return [...new Set(xs)];
}
