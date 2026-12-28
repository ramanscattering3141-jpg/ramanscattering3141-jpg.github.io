// Printed move -> legal moves it can mean. Nothing here guesses: every function returns all legal
// readings and the parser decides between them by what the following moves allow.
import { fuzzyReadings } from './fuzzy';
import { B, K, LETTERS, N, P, Q, R, legal, sq, type Mv, type Pos } from './board';

/** A move as printed. `glyph` is whatever stands where a piece letter would: "N", "♘", "¤", "tt:J", "S". */
export interface Printed {
  raw: string;
  castle?: 1 | 2;
  glyph?: string;
  fromFile?: string; fromRank?: string;
  to?: string;
  promo?: string;
  capture?: boolean;
  /** Damaged print: compared with every legal move instead of being parsed. */
  fuzzy?: string;
  desc?: { piece: string; from?: string; target: string; capture: boolean; promo?: string; check: boolean };
}

const UNI: Record<string, number> = { '♔': K, '♕': Q, '♖': R, '♗': B, '♘': N, '♙': P, '♚': K, '♛': Q, '♜': R, '♝': B, '♞': N, '♟': P };
// Encoding shared by the Informator / "SP Fig" / ChessBase figurine families.
const FIG: Record<string, number> = { '¢': K, '£': Q, '¦': R, '¥': B, '¤': N, '§': P };

export const LANGS: Record<string, string> = { // K Q R B N, in that order
  english: 'KQRBN', german: 'KDTLS', dutch: 'KDTLP', french: 'RDTFC', spanish: 'RDTAC', italian: 'RDTAC',
  polish: 'KHWGS', czech: 'KDVSJ', hungarian: 'KVBFH', swedish: 'KDTLS', danish: 'KDTLS', portuguese: 'RDTBC', romanian: 'RDTNC',
};

/** What each printed piece mark means in this book. Starts with the known ones and learns the rest. */
export class Glyphs {
  readonly votes = new Map<string, number[]>();
  learned = new Map<string, number>();
  constructor(readonly lang = 'english') {}
  get(g: string): number {
    const c = g.replace(/\uFE0E|\uFE0F/g, '');
    return UNI[c] ?? FIG[c] ?? (c.length === 1 ? [K, Q, R, B, N][LANGS[this.lang].indexOf(c)] : undefined) ?? this.learned.get(c) ?? (c.length === 1 ? [K, Q, R, B, N]['KQRBN'.indexOf(c)] : undefined) ?? 0;
  }
  vote(g: string, piece: number, w: number) {
    let v = this.votes.get(g);
    if (!v) this.votes.set(g, v = [0, 0, 0, 0, 0, 0, 0]);
    v[piece] += w;
  }
  /** Adopt readings with clear support. */
  learn() {
    for (const [g, v] of this.votes) {
      const total = v.reduce((a, b) => a + b, 0), best = v.indexOf(Math.max(...v));
      if (v[best] >= 2 && v[best] / total >= 0.75) this.learned.set(g, best);
    }
  }
}

/** Pick the piece-letter language from how often each letter is printed in front of a square. */
export function detectLang(counts: Map<string, number>): string {
  let best = 'english', bs = -Infinity;
  for (const [l, set] of Object.entries(LANGS)) {
    let s = 0;
    for (const [c, n] of counts) if (/^[A-Z]$/.test(c)) s += set.includes(c) ? n : -n;
    if (s > bs) { bs = s; best = l; }
  }
  return best;
}

export function readings(pos: Pos, m: Printed, g: Glyphs): Mv[] {
  if (m.fuzzy) return fuzzyReadings(pos, m.fuzzy, g).map((x) => x.mv);
  if (m.desc) return descriptive(pos, m.desc);
  if (m.castle) return legal(pos, K).filter((x) => x.castle === m.castle);
  const to = sq(m.to!);
  let piece = P;
  if (m.glyph) piece = g.get(m.glyph);
  let c = legal(pos, piece, to);
  if (!piece) c = c.filter((x) => x.piece !== P);
  c = c.filter((x) => !x.castle);
  if (m.fromFile) c = c.filter((x) => (x.from & 7) === m.fromFile!.charCodeAt(0) - 97);
  if (m.fromRank) c = c.filter((x) => 8 - (x.from >> 3) === +m.fromRank!);
  if (piece === P && !m.fromFile) {
    const straight = c.filter((x) => !x.capture);
    if (!m.capture) c = straight;
  }
  if (c.some((x) => x.promo)) {
    const want = m.promo ? g.get(m.promo) : Q;
    if (want) c = c.filter((x) => x.promo === want);
  }
  // A printed capture that captures nothing is a misprint or a misread square.
  if (m.capture && c.some((x) => x.capture)) c = c.filter((x) => x.capture);
  return c;
}

