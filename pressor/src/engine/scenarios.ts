// Clinical scenarios: a patient's physiology, the story that goes with it, and what the debrief
// should draw attention to. The haemodynamics are not written down anywhere — they come out of the
// model when it is run with these parameters, so the numbers on the monitor and the mechanism
// panel's explanation can never disagree with each other.

import { NORMAL } from './config';
import type { DrugId, PatientParams } from './types';

export interface ScenarioStage {
  /** Minutes into the scenario at which this change happens. */
  atMinute: number;
  label: string;
  /** What changes in the patient. */
  patch: Partial<PatientParams>;
  message: string;
}

export interface Scenario {
  id: string;
  title: string;
  oneLine: string;
  presentation: string[];
  /** Examination and context: what you would be told at the bedside. */
  bedside: string[];
  params: PatientParams;
  /** The haemodynamic problem, revealed in the debrief rather than up front. */
  problem: string;
  /** The drugs this scenario is built to make you think about. */
  explore: DrugId[];
  /** Things worth trying, phrased as experiments rather than answers. */
  experiments: string[];
  /** The physiological points the debrief should land. */
  debrief: string[];
  /** Optional later deterioration or improvement. */
  stages?: ScenarioStage[];
  /** Reference keys from content/refs.ts. */
  refs: string[];
}

const base = (over: Partial<PatientParams>): PatientParams => ({ ...NORMAL, ...over });

