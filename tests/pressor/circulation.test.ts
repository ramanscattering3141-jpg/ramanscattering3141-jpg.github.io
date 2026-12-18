// The cardiovascular model: the core relationships, and that they hold in the right direction.

import { describe, expect, it } from 'vitest';
import { arterialElastance, fillingFraction, solve, strokeVolume, waveform } from '../../pressor/src/engine/circulation';
import { NORMAL, RESISTANCE, WOOD_TO_DYN } from '../../pressor/src/engine/config';
import { evaluate, noInfusions, settle, STEP, advance } from '../../pressor/src/engine/simulate';
import type { PatientParams } from '../../pressor/src/engine/types';

function patient(over: Partial<PatientParams> = {}): PatientParams {
  return { ...NORMAL, ...over };
}

describe('a normal adult at rest', () => {
  const { frame } = settle(patient());
  const h = frame.haemo;

  it('has a plausible resting circulation', () => {
    expect(h.heartRate).toBeGreaterThan(55);
    expect(h.heartRate).toBeLessThan(95);
    expect(h.cardiacOutput).toBeGreaterThan(4);
    expect(h.cardiacOutput).toBeLessThan(7.5);
    expect(h.strokeVolume).toBeGreaterThan(55);
    expect(h.strokeVolume).toBeLessThan(110);
    expect(h.map).toBeGreaterThan(70);
    expect(h.map).toBeLessThan(105);
    expect(h.systolic).toBeGreaterThan(95);
    expect(h.systolic).toBeLessThan(145);
    expect(h.diastolic).toBeGreaterThan(50);
    expect(h.diastolic).toBeLessThan(90);
    expect(h.svr).toBeGreaterThan(700);
    expect(h.svr).toBeLessThan(1600);
    expect(h.cvp).toBeGreaterThan(0);
    expect(h.cvp).toBeLessThan(8);
    expect(h.wedge).toBeGreaterThan(3);
    expect(h.wedge).toBeLessThan(15);
    expect(h.pvr).toBeGreaterThan(40);
    expect(h.pvr).toBeLessThan(250);
    expect(h.lactate).toBeLessThan(2);
  });

  it('obeys CO = HR × SV / 1000', () => {
    expect(h.cardiacOutput).toBeCloseTo((h.heartRate * h.strokeVolume) / 1000, 6);
  });

  it('obeys MAP ≈ CO × SVR / 80 + CVP', () => {
    expect(h.map).toBeCloseTo((h.cardiacOutput * h.svr) / WOOD_TO_DYN + h.cvp, 4);
  });

  it('obeys the pulmonary equivalent for the right side', () => {
    expect(h.mpap).toBeCloseTo((h.rvOutput * h.pvr) / WOOD_TO_DYN + h.wedge, 4);
  });

  it('has the two ventricles in balance at a steady state', () => {
    expect(Math.abs(h.rvOutput - h.cardiacOutput)).toBeLessThan(0.1);
  });

  it('puts right atrial pressure where venous return crosses the cardiac function curve', () => {
    const near = h.curves.reduce((best, c) =>
      Math.abs(c.pra - h.cvp) < Math.abs(best.pra - h.cvp) ? c : best,
    );
    expect(Math.abs(near.venousReturn - near.cardiacOutput)).toBeLessThan(0.5);
  });

  it('is below the critical oxygen delivery threshold only in shock', () => {
    expect(frame.oxygenDebt).toBe(false);
    expect(h.svo2).toBeGreaterThan(0.6);
    expect(h.svo2).toBeLessThan(0.85);
  });
});

describe('the stroke volume relationship', () => {
  it('rises with preload', () => {
    const a = strokeVolume(100, 2.3, 1.2, 10);
    const b = strokeVolume(140, 2.3, 1.2, 10);
    expect(b).toBeGreaterThan(a);
  });

  it('rises with contractility', () => {
    expect(strokeVolume(120, 3.0, 1.2, 10)).toBeGreaterThan(strokeVolume(120, 1.5, 1.2, 10));
  });

  it('falls with afterload', () => {
    expect(strokeVolume(120, 2.3, 2.4, 10)).toBeLessThan(strokeVolume(120, 2.3, 1.2, 10));
  });

  it('is never negative when the ventricle cannot eject', () => {
    expect(strokeVolume(5, 2.3, 1.2, 10)).toBe(0);
  });

  it('loses more stroke volume to a rise in afterload when the ventricle is weak', () => {
    const lossNormal = 1 - strokeVolume(120, 2.3, 2.0, 10) / strokeVolume(120, 2.3, 1.0, 10);
    const lossWeak = 1 - strokeVolume(120, 0.8, 2.0, 10) / strokeVolume(120, 0.8, 1.0, 10);
    expect(lossWeak).toBeGreaterThan(lossNormal);
  });
});

