// Small chess rules engine. A 300-page book needs hundreds of thousands of legality checks (every
// printed move, plus look-ahead to settle unclear ones), so positions are plain arrays, not objects
// that build SAN and FEN strings for each move. Squares: 0 = a8 … 63 = h1.

export type PieceType = 1 | 2 | 3 | 4 | 5 | 6; // pawn knight bishop rook queen king; negative = black
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export const LETTERS = ' PNBRQK';

export interface Pos { b: Int8Array; white: boolean; castle: number; ep: number; half: number; full: number }
export interface Mv { from: number; to: number; piece: number; promo: number; capture: boolean; castle: 0 | 1 | 2 }

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function fromFen(fen: string): Pos {
  const [rows, t = 'w', c = '-', ep = '-', h = '0', f = '1'] = fen.trim().split(/\s+/);
  const b = new Int8Array(64);
  let i = 0;
  for (const ch of rows) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') { i += +ch; continue; }
    const p = LETTERS.indexOf(ch.toUpperCase());
    b[i++] = ch === ch.toUpperCase() ? p : -p;
  }
  let castle = 0;
  'KQkq'.split('').forEach((x, k) => { if (c.includes(x)) castle |= 1 << k; });
  return { b, white: t === 'w', castle, ep: ep === '-' ? -1 : sq(ep), half: +h, full: +f };
}

export function placement(b: Int8Array): string {
  let s = '';
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let f = 0; f < 8; f++) {
      const p = b[r * 8 + f];
      if (!p) { e++; continue; }
      if (e) { s += e; e = 0; }
      s += p > 0 ? LETTERS[p] : LETTERS[-p].toLowerCase();
    }
    if (e) s += e;
    if (r < 7) s += '/';
  }
  return s;
}

export function toFen(p: Pos): string {
  const c = 'KQkq'.split('').filter((_, k) => p.castle & (1 << k)).join('') || '-';
  return `${placement(p.b)} ${p.white ? 'w' : 'b'} ${c} ${p.ep < 0 ? '-' : name(p.ep)} ${p.half} ${p.full}`;
}

export const sq = (s: string) => (8 - +s[1]) * 8 + s.charCodeAt(0) - 97;
export const name = (i: number) => String.fromCharCode(97 + (i & 7)) + (8 - (i >> 3));

const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const ALL = [...DIAG, ...ORTH];
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];

function attacked(b: Int8Array, s: number, byWhite: boolean): boolean {
  const r = s >> 3, f = s & 7, sg = byWhite ? 1 : -1;
  const at = (rr: number, ff: number) => (rr < 0 || rr > 7 || ff < 0 || ff > 7 ? 0 : b[rr * 8 + ff] * sg);
  const pr = byWhite ? r + 1 : r - 1;
  if (at(pr, f - 1) === P || at(pr, f + 1) === P) return true;
  for (const [a, c] of KN) if (at(r + a, f + c) === N) return true;
  for (const [a, c] of ALL) if (at(r + a, f + c) === K) return true;
  for (const [dirs, x] of [[DIAG, B], [ORTH, R]] as Array<[number[][], number]>) {
    for (const [a, c] of dirs) {
      let rr = r + a, ff = f + c;
      while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
        const p = b[rr * 8 + ff] * sg;
        if (p) { if (p === x || p === Q) return true; break; }
        rr += a; ff += c;
      }
    }
  }
  return false;
}

export function inCheck(p: Pos, white = p.white): boolean {
  const k = p.b.indexOf(white ? K : -K);
  return k >= 0 && attacked(p.b, k, !white);
}

export function play(p: Pos, m: Mv): Pos {
  const b = p.b.slice(), sg = p.white ? 1 : -1;
  b[m.to] = m.promo ? m.promo * sg : b[m.from];
  b[m.from] = 0;
  if (m.piece === P && m.to === p.ep) b[m.to + (p.white ? 8 : -8)] = 0;
  if (m.castle) {
    const r0 = p.white ? 56 : 0;
    if (m.castle === 1) { b[r0 + 7] = 0; b[r0 + 5] = R * sg; } else { b[r0] = 0; b[r0 + 3] = R * sg; }
  }
  let c = p.castle;
  if (c) for (const s of [m.from, m.to]) {
    if (s === 60) c &= ~3; else if (s === 4) c &= ~12;
    else if (s === 63) c &= ~1; else if (s === 56) c &= ~2; else if (s === 7) c &= ~4; else if (s === 0) c &= ~8;
  }
  let ep = -1;
  if (m.piece === P && Math.abs(m.to - m.from) === 16) {
    // Only recorded when an enemy pawn stands ready to take, so equal positions compare equal.
    const f = m.to & 7;
    if ((f > 0 && b[m.to - 1] === -sg) || (f < 7 && b[m.to + 1] === -sg)) ep = (m.from + m.to) / 2;
  }
  return { b, white: !p.white, castle: c, ep, half: m.piece === P || m.capture ? 0 : p.half + 1, full: p.full + (p.white ? 0 : 1) };
}