export const SCENARIOS: Scenario[] = [
  {
    id: 'septic',
    title: 'Septic shock',
    oneLine: 'A warm, vasodilated patient with a high cardiac output and a low blood pressure.',
    presentation: [
      'A 64-year-old man is admitted with three days of cough, fever and increasing confusion. A chest radiograph shows right lower lobe consolidation.',
      'He has had 30 mL/kg of balanced crystalloid. He remains hypotensive. Antibiotics are running.',
    ],
    bedside: [
      'Warm peripheries, capillary refill 2 s at the fingertip and 4 s at the knee',
      'Temperature 38.9 °C, respiratory rate 28, confused but rousable',
      'Urine output 15 mL/h over the last two hours',
      'Echocardiography: hyperdynamic left ventricle, no regional wall motion abnormality',
    ],
    params: base({
      arterialTone: 0.46,
      venousCapacitance: 1.2,
      bloodVolumeL: 5.1,
      intrinsicHeartRate: 90,
      vo2: 330,
      lactateProduction: 2.4,
      lactateClearance: 0.7,
      lvContractility: 2.1,
      haemoglobin: 105,
      sao2: 0.94,
    }),
    problem:
      'Vasoplegia with a preserved — in fact raised — cardiac output, together with the relative hypovolaemia that venodilation produces. The problem is resistance, not flow.',
    explore: ['norepinephrine', 'vasopressin', 'epinephrine', 'phenylephrine'],
    experiments: [
      'Start norepinephrine and watch SVR, then watch what happens to CVP and stroke volume. Why does preload rise when you have only given a vasoconstrictor?',
      'Add vasopressin at 0.03 units/min on top of norepinephrine. How much norepinephrine does it let you come down by?',
      'Swap to epinephrine alone at an equivalent pressor dose. Watch the heart rate and the lactate.',
      'Try phenylephrine instead. The pressure will come up — look at what the cardiac output does, and at the mixed venous saturation.',
    ],
    debrief: [
      'The cardiac output was never the problem. Treating this patient with an inotrope raises an already adequate flow and does nothing for the resistance that is causing the hypotension.',
      'Norepinephrine does two things here, not one. α₁ receptors on arterioles raise systemic vascular resistance, and α₁ receptors on venules and the splanchnic capacitance beds shift blood from the unstressed to the stressed compartment. Mean systemic filling pressure rises, venous return rises, and so stroke volume often rises as well (Persichini 2012; Monnet 2011; Hamzaoui 2010).',
      'Epinephrine raises lactate through β₂-mediated stimulation of the skeletal-muscle Na⁺/K⁺-ATPase and aerobic glycolysis, not necessarily through worsening perfusion (Levy 2005). A rising lactate on epinephrine is therefore harder to interpret than a rising lactate on norepinephrine.',
      'The 2026 Surviving Sepsis Campaign guidelines recommend norepinephrine first line (strong recommendation), suggest adding vasopressin as norepinephrine doses escalate, and suggest adding epinephrine if the pressure is still inadequate. They make no recommendation about phenylephrine at all.',
    ],
    stages: [
      {
        atMinute: 20,
        label: 'Septic cardiomyopathy declares itself',
        patch: { lvContractility: 1.1, lvStiffness: 1.2 },
        message:
          'A repeat echocardiogram now shows a globally hypokinetic, dilated left ventricle. The same vasopressor dose is producing a lower cardiac output than it was twenty minutes ago.',
      },
    ],
    refs: ['ssc2026', 'debacker2010', 'russell2008', 'gordon2016', 'levy2005', 'persichini2012', 'monnet2011'],
  },

  {
    id: 'cardiogenic',
    title: 'Cardiogenic shock',
    oneLine: 'A cold, congested patient in whom raising the blood pressure and raising the flow are different jobs.',
    presentation: [
      'A 71-year-old woman presents 14 hours after the onset of chest pain with an anterior ST-elevation myocardial infarction. The left anterior descending artery has been stented.',
      'She is cold, oliguric and breathless, with crackles to both mid-zones.',
    ],
    bedside: [
      'Cool, mottled knees; capillary refill 5 s',
      'Jugular venous pressure raised to the angle of the jaw',
      'Echocardiography: akinetic anterior wall and apex, visually severe left ventricular impairment, mitral regurgitation',
      'A pulmonary artery catheter is in place',
    ],
    params: base({
      lvContractility: 0.9,
      lvStiffness: 1.2,
      arterialTone: 1.05,
      bloodVolumeL: 6.1,
      intrinsicHeartRate: 92,
      rvContractility: 0.36,
      vo2: 250,
      lactateClearance: 0.75,
      haemoglobin: 120,
      sao2: 0.93,
    }),
    problem:
      'A low cardiac output with high filling pressures and compensatory vasoconstriction. Mean arterial pressure is being held up by a resistance the ventricle cannot afford.',
    explore: ['norepinephrine', 'dobutamine', 'milrinone', 'phenylephrine'],
    experiments: [
      'Look at the ventriculo-arterial coupling ratio before you do anything. Ea/Ees above about 1.5 means the ventricle is badly matched to its load.',
      'Give phenylephrine. The MAP rises. Watch the cardiac output, the wedge pressure and the mixed venous saturation at the same time.',
      'Give dobutamine instead and watch the wedge pressure fall as the ventricle empties better.',
      'Compare dobutamine with milrinone at matched increases in cardiac output. Which costs you more blood pressure, and which takes longer to arrive?',
      'Now combine norepinephrine with dobutamine. What does each one contribute?',
    ],
    debrief: [
      'Mean arterial pressure and cardiac output are not the same objective and can move in opposite directions. In a ventricle with a low end-systolic elastance, stroke volume is governed by Ees/(Ees + Ea): raising arterial elastance takes a larger fraction of stroke volume away from a weak ventricle than from a strong one.',
      'That is why pure α₁ stimulation is a poor choice here. Phenylephrine raises the pressure the monitor shows while reducing the flow that the pressure exists to generate.',
      'Dobutamine and milrinone both raise cardiac output and lower filling pressures, by different routes to the same cAMP. Milrinone bypasses the β receptor entirely, which matters in a chronically β-blocked or desensitised heart, but it is eliminated by the kidney, has a half-life of hours rather than minutes, and vasodilates more.',
      'DOREMI randomised 192 patients with cardiogenic shock to milrinone or dobutamine and found no difference in the primary composite outcome. The honest summary is that the choice between them is not settled by outcome data.',
      'The 2026 Surviving Sepsis Campaign guidelines say explicitly that the data were insufficient to recommend dobutamine over milrinone or the reverse — the same conclusion from a different panel.',
    ],
    refs: ['mathew2021', 'levy2018', 'leopold2018', 'ssc2026', 'sunagawa1983', 'suga1974'],
  },

  {
    id: 'rvfailure',
    title: 'Acute right ventricular failure',
    oneLine: 'A high central venous pressure, an empty left heart, and a ventricle that cannot be treated like the left one.',
    presentation: [
      'A 58-year-old man collapses on the ward four days after a hemiarthroplasty. CT pulmonary angiography shows bilateral central pulmonary emboli.',
      'He is hypotensive and tachycardic with clear lung fields and a raised jugular venous pressure.',
    ],
    bedside: [
      'Jugular venous pressure visible at the earlobe; cool peripheries',
      'Clear chest on auscultation, SpO₂ 90% on 60% oxygen',
      'Echocardiography: dilated, poorly contracting right ventricle, septal flattening, small and underfilled left ventricle, tricuspid regurgitation',
      'A fluid bolus was given before the scan and he got worse',
    ],
    params: base({
      rvContractility: 0.22,
      pulmonaryTone: 3.0,
      bloodVolumeL: 6.3,
      intrinsicHeartRate: 95,
      lvContractility: 2.1,
      vo2: 280,
      sao2: 0.9,
      lactateClearance: 0.8,
    }),
    problem:
      'Right ventricular output is the limiting step in the circuit. The left ventricle is not failing: it is empty, because nothing is being delivered to it.',
    explore: ['norepinephrine', 'vasopressin', 'dobutamine', 'milrinone'],
    experiments: [
      'Compare the central venous pressure with the wedge pressure. A high CVP and a low wedge is the signature of this problem and nothing else.',
      'Add volume in the physiology laboratory by raising blood volume. Does the cardiac output improve, or does the CVP simply rise?',
      'Start norepinephrine and watch both the systemic pressure and the pulmonary pressure. Coronary perfusion of the right ventricle depends on the systemic pressure it is being perfused at.',
      'Try milrinone and watch the pulmonary vascular resistance specifically, then watch what its systemic vasodilation does to the blood pressure.',
      'Try vasopressin and compare its effect on PVR with its effect on SVR.',
    ],
    debrief: [
      'Filling a failing right ventricle usually makes it worse. Further distension raises wall tension, worsens tricuspid regurgitation and, through the shared septum, impairs left ventricular filling.',
      'The right ventricle is a thin-walled chamber built for a low-resistance circuit. It tolerates a rise in afterload badly, so lowering pulmonary vascular resistance is a direct inotropic intervention for it.',
      'Milrinone lowers pulmonary vascular resistance proportionally more than systemic — PDE-3 inhibition is a relatively strong pulmonary vasodilator — but it lowers both, so the systemic hypotension that follows can undo the gain.',
      'Vasopressin raises systemic resistance with much less effect on the human pulmonary artery than on systemic arteries (Currigan 2014), which is the pharmacological argument for using it to support systemic pressure in right ventricular failure. The argument is mechanistic; there is no outcome trial behind it.',
      'Noradrenaline improved cardiac output in an experimental model of acute right ventricular afterload where volume loading did not (Ghignone 1984). Supporting the systemic pressure supports right ventricular coronary perfusion.',
    ],
    refs: ['currigan2014', 'ghignone1984', 'ssc2026'],
  },

  {
    id: 'haemorrhage',
    title: 'Haemorrhagic shock',
    oneLine: 'What a vasoconstrictor can and cannot do when the problem is that there is not enough blood.',
    presentation: [
      'A 24-year-old man is brought in after a motorcycle collision. He has a tender, distended abdomen and a pelvic binder in place.',
      'He has received two units of red cells and is being prepared for theatre.',
    ],
    bedside: [
      'Pale, clammy, agitated; capillary refill 4 s',
      'Heart rate 128, radial pulse thready, narrow pulse pressure',
      'Haemoglobin 68 g/L on the point-of-care gas; base excess −9',
      'FAST scan positive for free fluid',
    ],
    params: base({
      bloodVolumeL: 3.2,
      haemoglobin: 68,
      intrinsicHeartRate: 100,
      vo2: 300,
      lactateClearance: 0.65,
      venousCapacitance: 0.92,
      arterialTone: 1.1,
      lactateProduction: 1.2,
      sao2: 0.98,
    }),
    problem:
      'A low stressed volume. Mean systemic filling pressure, and therefore venous return, is the limiting step. No receptor can replace red cells.',
    explore: ['norepinephrine', 'phenylephrine'],
    experiments: [
      'Note how normal the blood pressure can look before the blood is replaced, and what the mixed venous saturation says about it.',
      'Give norepinephrine until the MAP is 70. Then look at the mixed venous saturation, the oxygen delivery and the lactate.',
      'Now raise the blood volume and haemoglobin in the physiology laboratory, as a transfusion would, and compare the two ways of reaching the same blood pressure.',
      'Push the vasoconstrictor further and watch oxygen delivery fall while the pressure keeps rising.',
    ],
    debrief: [
      'Blood pressure is a poor surrogate for perfusion. A young patient compensates by vasoconstricting and by raising the heart rate, so the pressure is the last thing to fall and the first thing a vasopressor can fake.',
      'A vasoconstrictor raises mean systemic filling pressure by recruiting unstressed volume, so it genuinely does raise venous return for a time. What it cannot do is add oxygen-carrying capacity, and the model shows it: oxygen delivery is the product of cardiac output and arterial oxygen content, and a vasoconstrictor improves neither in a patient who is this anaemic.',
      'Watch the mixed venous saturation and the lactate rather than the mean arterial pressure. They are what separates a pressure that has been restored from a circulation that has been restored.',
    ],
    refs: ['ssc2026', 'hollenberg2011'],
  },

  {
    id: 'mixed',
    title: 'Vasodilatory shock with myocardial dysfunction',
    oneLine: 'Low resistance and a weak ventricle at the same time: the case for using two drugs rather than more of one.',
    presentation: [
      'A 68-year-old woman with known ischaemic cardiomyopathy (ejection fraction 30%) is admitted with urosepsis.',
      'She has had 20 mL/kg of crystalloid, is on norepinephrine at 0.2 mcg/kg/min, and remains hypotensive with a lactate that is not falling.',
    ],
    bedside: [
      'Cool peripheries despite a vasodilated picture on examination earlier in the day',
      'Echocardiography: dilated left ventricle, ejection fraction 25%, no new regional abnormality',
      'Mixed venous saturation 48% on the pulmonary artery catheter',
      'She takes bisoprolol 5 mg daily at home and had her usual dose yesterday',
    ],
    params: base({
      arterialTone: 0.65,
      venousCapacitance: 1.12,
      lvContractility: 0.85,
      lvStiffness: 1.15,
      rvContractility: 0.45,
      bloodVolumeL: 5.3,
      intrinsicHeartRate: 84,
      vo2: 310,
      lactateProduction: 1.6,
      lactateClearance: 0.7,
      haemoglobin: 98,
      sao2: 0.93,
      baroreflexGain: 0.5,
    }),
    problem:
      'Two problems at once. The resistance is too low for the pressure and the ventricle is too weak for the flow, and a single drug cannot be titrated to both.',
    explore: ['norepinephrine', 'dobutamine', 'milrinone', 'epinephrine', 'vasopressin'],
    experiments: [
      'Push norepinephrine alone up towards 0.6 mcg/kg/min. Watch the MAP reach target and the mixed venous saturation stay low, or fall.',
      'Come back down and add dobutamine. Watch cardiac output and SvO₂ move while the MAP is held by the norepinephrine.',
      'Try epinephrine alone as a single agent doing both jobs, and judge the cost in heart rate, arrhythmia risk and lactate.',
      'Note that this patient is β-blocked. Compare what milrinone achieves with what dobutamine achieves.',
    ],
    debrief: [
      'The two abnormalities need different receptors. α₁ or V₁ₐ stimulation fixes the resistance; β₁ stimulation or PDE-3 inhibition fixes the flow. Escalating a pure vasoconstrictor raises the afterload the failing ventricle must eject against, so the pressure improves and the perfusion does not.',
      'Mixed venous saturation is the variable that separates the two problems. A low SvO₂ with an adequate MAP says the flow is inadequate, whatever the pressure is doing.',
      'This is the physiology behind the 2026 Surviving Sepsis Campaign suggestion that inotropes in septic shock with cardiac dysfunction be used in addition to, and not instead of, vasopressors.',
      'β-blockade shifts the argument towards milrinone, whose site of action is downstream of the β receptor. That is a mechanistic argument; the trials have not tested it.',
      'Epinephrine can do both jobs with one drug, which is why the guidelines allow it as a single agent. The price is tachycardia, arrhythmia risk, a raised myocardial oxygen demand and a lactate that becomes hard to interpret.',
    ],
    refs: ['ssc2026', 'annane2007', 'myburgh2008', 'mathew2021', 'levy2005'],
  },
];

export const scenarioById = new Map(SCENARIOS.map((s) => [s.id, s]));
