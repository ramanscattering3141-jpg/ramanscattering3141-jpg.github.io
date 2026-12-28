// Reading damaged print (scans, bad text layers): compare what is on the page with every legal move.
import { K, LETTERS, isLegal, legal, name, type Mv, type Pos } from './board';
import type { Glyphs } from './notation';

const GROUPS = ['c¢eoC(', 'fE£tF', 'g9q8&', 'b6hD', 'da4D', '1lIi|!tTfr', '5Ss3$b', '83B&S', '2zZ', '4AdaH', '6Gb5&', '7T1?', '0OoQ', 'NXWHM', 'B8RD', 'QO0G', 'KXHRE', 'xX*%×', 'ce', 'hbn', 'RHE', '-—–~'];
const near = new Set<string>();
for (const g of GROUPS) for (const a of g) for (const b of g) near.add(a + b);

function cost(s: string, t: string, piece: number, learned: number): number {
  const n = s.length, m = t.length;
  let prev = new Float32Array(m + 1), cur = new Float32Array(m + 1);
  for (let j = 1; j <= m; j++) prev[j] = prev[j - 1] + (t[j - 1] === 'x' ? 0.4 : 0.95);
  for (let i = 1; i <= n; i++) {
    cur[0] = i * 0.65;
    for (let j = 1; j <= m; j++) {
      const a = s[i - 1], b = t[j - 1];
      let sub = a === b ? 0 : near.has(a + b) ? 0.35 : 1;
      // Figurines come out of OCR as arbitrary marks.
      if (j === 1 && piece > 1 && sub) sub = learned ? (learned === piece ? 0.05 : 0.8) : Math.min(sub, /[a-h1-8]/.test(a) ? 0.6 : /[KQRBN]/.test(a) ? 0.8 : 0.5);
      cur[j] = Math.min(prev[j - 1] + sub, prev[j] + 0.65, cur[j - 1] + (b === 'x' ? 0.4 : 0.95));
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m];
}

export interface Fuzzy { mv: Mv; cost: number }
type Cand = { mv: Mv; s: string[]; type: number };
const cache = new WeakMap<Pos, Cand[]>();
const F = 'abcdefgh', RK = '87654321';

/** Every pseudo-legal move with the ways it could be printed. King safety is tested later, on the few that match. */
function candidates(pos: Pos): Cand[] {
  let all = cache.get(pos);
  if (all) return all;
  const ms = legal(pos, 0, -1, true), twins = new Map<number, number>();
  for (const m of ms) if (m.piece > 1 && !m.castle) twins.set(m.piece * 64 + m.to, (twins.get(m.piece * 64 + m.to) ?? 0) + 1);
  all = ms.map((mv) => {
    if (mv.castle) return { mv, s: [mv.castle === 1 ? '0-0' : '0-0-0'], type: 0 };
    const to = name(mv.to), from = name(mv.from), x = mv.capture ? 'x' : '';
    if (mv.piece === 1) return { mv, s: [(x ? `${from[0]}x` : '') + to + (mv.promo ? LETTERS[mv.promo] : '')], type: 1 };
    const L = LETTERS[mv.piece], s = [`${L}${x}${to}`];
    if (twins.get(mv.piece * 64 + mv.to)! > 1) s.push(`${L}${from[0]}${x}${to}`, `${L}${from[1]}${x}${to}`);
    return { mv, s, type: mv.piece };
  });
  cache.set(pos, all);
  return all;
}

export function fuzzyReadings(pos: Pos, chunk: string, g: Glyphs, limit = 5): Fuzzy[] {
  const s = chunk.replace(/[—–]/g, '-').replace(/O(?=-)|(?<=-)O/g, '0'), learned = g.learned.get(s[0]) ?? 0;
  // Files and ranks that could be in the chunk at all.
  let files = 0, ranks = 0;
  for (const c of s) for (let i = 0; i < 8; i++) { if (c === F[i] || near.has(c + F[i])) files |= 1 << i; if (c === RK[i] || near.has(c + RK[i])) ranks |= 1 << i; }
  const out: Fuzzy[] = [];
  for (const c of candidates(pos)) {
    if (c.type && (!(files & (1 << (c.mv.to & 7))) || !(ranks & (1 << (c.mv.to >> 3))))) continue;
    let k = 9;
    for (const t of c.s) if (Math.abs(t.length - s.length) <= 2) k = Math.min(k, cost(s, t, c.type, learned));
    if (k <= (c.s[0].length <= 2 ? 0.75 : c.type === K ? 1.05 : 1.2)) out.push({ mv: c.mv, cost: k });
  }
  out.sort((a, b) => a.cost - b.cost);
  const ok: Fuzzy[] = [];
  for (const x of out) { if (isLegal(pos, x.mv)) ok.push(x); if (ok.length >= limit) break; }
  return ok;
}
