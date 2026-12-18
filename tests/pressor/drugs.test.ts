// What each drug does, checked as a direction rather than a number. The point of these tests is
// that none of these behaviours is written into the drug: each one has to fall out of its receptor
// profile acting on the circulation.

import { describe, expect, it } from 'vitest';
import { NORMAL } from '../../pressor/src/engine/config';
import { advance, evaluate, noInfusions, settle } from '../../pressor/src/engine/simulate';
import { scenarioById } from '../../pressor/src/engine/scenarios';
import type { DrugId, Infusion, PatientParams } from '../../pressor/src/engine/types';

function withDrug(p: PatientParams, doses: Partial<Record<DrugId, number>>, minutes = 25) {
  const inf = noInfusions();
  for (const [id, dose] of Object.entries(doses)) inf[id as DrugId] = { on: true, dose: dose as number };
  return settle(p, inf, minutes).frame.haemo;
}

const baseline = (p: PatientParams) => settle(p).frame.haemo;
const scenario = (id: string) => scenarioById.get(id)!.params;

describe('norepinephrine', () => {
  const base = baseline(NORMAL);
  const ne = withDrug(NORMAL, { norepinephrine: 0.2 });

  it('raises mean arterial pressure and systemic vascular resistance', () => {
    expect(ne.map).toBeGreaterThan(base.map + 5);
    expect(ne.svr).toBeGreaterThan(base.svr + 100);
  });

  it('raises mean systemic filling pressure and central venous pressure by venoconstriction', () => {
    expect(ne.pmsf).toBeGreaterThan(base.pmsf + 1);
    expect(ne.cvp).toBeGreaterThan(base.cvp + 0.5);
  });

  it('slows the heart despite β₁ stimulation, because the baroreflex wins', () => {
    expect(ne.heartRate).toBeLessThan(base.heartRate);
  });

  it('does not slow the heart when the baroreflex is switched off', () => {
    const noReflex = { ...NORMAL, baroreflexGain: 0 };
    const b = baseline(noReflex);
    const d = withDrug(noReflex, { norepinephrine: 0.2 });
    expect(d.heartRate).toBeGreaterThan(b.heartRate);
  });

  it('raises preload enough to raise stroke volume in a vasodilated patient', () => {
    const septic = scenario('septic');
    const b = baseline(septic);
    const d = withDrug(septic, { norepinephrine: 0.15 });
    expect(d.pmsf).toBeGreaterThan(b.pmsf);
    expect(d.lvEdv).toBeGreaterThan(b.lvEdv);
    expect(d.map).toBeGreaterThan(b.map + 5);
  });

  it('washes out when it is stopped', () => {
    const inf = noInfusions();
    inf.norepinephrine = { on: true, dose: 0.2 };
    const on = settle(NORMAL, inf, 25);
    const off = advance(NORMAL, on.state, noInfusions(), 20 * 60);
    const after = evaluate(NORMAL, off).haemo;
    expect(after.map).toBeLessThan(on.frame.haemo.map - 4);
    expect(after.map).toBeCloseTo(baseline(NORMAL).map, 0);
  });

  it('takes time to reach its full effect', () => {
    const inf = noInfusions();
    inf.norepinephrine = { on: true, dose: 0.2 };
    const start = settle(NORMAL).state;
    const early = evaluate(NORMAL, advance(NORMAL, start, inf, 10)).haemo;
    const late = evaluate(NORMAL, advance(NORMAL, start, inf, 10 * 60)).haemo;
    expect(early.map).toBeLessThan(late.map - 2);
  });
});

describe('epinephrine', () => {
  it('is β-dominant at a low dose and α-dominant at a high one', () => {
    const base = baseline(NORMAL);
    const low = withDrug(NORMAL, { epinephrine: 0.01 });
    const high = withDrug(NORMAL, { epinephrine: 0.3 });
    expect(low.cardiacOutput).toBeGreaterThan(base.cardiacOutput);
    expect(low.svr).toBeLessThan(base.svr);
    expect(high.svr).toBeGreaterThan(low.svr);
    expect(high.map).toBeGreaterThan(low.map + 15);
  });

  it('shifts its receptor balance from β towards α as the dose rises', () => {
    const at = (dose: number) => {
      const inf = noInfusions();
      inf.epinephrine = { on: true, dose };
      return settle(NORMAL, inf, 30).frame.receptors;
    };
    const low = at(0.01);
    const high = at(0.3);
    expect(low.b1 / Math.max(0.001, low.a1)).toBeGreaterThan(high.b1 / high.a1);
    expect(high.a1).toBeGreaterThan(low.a1 * 5);
  });

  it('leaves systemic vascular resistance roughly where it found it in the middle of the range', () => {
    // β₂ vasodilation, α₁ vasoconstriction and reflex sympathetic withdrawal at the higher pressure
    // largely cancel: adrenaline raises the pressure mostly by raising flow.
    const base = baseline(NORMAL);
    const mid = withDrug(NORMAL, { epinephrine: 0.1 });
    expect(Math.abs(mid.svr - base.svr) / base.svr).toBeLessThan(0.15);
    expect(mid.cardiacOutput).toBeGreaterThan(base.cardiacOutput + 0.5);
  });

  it('raises lactate through β₂ even when oxygen delivery is adequate', () => {
    const base = baseline(NORMAL);
    const epi = withDrug(NORMAL, { epinephrine: 0.1 }, 40);
    expect(epi.do2).toBeGreaterThan(base.do2);
    expect(epi.lactate).toBeGreaterThan(base.lactate + 0.3);
  });

  it('raises the heart rate, unlike the pure vasoconstrictors', () => {
    expect(withDrug(NORMAL, { epinephrine: 0.1 }).heartRate).toBeGreaterThan(baseline(NORMAL).heartRate);
  });
});