export const isLegal = (p: Pos, m: Mv) => !inCheck(play(p, m), p.white);

/** Legal moves; `piece` / `to` narrow the search when they are known; `unchecked` leaves out the king-safety test. */
export function legal(p: Pos, piece = 0, to = -1, unchecked = false): Mv[] {
  const out: Mv[] = [], b = p.b, sg = p.white ? 1 : -1;
  const add = (from: number, t: number, pc: number, promo = 0, castle: 0 | 1 | 2 = 0) => {
    if (to >= 0 && t !== to) return;
    const m: Mv = { from, to: t, piece: pc, promo, castle, capture: b[t] !== 0 || (pc === P && t === p.ep) };
    if (unchecked || isLegal(p, m)) out.push(m);
  };
  for (let s = 0; s < 64; s++) {
    const pc = b[s] * sg;
    if (pc <= 0 || (piece && pc !== piece)) continue;
    const r = s >> 3, f = s & 7;
    if (pc === P) {
      const d = p.white ? -1 : 1, last = p.white ? 0 : 7, home = p.white ? 6 : 1;
      const push = (t: number) => { if ((t >> 3) === last) for (const x of [Q, R, B, N]) add(s, t, P, x); else add(s, t, P); };
      if (r === last) continue;
      const one = s + d * 8;
      if (!b[one]) { push(one); if (r === home && !b[one + d * 8]) push(one + d * 8); }
      for (const df of [-1, 1]) {
        if (f + df < 0 || f + df > 7) continue;
        const t = one + df;
        if (b[t] * sg < 0 || t === p.ep) push(t);
      }
    } else if (pc === N || pc === K) {
      for (const [a, c] of pc === N ? KN : ALL) {
        const rr = r + a, ff = f + c;
        if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
        if (b[rr * 8 + ff] * sg <= 0) add(s, rr * 8 + ff, pc);
      }
      if (pc === K && p.castle) {
        const h = p.white ? 60 : 4, ks = p.white ? 1 : 4, qs = p.white ? 2 : 8;
        if (s === h && !attacked(b, h, !p.white)) {
          if (p.castle & ks && !b[h + 1] && !b[h + 2] && b[h + 3] === R * sg && !attacked(b, h + 1, !p.white)) add(h, h + 2, K, 0, 1);
          if (p.castle & qs && !b[h - 1] && !b[h - 2] && !b[h - 3] && b[h - 4] === R * sg && !attacked(b, h - 1, !p.white)) add(h, h - 2, K, 0, 2);
        }
      }
    } else {
      for (const [a, c] of pc === B ? DIAG : pc === R ? ORTH : ALL) {
        let rr = r + a, ff = f + c;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
          const t = rr * 8 + ff, q = b[t] * sg;
          if (q <= 0) add(s, t, pc);
          if (q) break;
          rr += a; ff += c;
        }
      }
    }
  }
  return out;
}

export function san(p: Pos, m: Mv): string {
  let s: string;
  if (m.castle) s = m.castle === 1 ? 'O-O' : 'O-O-O';
  else if (m.piece === P) s = (m.capture ? `${name(m.from)[0]}x` : '') + name(m.to) + (m.promo ? `=${LETTERS[m.promo]}` : '');
  else {
    const others = legal(p, m.piece, m.to).filter((o) => o.from !== m.from);
    let d = '';
    if (others.length) {
      const sameFile = others.some((o) => (o.from & 7) === (m.from & 7)), sameRank = others.some((o) => o.from >> 3 === m.from >> 3);
      d = !sameFile ? name(m.from)[0] : !sameRank ? name(m.from)[1] : name(m.from);
    }
    s = LETTERS[m.piece] + d + (m.capture ? 'x' : '') + name(m.to);
  }
  const n = play(p, m);
  if (inCheck(n)) s += legal(n).length ? '+' : '#';
  return s;
}

/** Could this be a position from a game? Used to accept or reject a decoded diagram. */
export function plausible(b: Int8Array): boolean {
  let wk = 0, bk = 0, wp = 0, bp = 0, w = 0, bl = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p === K) wk++; if (p === -K) bk++;
    if (Math.abs(p) === P) { if (i < 8 || i > 55) return false; if (p > 0) wp++; else bp++; }
    if (p > 0) w++; if (p < 0) bl++;
  }
  return wk === 1 && bk === 1 && wp <= 8 && bp <= 8 && w <= 16 && bl <= 16;
}