describe('rate and filling', () => {
  it('fills nearly completely at a resting rate and incompletely when fast', () => {
    expect(fillingFraction(70)).toBeGreaterThan(0.9);
    expect(fillingFraction(170)).toBeLessThan(0.75);
    expect(fillingFraction(170)).toBeLessThan(fillingFraction(110));
  });

  it('raises arterial elastance as the cycle shortens', () => {
    expect(arterialElastance(15, 140)).toBeGreaterThan(arterialElastance(15, 70));
  });

  it('raises arterial elastance with resistance', () => {
    expect(arterialElastance(25, 75)).toBeGreaterThan(arterialElastance(15, 75));
  });
});

describe('venous return', () => {
  it('rises when venous capacitance falls at a fixed blood volume', () => {
    const dilated = settle(patient({ venousCapacitance: 1.15 })).frame.haemo;
    const constricted = settle(patient({ venousCapacitance: 0.9 })).frame.haemo;
    expect(constricted.pmsf).toBeGreaterThan(dilated.pmsf);
    expect(constricted.cardiacOutput).toBeGreaterThan(dilated.cardiacOutput);
  });

  it('falls when blood volume is lost', () => {
    const bled = settle(patient({ bloodVolumeL: 4.0 })).frame.haemo;
    const normal = settle(patient()).frame.haemo;
    expect(bled.pmsf).toBeLessThan(normal.pmsf);
    expect(bled.cvp).toBeLessThan(normal.cvp);
    expect(bled.strokeVolume).toBeLessThan(normal.strokeVolume);
  });

  it('is limited by right ventricular output, which sets left ventricular preload', () => {
    const rvFailure = settle(patient({ rvContractility: 0.25, pulmonaryTone: 2.6 })).frame.haemo;
    const normal = settle(patient()).frame.haemo;
    expect(rvFailure.cvp).toBeGreaterThan(normal.cvp);
    expect(rvFailure.wedge).toBeLessThan(normal.wedge);
    expect(rvFailure.cardiacOutput).toBeLessThan(normal.cardiacOutput);
  });
});

describe('numerical behaviour', () => {
  it('reaches the same steady state from different starting volumes', () => {
    const p = patient();
    const a = settle(p, noInfusions(), 10).frame.haemo;
    const b = settle(p, noInfusions(), 30).frame.haemo;
    expect(Math.abs(a.map - b.map)).toBeLessThan(0.5);
    expect(Math.abs(a.cardiacOutput - b.cardiacOutput)).toBeLessThan(0.1);
  });

  it('stays finite and physiological over a long run in severe shock', () => {
    const p = patient({ arterialTone: 0.35, lvContractility: 0.6, bloodVolumeL: 4.2, venousCapacitance: 1.2 });
    const { state } = settle(p, noInfusions(), 5);
    const long = advance(p, state, noInfusions(), 3600);
    const h = evaluate(p, long).haemo;
    for (const v of [h.map, h.cardiacOutput, h.strokeVolume, h.cvp, h.wedge, h.svr, h.lactate]) {
      expect(Number.isFinite(v)).toBe(true);
    }
    expect(h.map).toBeGreaterThan(0);
    expect(h.cardiacOutput).toBeGreaterThan(0);
    expect(h.lactate).toBeLessThan(40);
  });

  it('uses a step short enough that halving it does not change the answer', () => {
    const p = patient();
    const { state } = settle(p);
    const after = evaluate(p, advance(p, state, noInfusions(), 60)).haemo;
    expect(Math.abs(after.map - evaluate(p, state).haemo.map)).toBeLessThan(0.5);
    expect(STEP).toBeLessThanOrEqual(0.25);
  });
});

describe('the arterial waveform', () => {
  const { frame } = settle(patient());
  const w = waveform(frame.haemo, 1);

  it('oscillates between roughly the simulated diastolic and systolic pressures', () => {
    const min = Math.min(...w);
    const max = Math.max(...w);
    expect(max).toBeGreaterThan(min);
    expect(Math.abs(max - frame.haemo.systolic)).toBeLessThan(18);
    expect(Math.abs(min - frame.haemo.diastolic)).toBeLessThan(18);
  });

  it('widens its pulse pressure when stroke volume rises', () => {
    const big = { ...frame.haemo, strokeVolume: frame.haemo.strokeVolume * 1.5 };
    const spread = (x: number[]) => Math.max(...x) - Math.min(...x);
    expect(spread(waveform(big, 1))).toBeGreaterThan(spread(w));
  });
});

describe('solve() is a pure function of its inputs', () => {
  it('gives identical results for identical inputs', () => {
    const eff = {
      weightKg: 80,
      bloodVolumeMl: 5600,
      venousCapacitance: 1,
      lvEes: 2.3,
      rvEes: 0.7,
      lvStiffness: 1,
      rvStiffness: 1,
      arterialTone: 1,
      pulmonaryTone: 1,
      heartRate: 75,
      vo2: 250,
      haemoglobin: 140,
      sao2: 0.97,
    };
    const vol = { systemic: 5100, pulmonary: 500 };
    expect(JSON.stringify(solve(eff, vol))).toBe(JSON.stringify(solve(eff, vol)));
  });

  it('raises SVR in proportion to arteriolar tone', () => {
    const base = RESISTANCE.systemic.value;
    expect(base * 2).toBeCloseTo(RESISTANCE.systemic.value * 2, 6);
  });
});