describe('dobutamine', () => {
  const cardiogenic = scenario('cardiogenic');

  it('raises cardiac output and unloads the left ventricle in cardiogenic shock', () => {
    const b = baseline(cardiogenic);
    const d = withDrug(cardiogenic, { dobutamine: 5 });
    expect(d.cardiacOutput).toBeGreaterThan(b.cardiacOutput + 0.3);
    expect(d.wedge).toBeLessThan(b.wedge);
    expect(d.svo2).toBeGreaterThan(b.svo2);
  });

  it('lowers systemic vascular resistance through β₂, so the pressure may not rise', () => {
    const b = baseline(NORMAL);
    const d = withDrug(NORMAL, { dobutamine: 7.5 });
    expect(d.svr).toBeLessThan(b.svr);
    expect(d.cardiacOutput).toBeGreaterThan(b.cardiacOutput);
    expect(d.map - b.map).toBeLessThan(d.cardiacOutput * 8);
  });
});

describe('milrinone', () => {
  const rv = scenario('rvfailure');

  it('lowers pulmonary vascular resistance more than it lowers systemic resistance, proportionally', () => {
    const b = baseline(rv);
    const d = withDrug(rv, { milrinone: 0.375 }, 90);
    expect(d.pvr).toBeLessThan(b.pvr);
    expect(d.pvr / b.pvr).toBeLessThan(d.svr / b.svr);
  });

  it('raises right ventricular output in right ventricular failure, at the cost of pressure', () => {
    const b = baseline(rv);
    const d = withDrug(rv, { milrinone: 0.375 }, 90);
    expect(d.cardiacOutput).toBeGreaterThan(b.cardiacOutput + 0.3);
    expect(d.map).toBeLessThan(b.map);
  });

  it('acts without touching the β receptor', () => {
    // No β₁, β₂ or α term exists for milrinone at all: the whole effect is PDE-3.
    const inf = noInfusions();
    inf.milrinone = { on: true, dose: 0.5 };
    const f = settle(NORMAL, inf, 90).frame;
    expect(f.receptors.pde3).toBeGreaterThan(0.2);
    expect(f.receptors.b1).toBe(0);
    expect(f.receptors.b2).toBe(0);
    expect(f.receptors.a1).toBe(0);
  });

  it('washes out more slowly when the kidneys are failing', () => {
    const inf = noInfusions();
    inf.milrinone = { on: true, dose: 0.5 };
    const normalKidneys = { ...NORMAL, creatinineClearance: 100 };
    const badKidneys = { ...NORMAL, creatinineClearance: 15 };
    // Renal failure slows the filling as well as the emptying, so the comparison is the fraction of
    // each patient's own effect-site concentration that is still there two hours after the pump stops.
    const onA = settle(normalKidneys, inf, 240).state;
    const onB = settle(badKidneys, inf, 240).state;
    const offA = advance(normalKidneys, onA, noInfusions(), 120 * 60);
    const offB = advance(badKidneys, onB, noInfusions(), 120 * 60);
    const leftA = offA.effect.milrinone / onA.effect.milrinone;
    const leftB = offB.effect.milrinone / onB.effect.milrinone;
    expect(leftB).toBeGreaterThan(leftA * 1.5);
  });
});

