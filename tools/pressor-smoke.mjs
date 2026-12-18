// Headless smoke test for PressorLab: visits every route, at desktop and phone width, with the
// simulation clock running. Fails on any console error or page error, a missing <h1>, horizontal
// overflow at phone width, camelCase SVG attributes (Preact without compat writes them literally, so
// the browser ignores them), internal links to routes that do not exist, and any NaN rendered into
// the monitor.
// Usage: node tools/pressor-smoke.mjs            (runs a dev server)
//        node tools/pressor-smoke.mjs dist       (previews a built site)
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer, preview } from 'vite';

const root = resolve(import.meta.dirname, '..');
const dist = process.argv[2] ? resolve(process.argv[2]) : null;

const routes = ['/', '/physiology', '/scenarios', '/compare', '/evidence', '/model', '/about'];
const states = [
  ...routes,
  '/scenarios?case=septic',
  '/scenarios?case=cardiogenic',
  '/scenarios?case=rvfailure',
  '/scenarios?case=haemorrhage',
  '/scenarios?case=mixed',
  '/evidence?drug=norepinephrine',
  '/evidence?drug=vasopressin',
  '/evidence?drug=milrinone',
  '/evidence?drug=phenylephrine',
  '/evidence?drug=dobutamine',
  '/evidence?drug=epinephrine',
];
const known = new Set(routes);

const CAMEL_OK = ['viewBox', 'preserveAspectRatio', 'markerWidth', 'markerHeight', 'markerUnits', 'refX', 'refY', 'gradientUnits', 'gradientTransform', 'patternUnits', 'stdDeviation', 'clipPathUnits', 'textLength', 'lengthAdjust', 'startOffset', 'pathLength', 'attributeName', 'repeatCount', 'keyTimes', 'calcMode'];

const port = 4179;
const server = dist
  ? await preview({ build: { outDir: dist }, preview: { port, strictPort: true }, logLevel: 'silent' })
  : await createServer({ root, server: { port, strictPort: true }, logLevel: 'silent' });
if (!dist) await server.listen();
const base = `http://localhost:${port}/pressor/`;

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium
  .launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args })
  .catch(() => chromium.launch({ args }));

let failures = 0;
let visited = 0;
for (const [w, h, label] of [
  [1400, 1000, 'desktop'],
  [390, 844, 'mobile'],
]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const s of states) {
    errors.length = 0;
    await page.goto(`${base}#${s}`);
    await page.waitForFunction(() => !!document.querySelector('h1'), null, { timeout: 15000 }).catch(() => {});
    // Let the clock run so the trends and the waveform fill in.
    await page.waitForTimeout(700);
    visited++;
    const r = await page.evaluate((ok) => {
      const allowed = new Set(ok);
      const camel = new Set();
      for (const el of document.querySelectorAll('svg, svg *'))
        for (const a of el.getAttributeNames()) if (/[A-Z]/.test(a) && !allowed.has(a)) camel.add(`${el.tagName}[${a}]`);
      const text = document.body.innerText;
      return {
        h1: document.querySelector('h1')?.textContent ?? null,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        camel: [...camel],
        nan: /\bNaN\b|\bInfinity\b|undefined /.test(text),
        links: [...document.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href')),
      };
    }, CAMEL_OK);
    const dead = [...new Set(r.links.filter((l) => !known.has(l.slice(1).split('?')[0])))];
    const bad = errors.length || !r.h1 || (label === 'mobile' && r.overflow > 1) || r.camel.length || dead.length || r.nan;
    if (bad) {
      failures++;
      console.log(`✗ [${label}] #${s}`, { errors: [...errors], h1: r.h1, overflow: r.overflow, camel: r.camel, dead, nan: r.nan });
    }
  }
  await page.close();
}

// One interaction pass: load a scenario, start noradrenaline, change the concentration, read the dose.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}#/scenarios?case=septic`);
  await page.getByRole('button', { name: /Load this patient/ }).click();
  await page.waitForTimeout(400);
  const pump = page.locator('.pump', { hasText: 'Norepinephrine' }).first();
  await pump.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(1200);
  const doseBefore = await pump.locator('.dose-readout').innerText();
  // Same delivered dose, different bag: the rate must change and the dose must not.
  await pump.locator('select').selectOption({ index: 1 });
  await page.waitForTimeout(300);
  const doseAfter = await pump.locator('.dose-readout').innerText();
  const map = await page.locator('.vital', { hasText: 'MAP' }).locator('.value').innerText();
  const mech = await page.locator('.mech').innerText();
  const ok =
    doseBefore.split(' ')[0] === doseAfter.split(' ')[0] &&
    Number.parseFloat(map) > 0 &&
    /receptor/i.test(mech) &&
    errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [interaction]', { doseBefore, doseAfter, map, errors, mechLength: mech.length });
  } else {
    console.log(`✓ [interaction] septic shock, noradrenaline running, dose ${doseAfter.trim()}, MAP ${map}`);
  }
  await page.close();
}

await browser.close();
await server.close();
console.log(failures ? `${failures} failure(s) in ${visited} page visits` : `All ${visited} page visits OK`);
process.exit(failures ? 1 : 0);
