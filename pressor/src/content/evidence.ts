// Clinical evidence, one card per study, with the same headings every time so that studies can be
// compared rather than just read.
//
// Two rules were followed throughout. First, nothing is written here that was not read in the
// source: every number below appears in the paper's own abstract or results. Second, the three
// kinds of claim are kept apart — what a physiological study shows about mechanism, what a
// randomised trial shows about outcomes, and what a guideline panel recommends are different
// things, and `whatItEstablishes` / `whatItDoesNot` exist to stop them being blurred.

import type { DrugId } from '../engine/types';

export interface TrialCard {
  refId: string;
  /** Which of the six drugs this study bears on. */
  drugs: DrugId[];
  design: string;
  population: string;
  intervention: string;
  comparator: string;
  primaryOutcome: string;
  findings: string[];
  limitations: string[];
  whatItEstablishes: string;
  whatItDoesNot: string;
}

export const TRIALS: TrialCard[] = [
  {
    refId: 'debacker2010',
    drugs: ['norepinephrine'],
    design: 'Multicentre, randomised, blinded trial; 1679 patients.',
    population:
      'Adults with shock of any cause requiring a vasopressor: 1044 with septic shock, 280 with cardiogenic shock, 263 with hypovolaemic shock.',
    intervention: 'Dopamine as the first-line vasopressor, up to 20 mcg/kg/min.',
    comparator: 'Norepinephrine as the first-line vasopressor, up to 0.19 mcg/kg/min, with open-label agents added if the pressure could not be maintained.',
    primaryOutcome: 'Death at 28 days.',
    findings: [
      'No significant difference in 28-day mortality: 52.5% with dopamine against 48.5% with norepinephrine (odds ratio with dopamine 1.17, 95% CI 0.97–1.42; p = 0.10).',
      'Arrhythmic events were about twice as common with dopamine: 207 events (24.1%) against 102 (12.4%); p < 0.001.',
      'In a subgroup analysis, dopamine was associated with increased 28-day mortality in the 280 patients with cardiogenic shock (p = 0.03), but not in those with septic or hypovolaemic shock.',
    ],
    limitations: [
      'The primary outcome was not significant; the arrhythmia difference carries the result.',
      'The subgroup finding in cardiogenic shock is a subgroup finding, with all that implies.',
      'The trial compares dopamine with norepinephrine. It says nothing about norepinephrine against vasopressin, epinephrine or phenylephrine.',
    ],
    whatItEstablishes:
      'That choosing dopamine first line causes more arrhythmias than choosing norepinephrine, with no mortality advantage to offset it. This is the main reason dopamine left the guidelines.',
    whatItDoesNot:
      'It does not establish that norepinephrine is superior to any other vasopressor, and it does not establish a mortality benefit for norepinephrine over dopamine.',
  },

  {
    refId: 'russell2008',
    drugs: ['vasopressin', 'norepinephrine'],
    design: 'Multicentre, randomised, double-blind trial; 778 patients.',
    population: 'Adults with septic shock receiving at least 5 mcg/min of norepinephrine.',
    intervention: 'Low-dose vasopressin, 0.01–0.03 units/min, added to open-label norepinephrine.',
    comparator: 'Norepinephrine, 5–15 mcg/min, added to open-label norepinephrine.',
    primaryOutcome: 'Death from any cause at 28 days.',
    findings: [
      'No significant difference in 28-day mortality: 35.4% with vasopressin against 39.3% with norepinephrine (p = 0.26).',
      'In a prospectively defined stratum of patients with less severe shock (those receiving 5–14 mcg/min of norepinephrine at entry), mortality was lower with vasopressin: 26.5% against 35.7%; p = 0.05.',
      'In the more severe stratum there was no difference.',
      'Serious adverse event rates did not differ significantly between the groups.',
    ],
    limitations: [
      'The subgroup result is hypothesis-generating; the trial was not powered for it, and the direction is the opposite of what most clinicians expected.',
      'Both groups received open-label norepinephrine, so this is an add-on trial, not a comparison of first-line agents.',
      'Enrolment required established shock on norepinephrine, so it says nothing about vasopressin as initial therapy.',
    ],
    whatItEstablishes:
      'That adding low-dose vasopressin to norepinephrine in septic shock is a reasonable, norepinephrine-sparing strategy that does not increase serious harm.',
    whatItDoesNot:
      'It does not show that vasopressin saves lives, and the less-severe-shock subgroup should not be read as though it did.',
  },

  {
    refId: 'gordon2016',
    drugs: ['vasopressin', 'norepinephrine'],
    design: 'Multicentre, randomised, double-blind, 2 × 2 factorial trial; 409 patients.',
    population: 'Adults with septic shock requiring vasopressors despite fluid resuscitation, enrolled within six hours.',
    intervention: 'Vasopressin, titrated up to 0.06 units/min, as the initial vasopressor (with or without hydrocortisone).',
    comparator: 'Norepinephrine, titrated up to 12 mcg/min, as the initial vasopressor (with or without hydrocortisone).',
    primaryOutcome: 'Number of kidney-failure-free days during the 28 days after randomisation.',
    findings: [
      'No significant difference in kidney-failure-free days, in either the patients who never developed kidney failure or those who did.',
      'Fewer patients in the vasopressin group received renal replacement therapy: 25.4% against 35.3% (difference −9.9%, 95% CI −19.3 to −0.6).',
      'No significant difference in 28-day mortality.',
      'No significant interaction between vasopressin and hydrocortisone.',
    ],
    limitations: [
      'The primary outcome was a composite of kidney function and survival and is difficult to interpret when mortality differs between groups even slightly.',
      'The renal replacement therapy finding is a secondary outcome and the decision to start it was not protocolised.',
      'The trial was powered for a renal outcome, not for mortality.',
    ],
    whatItEstablishes:
      'That early vasopressin instead of norepinephrine does not improve kidney outcomes as measured, although fewer patients received renal replacement therapy.',
    whatItDoesNot:
      'It does not establish that vasopressin protects the kidney, and it does not support replacing norepinephrine with vasopressin as the first-line agent.',
  },

  {
    refId: 'mathew2021',
    drugs: ['milrinone', 'dobutamine'],
    design: 'Single-centre, randomised, double-blind trial; 192 patients.',
    population: 'Adults with cardiogenic shock (Society for Cardiovascular Angiography and Interventions stage B to E).',
    intervention: 'Milrinone.',
    comparator: 'Dobutamine.',
    primaryOutcome:
      'A composite of in-hospital death from any cause, resuscitated cardiac arrest, cardiac transplantation or mechanical circulatory support, non-fatal myocardial infarction, transient ischaemic attack or stroke, or initiation of renal replacement therapy.',
    findings: [
      'The primary composite outcome occurred in 47 of 96 patients (49%) assigned milrinone and 52 of 96 (54%) assigned dobutamine (relative risk 0.90, 95% CI 0.69–1.19; p = 0.47).',
      'No significant difference in any individual component of the composite.',
    ],
    limitations: [
      'Single centre, and modest in size for a composite outcome of this kind.',
      'The population was heterogeneous in cause and in shock severity.',
      'An equivalence conclusion is not the same as a demonstration of equivalence: the confidence interval is wide enough to contain differences that would matter.',
    ],
    whatItEstablishes:
      'That there is no demonstrated difference between milrinone and dobutamine in cardiogenic shock on this composite outcome.',
    whatItDoesNot:
      'It does not show the two drugs are interchangeable, and it does not address which patients — the β-blocked, those with right ventricular failure, those with renal impairment — might do better on one or the other.',
  },

  {
    refId: 'levy2018',
    drugs: ['epinephrine', 'norepinephrine'],
    design: 'Multicentre, randomised, double-blind trial; 57 patients. Stopped early for safety.',
    population: 'Adults with cardiogenic shock after acute myocardial infarction, following successful revascularisation.',
    intervention: 'Epinephrine.',
    comparator: 'Norepinephrine.',
    primaryOutcome: 'Change in cardiac index over the first 72 hours (efficacy), with refractory shock as the safety outcome.',
    findings: [
      'Cardiac index rose similarly in both groups, so the efficacy outcome did not separate them.',
      'Refractory shock occurred in 10 of 27 patients (37%) given epinephrine against 2 of 30 (7%) given norepinephrine (p = 0.008), which is why the data and safety monitoring board stopped the trial.',
      'Heart rate rose markedly with epinephrine and did not with norepinephrine.',
      'Lactic acidosis was more marked and more prolonged in the epinephrine group.',
    ],
    limitations: [
      'Very small, and stopped early — a combination that tends to exaggerate effect sizes.',
      'Restricted to cardiogenic shock after myocardial infarction with successful revascularisation.',
      'Not powered for mortality.',
    ],
    whatItEstablishes:
      'That epinephrine in this setting achieves the same cardiac index as norepinephrine at the cost of more tachycardia, more lactic acidosis and more refractory shock.',
    whatItDoesNot:
      'It does not establish a mortality difference, and it does not transfer straightforwardly to septic shock or to cardiogenic shock of other causes.',
  },

  {
    refId: 'leopold2018',
    drugs: ['epinephrine'],
    design: 'Individual patient data meta-analysis of 14 cohorts; 2583 patients.',
    population: 'Adults with cardiogenic shock.',
    intervention: 'Epinephrine as part of the vasoactive regimen.',
    comparator: 'Other vasoactive regimens.',
    primaryOutcome: 'Short-term mortality.',
    findings: [
      'Epinephrine use was associated with higher short-term mortality, consistently across the analyses the authors performed, including a propensity-matched analysis.',
    ],
    limitations: [
      'Observational data throughout. Patients given epinephrine are sicker, and confounding by indication cannot be removed by statistical adjustment.',
      'Cohorts differed in era, setting and co-interventions.',
    ],
    whatItEstablishes:
      'That epinephrine use in cardiogenic shock is associated with worse short-term survival in observational data, which agrees in direction with the small randomised evidence.',
    whatItDoesNot:
      'It does not establish that epinephrine causes the excess mortality. This is an association in non-randomised data.',
  },

  {
    refId: 'annane2007',
    drugs: ['epinephrine', 'norepinephrine', 'dobutamine'],
    design: 'Multicentre, randomised, double-blind trial; 330 patients.',
    population: 'Adults with septic shock in 19 intensive care units in France.',
    intervention: 'Epinephrine alone.',
    comparator: 'Norepinephrine plus dobutamine.',
    primaryOutcome: 'Death at 28 days.',
    findings: [
      'No significant difference in 28-day mortality: 40% with epinephrine against 34% with norepinephrine plus dobutamine (relative risk 0.86, 95% CI 0.65–1.14; p = 0.31).',
      'No significant differences at 90 days, in time to haemodynamic success, or in time to vasopressor withdrawal.',
      'Adverse events did not differ significantly, though metabolic effects were more marked with epinephrine.',
    ],
    limitations: [
      'Powered to detect a large mortality difference; a clinically important smaller difference cannot be excluded.',
      'Dobutamine in the comparator group was given at the clinician\'s discretion, so the comparison is between strategies rather than between fixed regimens.',
    ],
    whatItEstablishes:
      'That epinephrine alone is a defensible strategy in septic shock when the alternative two-drug regimen is unavailable, with no demonstrated mortality difference.',
    whatItDoesNot:
      'It does not show the two strategies are equivalent, and it does not address the metabolic cost of epinephrine in detail.',
  },

  {
    refId: 'myburgh2008',
    drugs: ['epinephrine', 'norepinephrine'],
    design: 'Multicentre, randomised, double-blind trial; 280 patients.',
    population: 'Critically ill adults in four intensive care units requiring a vasopressor, of mixed shock aetiology.',
    intervention: 'Epinephrine.',
    comparator: 'Norepinephrine.',
    primaryOutcome: 'Time to achieve a target mean arterial pressure after starting the study drug.',
    findings: [
      'No significant difference in the time taken to reach the blood-pressure target, or in 28- or 90-day mortality.',
      'Epinephrine was associated with a transient metabolic picture — a rise in lactate and in heart rate — that resolved over the first 24 hours.',
      'Twelve patients were withdrawn from epinephrine because of these effects.',
    ],
    limitations: [
      'A haemodynamic primary outcome, not a clinical one.',
      'Mixed population, so the result cannot be read as being about septic shock specifically.',
    ],
    whatItEstablishes:
      'That epinephrine reaches a blood-pressure target as quickly as norepinephrine, and that its metabolic effects are real but largely transient.',
    whatItDoesNot:
      'It does not compare the two drugs on patient-centred outcomes with adequate power.',
  },

  {
    refId: 'morelli2008',
    drugs: ['phenylephrine', 'norepinephrine'],
    design: 'Single-centre, randomised, controlled trial; 32 patients.',
    population: 'Adults with septic shock needing initial haemodynamic support.',
    intervention: 'Phenylephrine as the initial vasopressor.',
    comparator: 'Norepinephrine as the initial vasopressor.',
    primaryOutcome: 'Cardiopulmonary and global oxygen-transport variables over 12 hours.',
    findings: [
      'Phenylephrine and norepinephrine produced comparable haemodynamic and oxygen-transport variables in this small, selected group.',
      'The authors concluded that phenylephrine does not appear to impair cardiac or renal performance in this setting, while noting the small sample.',
    ],
    limitations: [
      'Thirty-two patients at one centre: far too few for any outcome conclusion, and the trial was not designed for one.',
      'Patients with cardiac dysfunction were not the population studied, which is precisely where the physiological concern about phenylephrine lies.',
      'Short observation period.',
    ],
    whatItEstablishes:
      'That in a small group of patients with septic shock and reasonable cardiac function, phenylephrine achieved comparable haemodynamics to norepinephrine over 12 hours.',
    whatItDoesNot:
      'It does not establish that phenylephrine is a safe or equivalent choice in septic shock generally, and it says nothing at all about patients with impaired left ventricular function. It is the main randomised evidence there is for phenylephrine in shock, which is itself the point worth taking away.',
  },

  {
    refId: 'levy1997',
    drugs: ['epinephrine', 'norepinephrine', 'dobutamine'],
    design: 'Prospective randomised physiological study; 30 patients.',
    population: 'Adults with septic shock.',
    intervention: 'Epinephrine.',
    comparator: 'Norepinephrine plus dobutamine.',
    primaryOutcome: 'Haemodynamics, lactate metabolism and gastric tonometry.',
    findings: [
      'Both regimens improved the systemic haemodynamics comparably.',
      'Epinephrine was associated with a rise in lactate and a fall in gastric intramucosal pH, both of which resolved when it was replaced by norepinephrine plus dobutamine.',
    ],
    limitations: [
      'Thirty patients, and the outcomes are physiological rather than clinical.',
      'Gastric tonometry is no longer in routine use and its interpretation was debated at the time.',
    ],
    whatItEstablishes:
      'A mechanistic signal that epinephrine alters splanchnic perfusion and lactate metabolism in a way that norepinephrine plus dobutamine does not.',
    whatItDoesNot:
      'It does not establish that this matters for survival, and the later randomised trials (CATS, CAT) did not find a mortality difference.',
  },

  {
    refId: 'lamontagne2020',
    drugs: ['norepinephrine'],
    design: 'Multicentre, randomised, open-label trial; 2600 patients.',
    population: 'Adults aged 65 years or over with vasodilatory hypotension receiving vasopressors.',
    intervention: 'Permissive hypotension: a mean arterial pressure target of 60–65 mmHg.',
    comparator: 'Usual care.',
    primaryOutcome: 'All-cause mortality at 90 days.',
    findings: [
      'Mortality at 90 days was 41.0% in the permissive hypotension group and 43.8% with usual care (absolute risk difference −2.85%, 95% CI −6.75 to 1.05; p = 0.15).',
      'After adjustment for pre-specified baseline variables the odds ratio for 90-day mortality was 0.82 (95% CI 0.68–0.98).',
      'The permissive hypotension group received less vasopressor, for less time.',
    ],
    limitations: [
      'The unadjusted primary outcome was not statistically significant; the adjusted analysis was.',
      'Open-label, so co-interventions were not blinded.',
      'Restricted to patients aged 65 and over with vasodilatory hypotension.',
    ],
    whatItEstablishes:
      'That in older patients with vasodilatory hypotension, accepting a mean arterial pressure of 60–65 mmHg reduces vasopressor exposure without evidence of harm.',
    whatItDoesNot:
      'It does not establish that a lower target saves lives, and it does not apply to younger patients or to patients with chronic hypertension studied separately.',
  },
];