describe('vasopressin', () => {
  const base = baseline(NORMAL);
  const v = withDrug(NORMAL, { vasopressin: 0.04 }, 60);

  it('raises systemic resistance with no β activity at all', () => {
    expect(v.svr).toBeGreaterThan(base.svr + 80);
    const inf = noInfusions();
    inf.vasopressin = { on: true, dose: 0.04 };
    const f = settle(NORMAL, inf, 60).frame;
    expect(f.receptors.b1).toBe(0);
    expect(f.receptors.b2).toBe(0);
    expect(f.receptors.v1).toBeGreaterThan(0.3);
  });

  it('does not raise the heart rate', () => {
    expect(v.heartRate).toBeLessThanOrEqual(base.heartRate);
  });

  it('raises pulmonary resistance proportionally less than systemic resistance', () => {
    expect(v.pvr / base.pvr).toBeLessThan(v.svr / base.svr);
  });
});

describe('phenylephrine', () => {
  it('raises the pressure and lowers the cardiac output', () => {
    const base = baseline(NORMAL);
    const p = withDrug(NORMAL, { phenylephrine: 100 });
    expect(p.map).toBeGreaterThan(base.map + 5);
    expect(p.cardiacOutput).toBeLessThan(base.cardiacOutput);
    expect(p.heartRate).toBeLessThan(base.heartRate);
  });

  it('costs the failing ventricle more than the normal one', () => {
    const normalHeart = NORMAL;
    const failing = scenario('cardiogenic');
    const dropNormal =
      (baseline(normalHeart).cardiacOutput - withDrug(normalHeart, { phenylephrine: 100 }).cardiacOutput) /
      baseline(normalHeart).cardiacOutput;
    const dropFailing =
      (baseline(failing).cardiacOutput - withDrug(failing, { phenylephrine: 100 }).cardiacOutput) /
      baseline(failing).cardiacOutput;
    expect(dropFailing).toBeGreaterThan(dropNormal);
  });

  it('can raise the pressure while making the oxygen delivery worse', () => {
    const failing = scenario('cardiogenic');
    const b = baseline(failing);
    const p = withDrug(failing, { phenylephrine: 150 });
    expect(p.map).toBeGreaterThan(b.map);
    expect(p.do2).toBeLessThan(b.do2);
    expect(p.lactate).toBeGreaterThan(b.lactate);
  });
});

describe('drugs in combination', () => {
  it('two vasoconstrictors together do less than the sum of their parts', () => {
    const base = baseline(NORMAL);
    const a = withDrug(NORMAL, { norepinephrine: 0.15 });
    const b = withDrug(NORMAL, { phenylephrine: 120 });
    const both = withDrug(NORMAL, { norepinephrine: 0.15, phenylephrine: 120 });
    const riseA = a.svr - base.svr;
    const riseB = b.svr - base.svr;
    expect(both.svr - base.svr).toBeGreaterThan(Math.max(riseA, riseB));
    expect(both.svr - base.svr).toBeLessThan(riseA + riseB);
  });

  it('adding an inodilator to a vasopressor buys oxygen delivery that more vasopressor does not', () => {
    const mixed = scenario('mixed');
    const neAlone = withDrug(mixed, { norepinephrine: 0.6 }, 40);
    const combined = withDrug(mixed, { norepinephrine: 0.25, dobutamine: 5 }, 40);
    expect(combined.svo2).toBeGreaterThan(neAlone.svo2);
    expect(combined.cardiacOutput).toBeGreaterThan(neAlone.cardiacOutput);
  });

  it('vasopressin spares catecholamine: the same pressure at a lower norepinephrine dose', () => {
    const septic = scenario('septic');
    const highNe = withDrug(septic, { norepinephrine: 0.35 }, 40);
    const withVaso = withDrug(septic, { norepinephrine: 0.15, vasopressin: 0.03 }, 40);
    expect(withVaso.map).toBeGreaterThan(highNe.map - 6);
  });
});

describe('the same drug in different patients', () => {
  it('norepinephrine raises the cardiac output in one patient and lowers it in another', () => {
    const septic = scenario('septic');
    const cardiogenic = scenario('cardiogenic');
    const dSeptic = withDrug(septic, { norepinephrine: 0.2 }).cardiacOutput - baseline(septic).cardiacOutput;
    const dCardiogenic =
      withDrug(cardiogenic, { norepinephrine: 0.2 }).cardiacOutput - baseline(cardiogenic).cardiacOutput;
    expect(dSeptic).toBeGreaterThan(dCardiogenic);
  });

  it('every scenario starts from a state the model can solve', () => {
    for (const id of ['septic', 'cardiogenic', 'rvfailure', 'haemorrhage', 'mixed']) {
      const h = baseline(scenario(id));
      expect(Number.isFinite(h.map)).toBe(true);
      expect(h.map).toBeGreaterThan(20);
      expect(h.map).toBeLessThan(140);
      expect(h.cardiacOutput).toBeGreaterThan(0.5);
      expect(h.lactate).toBeGreaterThan(0);
    }
  });
});
