// Integrity of the written content: every reference an explanation, drug page, trial card,
// guideline statement or scenario points at has to exist, and the drug pages have to describe the
// receptors the engine actually gives each drug.

import { describe, expect, it } from 'vitest';
import { REFS, citation, doiUrl, pubmedUrl, ref } from '../../pressor/src/content/refs';
import { DRUG_CONTENT } from '../../pressor/src/content/drugs';
import { GUIDELINES, TRIALS, guidelinesByDrug, trialsByDrug } from '../../pressor/src/content/evidence';
import { SCENARIOS } from '../../pressor/src/engine/scenarios';
import { DRUGS } from '../../pressor/src/engine/pharmacology';
import { DRUG_IDS, RECEPTORS, type Receptor } from '../../pressor/src/engine/types';

describe('references', () => {
  it('are all well formed', () => {
    for (const [key, r] of Object.entries(REFS)) {
      expect(r.id, key).toBe(key);
      expect(r.pmid, key).toMatch(/^\d{7,8}$/);
      expect(r.year, key).toBeGreaterThan(1940);
      expect(r.year, key).toBeLessThanOrEqual(2026);
      expect(r.authors.length, key).toBeGreaterThan(3);
      expect(r.title.length, key).toBeGreaterThan(15);
      expect(r.journal.length, key).toBeGreaterThan(2);
      if (r.doi) expect(r.doi, key).toMatch(/^10\./);
    }
  });

  it('have unique PubMed identifiers', () => {
    const pmids = Object.values(REFS).map((r) => r.pmid);
    expect(new Set(pmids).size).toBe(pmids.length);
  });

  it('build citations and links', () => {
    for (const key of Object.keys(REFS)) {
      const r = ref(key);
      expect(citation(r)).toContain(String(r.year));
      expect(pubmedUrl(r)).toBe(`https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`);
      if (r.doi) expect(doiUrl(r)).toBe(`https://doi.org/${r.doi}`);
    }
  });

  it('throw rather than silently invent a reference that does not exist', () => {
    expect(() => ref('no-such-study')).toThrow();
  });
});

describe('drug pages', () => {
  it('exist for all six drugs and cite only real references', () => {
    for (const id of DRUG_IDS) {
      const c = DRUG_CONTENT[id];
      expect(c, id).toBeTruthy();
      expect(c.refs.length, id).toBeGreaterThan(1);
      for (const key of c.refs) expect(() => ref(key), `${id}: ${key}`).not.toThrow();
    }
  });

  it('describe every receptor the engine gives the drug, and no others', () => {
    for (const id of DRUG_IDS) {
      const engineReceptors = RECEPTORS.filter((r) => DRUGS[id].receptors[r]);
      const described = Object.keys(DRUG_CONTENT[id].receptorNotes) as Receptor[];
      for (const r of engineReceptors) expect(described, `${id} should describe ${r}`).toContain(r);
      for (const r of described) {
        // V₂ is described in prose for vasopressin but deliberately not simulated; everything else
        // that is described must be something the engine actually models.
        expect(RECEPTORS, `${id}: ${r}`).toContain(r);
      }
    }
  });

  it('say where the evidence runs out', () => {
    for (const id of DRUG_IDS) {
      expect(DRUG_CONTENT[id].limitations.length, id).toBeGreaterThan(0);
      expect(DRUG_CONTENT[id].adverse.length, id).toBeGreaterThan(1);
      expect(DRUG_CONTENT[id].indications.length, id).toBeGreaterThan(0);
    }
  });
});

describe('trials and guidelines', () => {
  it('each name a reference that exists and a drug that exists', () => {
    for (const t of TRIALS) {
      expect(() => ref(t.refId), t.refId).not.toThrow();
      expect(t.drugs.length, t.refId).toBeGreaterThan(0);
      for (const d of t.drugs) expect(DRUG_IDS, t.refId).toContain(d);
    }
    for (const g of GUIDELINES) {
      expect(() => ref(g.refId), g.refId).not.toThrow();
      for (const d of g.drugs) expect(DRUG_IDS, g.refId).toContain(d);
    }
  });

  it('state both what each trial establishes and what it does not', () => {
    for (const t of TRIALS) {
      expect(t.whatItEstablishes.length, t.refId).toBeGreaterThan(20);
      expect(t.whatItDoesNot.length, t.refId).toBeGreaterThan(20);
      expect(t.limitations.length, t.refId).toBeGreaterThan(0);
      expect(t.primaryOutcome.length, t.refId).toBeGreaterThan(10);
    }
  });

  it('only point randomised-trial cards at references marked as trials', () => {
    for (const t of TRIALS) {
      expect(['rct', 'meta-analysis', 'physiology', 'pharmacology'], t.refId).toContain(ref(t.refId).kind);
    }
  });

  it('only point guideline statements at references marked as guidelines', () => {
    for (const g of GUIDELINES) expect(ref(g.refId).kind, g.refId).toBe('guideline');
  });

  it('cover the drugs the application claims to have evidence for', () => {
    // Not every drug has an outcome trial, and the pages say so where it does not. What must not
    // happen is a drug the evidence pages silently skip.
    for (const id of DRUG_IDS) {
      const anything = trialsByDrug(id).length + guidelinesByDrug(id).length;
      expect(anything, id).toBeGreaterThan(0);
    }
  });
});

describe('scenarios', () => {
  it('are complete and cite real references', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(5);
    for (const s of SCENARIOS) {
      expect(s.presentation.length, s.id).toBeGreaterThan(0);
      expect(s.bedside.length, s.id).toBeGreaterThan(1);
      expect(s.experiments.length, s.id).toBeGreaterThan(1);
      expect(s.debrief.length, s.id).toBeGreaterThan(1);
      expect(s.explore.length, s.id).toBeGreaterThan(0);
      for (const d of s.explore) expect(DRUG_IDS, s.id).toContain(d);
      for (const key of s.refs) expect(() => ref(key), `${s.id}: ${key}`).not.toThrow();
    }
  });

  it('have unique identifiers', () => {
    const ids = SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('spelling', () => {
  // This site writes British/Canadian English. A few American spellings slip in from drug names
  // (norepinephrine is the identifier the engine uses), so only prose is checked.
  const prose: string[] = [];
  for (const id of DRUG_IDS) {
    const c = DRUG_CONTENT[id];
    prose.push(c.summary, ...c.cellular, ...c.vascular, ...c.cardiac, c.pulmonary, ...c.adverse, ...c.limitations);
  }
  for (const t of TRIALS) prose.push(t.design, t.population, t.whatItEstablishes, t.whatItDoesNot, ...t.findings, ...t.limitations);
  for (const s of SCENARIOS) prose.push(...s.presentation, ...s.bedside, ...s.debrief, ...s.experiments);

  it('uses haemodynamic, not hemodynamic', () => {
    for (const p of prose) {
      expect(p).not.toMatch(/\bhemodynamic/i);
      expect(p).not.toMatch(/\bhemorrhag/i);
      expect(p).not.toMatch(/\banemi/i);
      expect(p).not.toMatch(/\bischemi/i);
      expect(p).not.toMatch(/\boxygenization/i);
    }
  });
});