// ---------- English descriptive notation (P-K4, KtxP, R(Q1)-Q2) ----------
const FILES: Record<string, number[]> = {
  QR: [0], QKT: [1], QN: [1], QB: [2], Q: [3], K: [4], KB: [5], KKT: [6], KN: [6], KR: [7], R: [0, 7], KT: [1, 6], N: [1, 6], B: [2, 5],
};
const TYPE: Record<string, number> = { K, Q, R, B, N, KT: N, P };

function descSquares(t: string, white: boolean): number[] {
  const m = /^([A-Z]+)([1-8])$/.exec(t);
  if (!m || !FILES[m[1]]) return [];
  return FILES[m[1]].map((f) => (white ? 8 - +m[2] : +m[2] - 1) * 8 + f);
}

function descriptive(pos: Pos, d: NonNullable<Printed['desc']>): Mv[] {
  const m = /^(QR|KR|QKT|KKT|QN|KN|QB|KB)?(KT|[KQRBN])?(P)?$/.exec(d.piece);
  let type = TYPE[d.piece], wing: string | undefined;
  if (!type) {
    if (/P$/.test(d.piece)) { type = P; wing = d.piece.slice(0, -1); }
    else if (m && m[1]) { type = TYPE[m[1].slice(1)]; wing = undefined; if (!type) return []; }
    else return [];
  }
  let c = legal(pos, type).filter((x) => !x.castle);
  if (type === P && wing && FILES[wing]) c = c.filter((x) => FILES[wing!].includes(x.from & 7));
  if (d.from) { const s = descSquares(d.from, pos.white); if (s.length) c = c.filter((x) => s.includes(x.from)); }
  if (d.capture) {
    c = c.filter((x) => x.capture);
    const at = /@(.+)$/.exec(d.target)?.[1];
    const t = d.target.replace(/@.*$/, '');
    let vt = TYPE[t], vw: string | undefined;
    if (!vt && /P$/.test(t)) { vt = P; vw = t.slice(0, -1); }
    if (!vt && t.length > 1) vt = TYPE[t.slice(1)];
    if (!vt) return [];
    c = c.filter((x) => (Math.abs(pos.b[x.to]) || P) === vt);
    if (vw && FILES[vw]) c = c.filter((x) => FILES[vw!].includes(x.to & 7));
    if (at) { const s = descSquares(at, pos.white); c = c.filter((x) => s.includes(x.to)); }
  } else {
    const s = descSquares(d.target, pos.white);
    c = c.filter((x) => !x.capture && s.includes(x.to));
  }
  if (c.some((x) => x.promo)) { const w = d.promo ? TYPE[d.promo] : Q; c = c.filter((x) => x.promo === w); }
  return c;
}

// ---------- repairing damaged print ----------
const SWAP: Record<string, string> = { l: '1', I: '1', i: '1', '|': '1', S: '5', s: '5', B: '8', Z: '2', z: '2', O: '0', A: '4', '&': '8' };
export const fixDigit = (c: string) => SWAP[c] ?? c;

/** Legal moves one slip away from an illegal printed move (scanner or typesetting errors). */
export function nearMisses(pos: Pos, m: Printed, g: Glyphs): Mv[] {
  if (m.desc || m.fuzzy || !m.to) return [];
  const piece = m.glyph ? g.get(m.glyph) : P;
  const lookalikeF: Record<string, string> = { a: 'e', b: 'h', c: 'e', d: 'a', e: 'c', f: 't', g: 'q', h: 'b' };
  const lookalikeR: Record<string, string> = { 1: '7', 2: '7', 3: '8', 4: '1', 5: '6', 6: '5', 7: '1', 8: '3' };
  return legal(pos).filter((x) => {
    if (x.castle || (x.promo && x.promo !== Q)) return false;
    const f = String.fromCharCode(97 + (x.to & 7)), r = String(8 - (x.to >> 3));
    const sameTo = f === m.to![0] && r === m.to![1];
    if (x.piece !== piece) return sameTo;                    // wrong or missing piece letter
    if (sameTo) return true;                                 // wrong disambiguation or missing x
    return (f === m.to![0] && lookalikeR[m.to![1]] === r) || (r === m.to![1] && lookalikeF[m.to![0]] === f);
  });
}

export { LETTERS };