export const trialsByDrug = (id: DrugId) => TRIALS.filter((t) => t.drugs.includes(id));

/** The guideline recommendations the laboratory quotes, with their strength and certainty. */
export interface GuidelineStatement {
  refId: string;
  number: string;
  /** 'strong' | 'conditional' | 'none' — the panel's own classification. */
  strength: 'strong' | 'conditional' | 'insufficient evidence';
  certainty?: string;
  text: string;
  remark?: string;
  /** 'new', 'revisited' or 'carryover', as the 2026 guideline labels each statement. */
  status?: string;
  drugs: DrugId[];
}

export const GUIDELINES: GuidelineStatement[] = [
  {
    refId: 'ssc2026',
    number: '13',
    strength: 'strong',
    certainty: 'moderate certainty',
    text: 'For adults with septic shock, we recommend an initial MAP target of 65 mmHg over higher MAP targets.',
    remark:
      'The panel notes that it is not feasible to maintain a mean arterial pressure at exactly 65 mmHg in practice.',
    drugs: [],
  },
  {
    refId: 'ssc2026',
    number: '14',
    strength: 'conditional',
    certainty: 'low certainty',
    status: 'new',
    text: 'For adults with septic shock 65 years old or older, we suggest an initial MAP range of 60–65 mmHg over higher ranges.',
    drugs: [],
  },
  {
    refId: 'ssc2026',
    number: '12',
    strength: 'conditional',
    certainty: 'very low certainty',
    status: 'revisited',
    text: 'In adults with septic shock, we suggest starting vasopressors peripherally to restore mean arterial pressure rather than delaying initiation until central venous access is secured.',
    remark:
      'Data are insufficient to recommend a duration of use, dose or access route. Across seven studies the pooled complication rate of peripheral administration was 5.97% (95% CI 1.17–14.09%).',
    drugs: ['norepinephrine', 'epinephrine', 'phenylephrine'],
  },
  {
    refId: 'ssc2026',
    number: '53',
    strength: 'strong',
    certainty: 'high certainty against dopamine; low certainty against epinephrine and selepressin',
    status: 'carryover',
    text: 'For adults with septic shock, we recommend using norepinephrine as the first-line agent over dopamine, epinephrine or selepressin.',
    drugs: ['norepinephrine', 'epinephrine'],
  },
  {
    refId: 'ssc2026',
    number: '55',
    strength: 'conditional',
    certainty: 'low certainty for vasopressin; very low for angiotensin II',
    status: 'revisited',
    text: 'For adults with septic shock, we suggest using norepinephrine as the first-line agent over vasopressin or angiotensin II.',
    remark:
      'Two randomised trials of 658 patients compared vasopressin with norepinephrine first line: mortality was possibly no different (RR 1.07, 95% CI 0.90–1.28) and renal replacement therapy was probably less frequent with vasopressin (RR 0.70, 95% CI 0.53–0.92). Cost and availability weighed in the panel\'s decision.',
    drugs: ['norepinephrine', 'vasopressin'],
  },
  {
    refId: 'ssc2026',
    number: '56',
    strength: 'conditional',
    certainty: 'moderate certainty',
    status: 'revisited',
    text: 'For adults with septic shock on escalating doses of norepinephrine, we suggest adding vasopressin.',
    drugs: ['vasopressin', 'norepinephrine'],
  },
  {
    refId: 'ssc2026',
    number: '57',
    strength: 'conditional',
    certainty: 'very low certainty',
    status: 'revisited',
    text: 'For adults with septic shock and inadequate MAP levels despite norepinephrine and vasopressin, we suggest adding epinephrine.',
    remark: 'Where vasopressin is not available, epinephrine can be added to norepinephrine alone.',
    drugs: ['epinephrine', 'norepinephrine', 'vasopressin'],
  },
  {
    refId: 'ssc2026',
    number: '58',
    strength: 'conditional',
    certainty: 'very low certainty',
    status: 'new',
    text: 'For adults with septic shock with concomitant cardiac dysfunction, we suggest using either norepinephrine or epinephrine as first-line vasopressor.',
    remark:
      'Norepinephrine may be preferred in patients with tachyarrhythmia or significant sinus tachycardia; epinephrine may be preferred in patients with bradyarrhythmia or significant sinus bradycardia.',
    drugs: ['norepinephrine', 'epinephrine'],
  },
  {
    refId: 'ssc2026',
    number: '60',
    strength: 'conditional',
    certainty: 'very low certainty',
    status: 'revisited',
    text: 'For adults with septic shock and cardiac dysfunction with persistent hypoperfusion despite adequate fluid status and arterial blood pressure, we suggest using inotropes over no inotropes.',
    remark:
      'For patients requiring vasopressors to maintain mean arterial pressure at target, inotropes should be used in addition to — not instead of — vasopressors.',
    drugs: ['dobutamine', 'milrinone', 'epinephrine'],
  },
  {
    refId: 'ssc2026',
    number: '61',
    strength: 'conditional',
    certainty: 'very low certainty',
    status: 'revisited',
    text: 'For adults with septic shock with persistent hypoperfusion and cardiac dysfunction despite adequate fluid resuscitation and arterial blood pressure, we suggest adding dobutamine to norepinephrine or using epinephrine alone.',
    remark: 'Data were insufficient to make a recommendation for dobutamine versus milrinone.',
    drugs: ['dobutamine', 'milrinone', 'norepinephrine', 'epinephrine'],
  },
  {
    refId: 'ssc2026',
    number: '64',
    strength: 'conditional',
    certainty: 'very low certainty',
    status: 'new',
    text: 'For adults with septic shock, we suggest against using beta-blockers as a treatment for septic shock.',
    remark: 'Based on evidence for short-acting intravenous beta-blockers, esmolol and landiolol.',
    drugs: [],
  },
];

export const guidelinesByDrug = (id: DrugId) => GUIDELINES.filter((g) => g.drugs.includes(id));
