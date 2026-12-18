// What each drug does and why, as prose. The mechanism panel shows this alongside the numbers the
// engine has actually produced; nothing here asserts a haemodynamic result, because results come
// from the simulation.

import type { DrugId, Receptor } from '../engine/types';

export interface DrugContent {
  /** One sentence: what this drug is for. */
  summary: string;
  /** Receptor pharmacology, in the order it matters. */
  receptorNotes: Partial<Record<Receptor, string>>;
  /** What happens inside the cell. */
  cellular: string[];
  /** Vascular smooth muscle and the venous side. */
  vascular: string[];
  /** The heart. */
  cardiac: string[];
  /** The pulmonary circulation. */
  pulmonary: string;
  /** Dose-dependence, where it is a real feature of the drug. */
  doseDependence?: string;
  adverse: string[];
  /** Where it is reasonable to use, and where it is not. */
  indications: string[];
  limitations: string[];
  /** Keys into content/refs.ts. */
  refs: string[];
}

export const DRUG_CONTENT: Record<DrugId, DrugContent> = {
  norepinephrine: {
    summary:
      'The default vasopressor for vasodilatory shock: strong α₁ agonism with enough β₁ activity to stop the heart rate falling as far as the rising pressure would otherwise drive it.',
    receptorNotes: {
      a1: 'The main action. Postsynaptic α₁ receptors on arteriolar and venular smooth muscle.',
      a2: 'Postsynaptic vascular α₂ receptors contribute to vasoconstriction; presynaptic α₂ receptors inhibit further noradrenaline release, which this model does not represent.',
      b1: 'Real but modest in effect compared with its α activity. Raises contractility and would raise rate, were the baroreflex not pulling the other way.',
      b2: 'Minimal at clinical doses. This is the main pharmacological difference from epinephrine.',
    },
    cellular: [
      'α₁ receptors are Gq-coupled. Phospholipase C splits PIP₂ into IP₃ and diacylglycerol; IP₃ releases calcium from the sarcoplasmic reticulum, calcium binds calmodulin, myosin light-chain kinase is activated, and the smooth muscle contracts.',
      'β₁ receptors are Gs-coupled. Adenylyl cyclase raises cAMP, protein kinase A phosphorylates L-type calcium channels, phospholamban and troponin I, so more calcium enters and cycles faster: contractility and relaxation both increase.',
    ],
    vascular: [
      'Arteriolar constriction raises systemic vascular resistance, which raises mean arterial pressure for any given cardiac output.',
      'Venular and splanchnic constriction is the part that is easy to forget. Roughly 70% of the blood volume sits in the venous compartment as unstressed volume, generating no pressure. Constricting those vessels converts unstressed to stressed volume, raises mean systemic filling pressure, and so raises venous return and preload — without a drop of fluid being given.',
      'The two effects pull in opposite directions on stroke volume: more preload helps it, more afterload hinders it. Which wins depends on where the ventricle is on its function curve and how good it is.',
    ],
    cardiac: [
      'Direct β₁ stimulation raises contractility and intrinsic sinus rate.',
      'The rise in arterial pressure loads the baroreceptors, which withdraw sympathetic outflow and raise vagal tone. The heart rate that results is the sum of the two, and in practice it usually falls a little or stays flat, rather than rising.',
      'Left ventricular afterload rises. In a healthy ventricle that costs little stroke volume; in a dilated, poorly contracting one it can cost a great deal.',
    ],
    pulmonary:
      'α₁ receptors are present in the pulmonary vasculature too, so pulmonary vascular resistance rises as well, though proportionally less than systemic resistance. In right ventricular failure this is the cost side of the ledger, set against the benefit of a better systemic — and therefore better right coronary — perfusion pressure.',
    adverse: [
      'Digital, mesenteric and renal ischaemia at high or prolonged exposure',
      'Extravasation injury, though peripheral administration for a limited period is now accepted practice',
      'Excessive afterload in a failing ventricle: a better blood pressure bought with a worse cardiac output',
      'Bradycardia, which is usually the reflex doing its job rather than a problem',
    ],
    indications: [
      'Septic and other vasodilatory shock, as the first-line agent',
      'Cardiogenic shock with hypotension, where coronary perfusion pressure must be restored, usually alongside an inotrope',
      'Acute right ventricular failure, to support systemic and therefore right coronary perfusion pressure',
    ],
    limitations: [
      'It cannot replace blood volume. In haemorrhage it raises the pressure without adding oxygen-carrying capacity.',
      'It is not an inotrope in any useful sense: the β₁ activity is not enough to carry a failing ventricle.',
    ],
    refs: ['ssc2026', 'debacker2010', 'persichini2012', 'monnet2011', 'hamzaoui2010', 'russell2019'],
  },

  epinephrine: {
    summary:
      'One drug that does several jobs: inotrope, chronotrope and, as the dose rises, vasopressor. The price is tachycardia, arrhythmia and a lactate that becomes hard to read.',
    receptorNotes: {
      b1: 'Potent, and reached at low doses. Inotropy and chronotropy.',
      b2: 'Potent, and reached at low doses. Vasodilation in skeletal muscle, bronchodilation, and the metabolic effects.',
      a1: 'Potent, but needs higher doses than the β effects, which is what produces the dose-dependent shift.',
      a2: 'Contributes to vasoconstriction at higher doses.',
    },
    cellular: [
      'The β effects run through Gs, adenylyl cyclase and cAMP, as for norepinephrine.',
      'β₂ stimulation in skeletal muscle activates the Na⁺/K⁺-ATPase and glycogenolysis. Aerobic glycolysis accelerates, pyruvate production outruns its oxidation, and lactate rises — in a patient whose perfusion may be perfectly adequate (Levy 2005). The same effect drives potassium into cells, so the serum potassium falls.',
      'α₁ effects are the Gq–PLC–IP₃ pathway described under norepinephrine.',
    ],
    vascular: [
      'At low doses β₂-mediated vasodilation in skeletal muscle can lower systemic vascular resistance even as cardiac output rises, so the mean arterial pressure may barely move while flow increases.',
      'At higher doses α₁ activity dominates and resistance rises.',
      'Venoconstriction at higher doses raises mean systemic filling pressure as norepinephrine does.',
    ],
    cardiac: [
      'Contractility and heart rate both rise substantially; of the six drugs here it is the strongest chronotrope.',
      'Myocardial oxygen demand rises with rate, contractility and wall stress together, which is the concern in ischaemic heart disease.',
      'Arrhythmia risk is the practical limit on the dose.',
    ],
    pulmonary:
      'β₂-mediated pulmonary vasodilation at lower doses, α₁-mediated pulmonary vasoconstriction at higher ones. The net effect on pulmonary vascular resistance depends on the dose.',
    doseDependence:
      'The β receptors are occupied at lower infusion rates than the α receptors. Low-dose epinephrine therefore behaves like an inotrope with a vasodilator attached, and high-dose epinephrine behaves like an inotrope with a vasoconstrictor attached. The transition is gradual, and the dose at which it happens differs between patients: the "low dose is β, high dose is α" rule is a description of a trend, not a threshold.',
    adverse: [
      'Tachycardia and tachyarrhythmia',
      'Raised myocardial oxygen demand and the risk of demand ischaemia',
      'Lactate elevation that is metabolic rather than hypoxic, which can be mistaken for worsening shock',
      'Hypokalaemia and hyperglycaemia',
      'Splanchnic hypoperfusion at higher doses',
    ],
    indications: [
      'Cardiac arrest, which is a different pharmacology from everything else on this page',
      'Septic shock when the pressure remains inadequate on norepinephrine and vasopressin',
      'Septic shock with cardiac dysfunction, as a single agent doing both jobs',
      'Anaphylaxis, where the combination of α₁, β₁ and β₂ effects and mast-cell stabilisation is exactly what is wanted',
    ],
    limitations: [
      'A rising lactate on epinephrine cannot be interpreted the way a rising lactate on norepinephrine can.',
      'In cardiogenic shock after myocardial infarction it compared unfavourably with norepinephrine in a small randomised trial that was stopped early for refractory shock (OptimaCC).',
    ],
    refs: ['ssc2026', 'levy2005', 'levy1997', 'annane2007', 'myburgh2008', 'levy2018', 'leopold2018'],
  },

  dobutamine: {
    summary:
      'A β₁-dominant inotrope. It raises cardiac output and lowers filling pressures, and it will lower the blood pressure if the resistance it removes matters more than the flow it adds.',
    receptorNotes: {
      b1: 'The main action: inotropy, with chronotropy that is modest at low doses and unmistakable at high ones.',
      b2: 'Peripheral vasodilation, which is why mean arterial pressure can fall while cardiac output rises.',
      a1: 'Present but weak. Dobutamine is a racemic mixture whose enantiomers have opposing α₁ activity, so the net α effect is small.',
    },
    cellular: [
      'β₁ stimulation raises cAMP, protein kinase A phosphorylates the L-type calcium channel, phospholamban and troponin I; calcium entry rises, sarcoplasmic reticulum reuptake accelerates, and the ventricle both contracts harder and relaxes faster.',
      'Faster relaxation is not a minor point: a ventricle that relaxes better fills at a lower pressure, which is why dobutamine lowers the wedge pressure rather than raising it.',
    ],
    vascular: [
      'β₂-mediated arteriolar vasodilation lowers systemic vascular resistance, and therefore left ventricular afterload.',
      'Mild venodilation lowers filling pressures further.',
      'The fall in resistance is why dobutamine is an unreliable way to raise blood pressure, even though it reliably raises flow.',
    ],
    cardiac: [
      'Stroke volume rises from the combination of better contractility, better relaxation and a lower afterload.',
      'Heart rate rises, and this is the main dose-limiting effect alongside arrhythmia.',
      'Myocardial oxygen demand rises. In a ventricle that is ischaemic rather than simply weak, that is the trade-off to weigh.',
      'Tolerance develops over days as β receptors are downregulated.',
    ],
    pulmonary:
      'β₂-mediated pulmonary vasodilation, modest in size. The improvement in right ventricular performance with dobutamine comes mostly from the inotropy, not from unloading.',
    adverse: [
      'Tachycardia and tachyarrhythmia',
      'Hypotension, particularly in a patient who is also vasodilated or underfilled',
      'Raised myocardial oxygen demand',
      'Tolerance with prolonged use',
    ],
    indications: [
      'Cardiogenic shock and decompensated heart failure with a low output and adequate blood pressure',
      'Septic shock with cardiac dysfunction and persistent hypoperfusion, added to a vasopressor',
      'Right ventricular failure, to support right ventricular contractility',
    ],
    limitations: [
      'It is not a vasopressor. Using it to treat hypotension in a vasodilated patient makes the hypotension worse.',
      'It needs a functioning β receptor; in a chronically β-blocked or desensitised heart its effect is blunted.',
    ],
    refs: ['ssc2026', 'ruffolo1987', 'mathew2021', 'annane2007', 'overgaard2008'],
  },

  milrinone: {
    summary:
      'An inodilator that works downstream of the β receptor. It raises cardiac output, lowers both systemic and pulmonary resistance, and does all of it slowly and for a long time.',
    receptorNotes: {
      pde3: 'Not a receptor at all: milrinone inhibits phosphodiesterase-3, the enzyme that degrades cAMP. The second messenger accumulates without any receptor having been occupied.',
    },
    cellular: [
      'Phosphodiesterase-3 hydrolyses cAMP. Inhibiting it raises intracellular cAMP in cardiac myocytes and in vascular smooth muscle, by preventing breakdown rather than by stimulating production.',
      'In the myocyte the consequences are the same as for β₁ stimulation — more protein kinase A activity, more calcium entry, faster sarcoplasmic reticulum reuptake — so contractility and relaxation both improve. Because the step being bypassed is the receptor itself, the effect survives β-blockade and receptor downregulation.',
      'In vascular smooth muscle cAMP has the opposite consequence: protein kinase A lowers myosin light-chain kinase activity and the cell relaxes. One enzyme, two tissues, two directions.',
    ],
    vascular: [
      'Systemic arterial vasodilation lowers systemic vascular resistance and left ventricular afterload.',
      'Venodilation lowers filling pressures.',
      'This vasodilation is not a side effect to be tolerated; in a ventricle that is poorly matched to its load it is part of the therapeutic effect. It is also the reason milrinone causes hypotension.',
    ],
    cardiac: [
      'Contractility rises and relaxation improves: cardiac output rises and filling pressures fall.',
      'Heart rate rises less than with dobutamine, although it still rises, partly directly and partly through the baroreflex response to the falling pressure.',
      'Myocardial oxygen demand rises less for a given increase in output than with a β agonist, because much of the gain comes from unloading.',
    ],
    pulmonary:
      'Milrinone is a relatively strong pulmonary vasodilator, which is why it is reached for in right ventricular failure and in pulmonary hypertension after cardiac surgery. It lowers right ventricular afterload at the same time as it raises right ventricular contractility — but it lowers systemic resistance too, and the resulting hypotension can cancel the benefit.',
    doseDependence:
      'The pharmacokinetics matter more than the dose–response. The elimination half-life is of the order of an hour in patients after cardiac surgery and longer in heart failure, against about two minutes for the catecholamines. Without a loading dose a steady state takes hours to arrive; when the infusion is stopped the effect takes hours to leave. Milrinone is eliminated largely unchanged by the kidney, so in renal dysfunction it accumulates and the washout is longer still.',
    adverse: [
      'Hypotension, which is the dose-limiting effect and is slow to resolve',
      'Atrial and ventricular arrhythmias',
      'Accumulation in renal impairment, with effects that persist long after the infusion is stopped',
      'Thrombocytopenia, uncommonly',
    ],
    indications: [
      'Cardiogenic shock and low-output heart failure, particularly in a patient taking a β-blocker',
      'Right ventricular failure with raised pulmonary vascular resistance',
      'Weaning from cardiopulmonary bypass with right ventricular dysfunction',
    ],
    limitations: [
      'Hypotension often has to be covered with a vasopressor, which partly undoes the unloading.',
      'Its kinetics make it a poor choice when the situation is changing quickly: it cannot be turned off.',
      'DOREMI found no difference from dobutamine in the primary composite outcome of cardiogenic shock, so the choice between them is not settled by outcome evidence.',
    ],
    refs: ['mathew2021', 'bailey1994', 'woolfrey1995', 'cox2013', 'ssc2026', 'jentzer2021'],
  },

  vasopressin: {
    summary:
      'A vasoconstrictor that is not a catecholamine and not an adrenergic drug at all. It raises resistance with no direct inotropy or chronotropy, and is used as a partner to norepinephrine rather than as a replacement for it.',
    receptorNotes: {
      v1: 'V₁ₐ receptors on vascular smooth muscle. This is the acute haemodynamic action, and effectively the whole of it.',
    },
    cellular: [
      'V₁ₐ receptors are Gq-coupled, like α₁. Phospholipase C, IP₃, calcium release from the sarcoplasmic reticulum, calmodulin, myosin light-chain kinase, contraction. The receptor is different; the intracellular route to a constricted arteriole is the same.',
      'Because the receptor is not adrenergic, its effect does not fade with the adrenergic receptor downregulation and acidosis-related desensitisation seen in prolonged shock. Relative vasopressin deficiency has also been described in septic shock, which is the other half of the argument for replacing it.',
      'There is no β-adrenergic activity, and so no direct inotropic or chronotropic effect. Any change in heart rate or contractility you see on the monitor is the circulation responding to the pressure, not the drug acting on the heart.',
    ],
    vascular: [
      'Arteriolar constriction raises systemic vascular resistance and mean arterial pressure.',
      'Venoconstriction raises mean systemic filling pressure, as with the α₁ agonists, though less is known about the size of this effect in people.',
      'The efferent glomerular arteriole is relatively sensitive, which is part of the proposed explanation for the lower rates of renal replacement therapy seen with vasopressin in some trials.',
    ],
    cardiac: [
      'No direct effect. Contractility and rate are unchanged by the drug itself.',
      'Afterload rises, so in a failing ventricle stroke volume can fall for the same reason it falls with any vasoconstrictor.',
      'Coronary vasoconstriction at higher doses is a real concern, which is why vasopressin is given at a fixed low dose rather than titrated upwards.',
    ],
    pulmonary:
      'This is the pharmacological argument for vasopressin in right ventricular failure. In isolated human vessels, vasopressin constricted radial artery considerably more than pulmonary artery (Currigan 2014), so it raises systemic resistance with relatively little effect on the load the right ventricle has to eject against. The argument is mechanistic. No outcome trial has tested it.',
    doseDependence:
      'Used at a fixed dose, usually 0.03 units/min, rather than titrated. Higher doses raise resistance further but also raise the risk of digital, mesenteric and myocardial ischaemia, and the trials that established its place used fixed low doses.',
    adverse: [
      'Digital ischaemia and skin necrosis',
      'Mesenteric ischaemia',
      'Coronary vasoconstriction and myocardial ischaemia, particularly above the usual dose',
      'Hyponatraemia with prolonged use, through V₂ receptors',
    ],
    indications: [
      'Septic shock, added to norepinephrine as doses escalate',
      'Vasodilatory shock after cardiopulmonary bypass',
      'Right ventricular failure needing systemic pressure support, on the mechanistic grounds above',
    ],
    limitations: [
      'It cannot be titrated usefully, so it is a fixed contribution rather than a lever.',
      'It does nothing for cardiac output; in a patient whose problem is flow it is the wrong drug.',
      'VASST found no overall mortality difference against norepinephrine; VANISH found no difference in kidney-failure-free days. Neither established superiority.',
    ],
    refs: ['ssc2026', 'russell2008', 'gordon2016', 'currigan2014', 'serpaneto2012', 'russell2019'],
  },

  phenylephrine: {
    summary:
      'Selective α₁ agonism and essentially nothing else: a clean experiment in what pure vasoconstriction does, which is exactly why it is so often the wrong drug in a low-output state.',
    receptorNotes: {
      a1: 'Selective α₁ agonist. Arterial and venous constriction.',
      a2: 'Weak, and not what the drug is used for.',
    },
    cellular: [
      'The Gq–phospholipase C–IP₃ pathway, as for norepinephrine\'s α₁ effect: calcium release, calmodulin, myosin light-chain kinase, contraction.',
      'No β₁ activity means no cAMP rise in the myocyte, so no inotropy and no chronotropy to offset the reflex.',
    ],
    vascular: [
      'Arteriolar constriction raises systemic vascular resistance and mean arterial pressure.',
      'Venoconstriction raises mean systemic filling pressure and venous return. In a preload-responsive patient this can raise cardiac output, which is the finding in anaesthetised patients on the steep part of the Frank–Starling curve (Cannesson 2012; Rebet 2016; Kalmar 2018).',
      'In a patient who is not preload-responsive, the afterload effect is all that is left, and cardiac output falls.',
    ],
    cardiac: [
      'No direct inotropic or chronotropic effect whatsoever.',
      'The rise in pressure triggers a baroreflex-mediated fall in heart rate, which is unopposed because there is no β₁ activity to counter it. Reflex bradycardia is therefore more pronounced than with norepinephrine.',
      'Afterload rises with nothing on the credit side for the ventricle. In impaired systolic function, stroke volume and cardiac output fall.',
    ],
    pulmonary: 'α₁-mediated pulmonary vasoconstriction, so pulmonary vascular resistance rises. Unhelpful in right ventricular failure.',
    adverse: [
      'Reflex bradycardia',
      'Reduced stroke volume and cardiac output, particularly in impaired left ventricular function',
      'Reduced splanchnic and renal perfusion',
      'Digital ischaemia at high or prolonged doses',
    ],
    indications: [
      'Short-term treatment of anaesthesia-induced hypotension, where the problem is vasodilation in a normal heart',
      'Hypotension with tachyarrhythmia, where the absence of β₁ activity and the reflex slowing are useful rather than unwanted',
      'A peripheral bolus or infusion to hold a pressure while something more appropriate is prepared',
    ],
    limitations: [
      'There is very little outcome evidence. The main randomised comparison in septic shock, against norepinephrine, enrolled 32 patients and was designed to compare haemodynamics, not survival (Morelli 2008).',
      'The 2026 Surviving Sepsis Campaign guidelines make no recommendation about phenylephrine at all — it is not mentioned in the adult guideline.',
      'In any low-output state it raises the number on the monitor and reduces the thing the number exists to measure.',
    ],
    refs: ['thiele2011a', 'thiele2011b', 'morelli2008', 'cannesson2012', 'rebet2016', 'kalmar2018', 'ssc2026'],
  },
};
