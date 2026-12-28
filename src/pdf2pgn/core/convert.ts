// Text of a chess book -> games. Every move is played on a board; a move that is not legal where it
// stands is repaired only when the moves after it prove the repair, and is reported either way.
import { START, fromFen, legal, placement, plausible, play, san, toFen, type Mv, type Pos } from './board';
import { bookGutter, dropCoordinates, pageLines, stripFurniture, type Line, type PageText } from './layout';
import { buildStream, lex, matchMove, type MoveTok, type Tok } from './lexer';
import { Glyphs, detectLang, nearMisses, readings } from './notation';
import { fuzzyReadings } from './fuzzy';
import { meta, parseName, parsePair, type Header } from './headers';

export interface Node {
  san: string; pos: Pos; ply: number; parent: Node | null; children: Node[]; main: boolean;
  nags: number[]; before: string; after: string; page: number; mv?: Mv;
}
export interface Issue { kind: 'stopped' | 'repaired' | 'inferred' | 'reordered' | 'ambiguous'; page: number; ply: number; message: string }
export interface Game {
  header: Header; root: Node; fen: string | null; result: string; page: number; endPage: number;
  issues: Issue[]; plies: number; variationMoves: number; unplaced: number;
  /** Printed diagrams found in this game, and how many match a position reached in it. */
  diagrams: number; diagramsMatched: number;
  complete: boolean;
  /** Read with allowance for damaged print. */
  repaired?: boolean;
}
export interface Skipped { page: number; title: string; reason: string }
export interface Conversion { games: Game[]; skipped: Skipped[]; pages: number; emptyPages: number[]; language: string; descriptive: boolean }

const plyOf = (num: number, black: boolean) => num * 2 - (black ? 0 : 1);

function newNode(parent: Node | null, pos: Pos, ply: number, s: string, main: boolean, page: number, mv?: Mv): Node {
  return { san: s, pos, ply, parent, children: [], main, nags: [], before: '', after: '', page, mv };
}
const join = (a: string, b: string) => { const t = b.replace(/\s+/g, ' ').trim(); return !t ? a : a ? `${a} ${t}` : t; };

// ---------- one game ----------
type Change = { at: number; font: string } | null;
class Builder {
  root: Node; tip: Node; cur: Node;
  stack: Node[] = [];
  buf: Array<{ s: string; para: boolean }> = [];
  issues: Issue[] = []; result = ''; stopped = false; unplaced = 0; varMoves = 0;
  styled: boolean; mainFont: string; change: Change;
  diagrams: string[] = [];
  dead = false; // the variation being read could not be placed; its remaining moves stay text

  constructor(readonly toks: Tok[], pos: Pos, startPly: number, readonly ls: Line[], readonly g: Glyphs, first: number, change: Change = null) {
    this.change = change;
    this.root = this.tip = this.cur = newNode(null, pos, startPly - 1, '', true, 0);
    const moves = toks.slice(first).filter((t): t is MoveTok => t.k === 'move');
    this.mainFont = moves[0]?.font ?? '';
    let off = 0, on = 0, depth = 0;
    for (const t of toks.slice(first)) {
      if (t.k === 'open') depth++; else if (t.k === 'close') depth = Math.max(0, depth - 1);
      else if (t.k === 'move' && t.num !== null && !depth) { if (t.font === this.mainFont) on++; else off++; }
    }
    this.styled = off >= 2 || (off >= 1 && on < 40);
  }

  page(t: { line: number }) { return this.ls[t.line].page; }
  isMain(t: MoveTok, depth: number) { return depth === 0 && (!this.styled || t.font === this.fontAt(t)); }
  /** Font of the game itself; some books change it part-way (opening in plain type, the rest in bold). */
  fontAt(t: { at: number }) { return this.change && t.at >= this.change.at ? this.change.font : this.mainFont; }

  /** Main-line tokens expected after token i, in order, for look-ahead. */
  future(i: number, ply: number, max = 8): MoveTok[] {
    const out: MoveTok[] = [];
    let depth = 0, want = ply + 1;
    for (let j = i + 1; j < this.toks.length && out.length < max && j < i + 400; j++) {
      const t = this.toks[j];
      if (t.k === 'open') depth++; else if (t.k === 'close') depth = Math.max(0, depth - 1);
      else if (t.k === 'move' && this.isMain(t, depth)) {
        const p = t.num === null ? (t.chained || this.styled ? want : -1) : plyOf(t.num, t.black);
        if (p === want) { out.push(t); want++; }
      }
    }
    return out;
  }
  /** Tokens that directly continue a line (used for variations). */
  run(i: number, ply: number, max = 10): MoveTok[] {
    const out: MoveTok[] = [];
    let want = ply + 1, depth = 0;
    const font = (this.toks[i] as MoveTok).font;
    for (let j = i + 1; j < this.toks.length && out.length < max; j++) {
      const t = this.toks[j];
      if (t.k === 'open') { depth++; continue; }
      if (t.k === 'close') { if (!depth) break; depth--; continue; }
      if (depth) continue;
      if (t.k === 'para') { if (this.toks[j - 1].k !== 'move' || this.styled) continue; break; }
      if (t.k !== 'move') continue;
      if (t.font !== font && this.styled) { if (t.font === this.fontAt(t)) break; continue; }
      const p = t.num === null ? (t.chained ? want : -1) : plyOf(t.num, t.black);
      if (p !== want) { if (p >= 0) break; continue; }
      out.push(t); want++;
    }
    return out;
  }
  /** How many of these moves can be played from here (minus a little for each doubtful reading). */
  depthOf(pos: Pos, f: MoveTok[]): number {
    let beam: Array<{ pos: Pos; c: number }> = [{ pos, c: 0 }], best = 0;
    for (let k = 0; k < f.length; k++) {
      const next: typeof beam = [], m = f[k].m;
      for (const b of beam) {
        if (m.fuzzy) for (const x of fuzzyReadings(b.pos, m.fuzzy, this.g, 3)) next.push({ pos: play(b.pos, x.mv), c: b.c + x.cost });
        else for (const x of readings(b.pos, m, this.g).slice(0, 5)) next.push({ pos: play(b.pos, x), c: b.c });
      }
      if (!next.length) break;
      if (next.length > 1) next.sort((x, y) => x.c - y.c);
      beam = next.slice(0, 16);
      best = k + 1 - beam[0].c * 0.4;
    }
    return best;
  }
  /** Choose between readings by how far the following moves can be played. */
  pick(pos: Pos, c: Mv[], f: MoveTok[], t?: MoveTok): { mv: Mv; score: number; margin: number } | null {
    if (!c.length) return null;
    if (t?.m.fuzzy) {
      const found = fuzzyReadings(pos, t.m.fuzzy, this.g);
      if (found[0].cost < 0.2 && (!found[1] || found[1].cost > found[0].cost + 0.6)) return { mv: found[0].mv, score: 0, margin: 9 };
      const all = found.map((x) => ({ mv: x.mv, cost: x.cost, score: this.depthOf(play(pos, x.mv), f) - x.cost })).sort((a, b) => b.score - a.score);
      // A poor match needs the next moves to back it up.
      if (all[0].cost > 0.45 && all[0].score + all[0].cost < Math.min(1.5, f.length * 0.6)) return null;
      return { mv: all[0].mv, score: all[0].score, margin: all[1] ? all[0].score - all[1].score : 99 };
    }
    if (c.length === 1) return { mv: c[0], score: -1, margin: 99 };
    const s = c.map((mv) => ({ mv, score: this.depthOf(play(pos, mv), f) })).sort((a, b) => b.score - a.score);
    return { ...s[0], margin: s[0].score - s[1].score };
  }

  add(parent: Node, mv: Mv, main: boolean, t: MoveTok): Node {
    const s = san(parent.pos, mv);
    if (t.m.fuzzy && mv.piece > 1 && !mv.castle && !/^[KQRBNa-h]/.test(t.m.fuzzy)) this.g.vote(t.m.fuzzy[0], mv.piece, 1);
    if (t.m.glyph && !this.g.get(t.m.glyph)) {
      // Learn an unknown piece mark only where a single kind of piece can make the move.
      const kinds = new Set(readings(parent.pos, t.m, this.g).map((x) => x.piece));
      if (kinds.size === 1) this.g.vote(t.m.glyph, mv.piece, 1);
    }
    const have = parent.children.find((c) => c.san === s);
    if (have) {
      if (main && !have.main) this.makeMain(have);
      for (const n of t.nags) if (!have.nags.includes(n)) have.nags.push(n);
      return have;
    }
    const n = newNode(parent, play(parent.pos, mv), parent.ply + 1, s, main, this.page(t), mv);
    n.nags = [...new Set(t.nags)];
    if (main) parent.children.unshift(n); else { parent.children.push(n); this.varMoves++; }
    return n;
  }
  makeMain(n: Node) {
    for (let x: Node | null = n; x && !x.main; x = x.parent) {
      x.main = true; this.varMoves--;
      const p = x.parent!;
      p.children = [x, ...p.children.filter((c) => c !== x)];
    }
  }

  /** Attach waiting prose now that the next move is known. */
  settle(next: Node | null, fresh: boolean) {
    if (!this.buf.length) return;
    const b = this.buf; this.buf = [];
    if (next && next.parent !== this.cur && !next.main && fresh) {
      // "… with an attack. The tempting 17...Qc6 is met by": the last sentence introduces the new line.
      const cut = b.map((x) => x.para).lastIndexOf(true);
      const tail = b.slice(Math.max(0, cut)).map((x) => x.s).join(' ');
      const head = cut > 0 ? b.slice(0, cut).map((x) => x.s).join(' ') : '';
      const m = /^([\s\S]*[.!?;:]["”’)]?\s+)?([\s\S]*)$/.exec(tail)!;
      const first = m[1] ?? '';
      this.cur.after = join(this.cur.after, `${head} ${first}`);
      next.before = join(next.before, m[2]);
      return;
    }
    if (next && fresh && !next.main && next.parent === this.cur && this.cur.main) {
      // Prose after a game move: all but the sentence leading into the variation belongs to the move.
      const all = b.map((x) => x.s).join(' ');
      const m = /^([\s\S]*[.!?;:]["”’)]?\s+)?([\s\S]*)$/.exec(all)!;
      this.cur.after = join(this.cur.after, m[1] ?? '');
      next.before = join(next.before, m[2]);
      return;
    }
    let target = this.cur;
    for (const x of b) {
      // A new paragraph after a variation is about the game again.
      if (x.para && !target.main && !this.stack.length) target = this.tip;
      target.after = join(target.after, x.s);
    }
  }
  say(s: string, para = false) { this.buf.push({ s, para }); }

  mainPlay(i: number, t: MoveTok): boolean {
    const want = this.tip.ply + 1, pos = this.tip.pos;
    const c = readings(pos, t.m, this.g), f = this.future(i, want);
    let p = this.pick(pos, c, f, t);
    if (p && c.length > 1 && p.margin < (t.m.fuzzy ? 0.3 : 0.001)) this.note('ambiguous', t, `"${t.raw}" can mean ${c.length} different moves; the first was taken`);
    if (!p) {
      const near = nearMisses(pos, t.m, this.g);
      const q = near.length ? this.pick(pos, near, f) : null;
      if (q) {
        const sc = this.depthOf(play(pos, q.mv), f);
        if (sc >= Math.min(4, f.length) && sc >= 2 && q.margin >= 1) {
          this.note('repaired', t, `printed "${t.raw}" is not legal; read as ${san(pos, q.mv)}, which the next ${sc} moves confirm`);
          p = q;
        }
      }
    }
    if (!p) return false;
    const n = this.add(this.tip, p.mv, true, t);
    this.settle(n, true);
    this.tip = this.cur = n; this.stack = []; this.dead = false;
    return true;
  }
  note(kind: Issue['kind'], t: MoveTok, message: string, ply = this.tip.ply + 1) { this.issues.push({ kind, page: this.page(t), ply, message }); }

  /** The printed move is one or more plies ahead of the game: look for the missing moves. */
  bridge(i: number, t: MoveTok, ply: number): boolean {
    const f = this.future(i, ply);
    // The missing moves were read as a variation.
    const found: Node[] = [];
    const walk = (n: Node) => { for (const c of n.children) { if (c.ply < ply - 1) walk(c); else if (readings(c.pos, t.m, this.g).length) found.push(c); } };
    walk(this.tip);
    if (found.length) {
      const best = found.map((n) => ({ n, s: Math.max(...readings(n.pos, t.m, this.g).map((m) => this.depthOf(play(n.pos, m), f))) })).sort((a, b) => b.s - a.s)[0];
      if (best.s >= Math.min(3, f.length)) {
        this.makeMain(best.n);
        const at = this.cur; this.tip = best.n;
        if (!this.mainPlay(i, t)) { this.cur = at; return false; }
        return true;
      }
    }
    if (ply === this.tip.ply + 2 && f.length >= 4) {
      const ok = legal(this.tip.pos).filter((m) => { const p = play(this.tip.pos, m); return readings(p, t.m, this.g).some((x) => this.depthOf(play(p, x), f) > f.length - 0.8); });
      if (ok.length === 1) {
        const s = san(this.tip.pos, ok[0]);
        this.note('inferred', t, `a move is missing before "${t.raw}"; ${s} is the only move that fits the next ${f.length}`);
        const n = newNode(this.tip, play(this.tip.pos, ok[0]), this.tip.ply + 1, s, true, this.page(t), ok[0]);
        this.tip.children.unshift(n); this.settle(n, true); this.tip = this.cur = n;
        return this.mainPlay(i, t);
      }
    }
    if (ply === this.tip.ply + 3 && f.length >= 6 && !t.m.fuzzy) {
      const fit: Mv[][] = [];
      for (const m of legal(this.tip.pos)) { const p = play(this.tip.pos, m); for (const n of legal(p)) { const q = play(p, n); if (fit.length < 2 && readings(q, t.m, this.g).some((x) => this.depthOf(play(q, x), f) > f.length - 0.8)) fit.push([m, n]); } }
      if (fit.length === 1) {
        const names: string[] = [];
        for (const m of fit[0]) { const s = san(this.tip.pos, m); names.push(s); const n = newNode(this.tip, play(this.tip.pos, m), this.tip.ply + 1, s, true, this.page(t), m); this.tip.children.unshift(n); this.settle(n, true); this.tip = this.cur = n; }
        this.note('inferred', t, `two moves are missing before "${t.raw}"; ${names.join(' ')} are the only ones that fit the next ${f.length}`);
        return this.mainPlay(i, t);
      }
    }
    return false;
  }

  /** "3.Bxf7" for "23.Bxf7": the number is wrong but this move and the next ones fit the game. */
  misnumbered(i: number, t: MoveTok, ply: number, next: number): boolean {
    const a = String(t.num), b = String(Math.ceil(next / 2));
    if (!(b.endsWith(a) || b.startsWith(a) || (a.length === b.length && [...a].filter((c, k) => c !== b[k]).length === 1 && this.styled))) return false;
    const f = this.future(i, next);
    if (f.length < 3) return false;
    if (!readings(this.tip.pos, t.m, this.g).some((m) => this.depthOf(play(this.tip.pos, m), f) > f.length - 0.8)) return false;
    if (!this.mainPlay(i, t)) return false;
    this.note('repaired', t, `move number printed as ${t.num}, read as ${b}`, next);
    return true;
  }

  variation(i: number, t: MoveTok): boolean {
    const ply = t.num === null ? -1 : plyOf(t.num, t.black);
    const cands: Node[] = [];
    const up = (n: Node | null) => { while (n && n.ply > ply - 1) n = n.parent; if (n && n.ply === ply - 1 && !cands.includes(n)) cands.push(n); };
    if (ply < 0) {
      if (t.afterOpen && this.cur.parent) cands.push(this.cur.parent);
      cands.push(this.cur);
    } else {
      up(this.cur); up(this.stack[this.stack.length - 1] ?? null); up(this.tip);
      for (const l of this.lines) up(l);
    }
    const f = this.run(i, ply < 0 ? this.cur.ply + (t.afterOpen ? 0 : 1) : ply);
    let best: { n: Node; mv: Mv; s: number } | null = null;
    cands.forEach((n, k) => {
      for (const mv of readings(n.pos, t.m, this.g)) {
        const s = this.depthOf(play(n.pos, mv), f) - k * 0.01 - (t.m.fuzzy ? (fuzzyReadings(n.pos, t.m.fuzzy, this.g).find((x) => x.mv === mv)?.cost ?? 0) : 0);
        if (!best || s > best.s) best = { n, mv, s };
      }
    });
    const b = best as { n: Node; mv: Mv; s: number } | null;
    if (!b) return false;
    const before = b.n.children.length;
    const node = this.add(b.n, b.mv, false, t);
    this.settle(node, b.n.children.length > before);
    if (!this.lines.includes(this.cur) && this.cur !== b.n) { this.lines.unshift(this.cur); this.lines.length = Math.min(this.lines.length, 6); }
    this.cur = node; this.dead = false;
    return true;
  }
  lines: Node[] = [];

  build(first: number): number {
    const { toks } = this;
    let para = true, afterText = false, lastText = '', i = 0;
    for (; i < toks.length; i++) {
      const t = toks[i];
      if (i < first) { if (t.k === 'text') this.say(t.s, false); else if (t.k === 'move') this.say(t.raw); continue; }
      if (t.k === 'para') { para = true; if (this.styled || !this.stack.length) this.dead = false; continue; }
      if (t.k === 'diagram') { if (t.d) this.diagrams.push(t.d); para = true; continue; }
      if (t.k === 'text') { this.say(t.s, para); para = false; afterText = true; lastText = t.s; continue; }
      if (t.k === 'open') { this.stack.push(this.cur); this.lastDead.push(this.dead); if (this.dead) this.say('('); continue; }
      if (t.k === 'close') {
        if (this.lastDead.pop()) { this.say(')'); this.stack.pop(); this.dead = true; continue; }
        const back = this.stack.pop();
        if (back) { this.settle(null, false); if (!this.lines.includes(this.cur)) this.lines.unshift(this.cur); this.cur = back; }
        this.dead = false; afterText = false; continue;
      }
      if (t.k === 'result') {
        const ends = !this.stack.length && this.root.children.length && (this.styled ? t.font === this.mainFont || this.cur === this.tip || para || !this.nextMain(i) : para || this.cur === this.tip || !this.nextMain(i));
        if (ends && !this.result && !this.nextMain(i)) {
          // With no font to tell them apart, a line that runs on to the result is the game.
          if (!this.styled && this.cur !== this.tip && !para) { let x: Node | null = this.cur; while (x && x !== this.tip) x = x.parent; if (x) { this.makeMain(this.cur); this.tip = this.cur; } }
          this.result = t.s; this.settle(null, false); this.cur = this.tip; } else this.say(t.s, para);
        para = false; continue;
      }
      const depth = this.stack.length;
      const ply = t.num === null ? -1 : plyOf(t.num, t.black);
      const text = () => { this.say(t.raw, para); this.unplaced++; this.dead = true; };
      const done = () => { para = false; afterText = false; };
      if (depth && this.styled && t.font === this.fontAt(t) && ply === this.tip.ply + 1 && !this.future(i, ply, 3).length === false && para) this.stack = [];
      const main = this.isMain(t, this.stack.length);
      if (main && !this.result) {
        const next = this.tip.ply + 1;
        // The game move printed again ("17.Bf6" as a heading above its notes).
        if (ply > this.root.ply && ply <= this.tip.ply) {
          let n: Node = this.tip; while (n.ply > ply) n = n.parent!;
          const same = n.parent && readings(n.parent.pos, t.m, this.g).some((m) => san(n.parent!.pos, m) === n.san);
          if (same && (this.styled || para)) { this.settle(null, false); this.cur = n; for (const x of t.nags) if (!n.nags.includes(x)) n.nags.push(x); done(); continue; }
        }
        let asMain: boolean;
        if (this.styled) asMain = ply === next || (ply < 0 && (t.chained ? this.cur === this.tip : true));
        else if (ply < 0) asMain = t.chained && this.cur === this.tip;
        else if (ply !== next) asMain = false;
        else if (t.chained && !afterText) asMain = this.cur === this.tip;
        else if (para) asMain = true;
        else if (this.cur !== this.tip && this.cur.ply + 1 === ply && readings(this.cur.pos, t.m, this.g).length) asMain = false;
        else asMain = !afterText || /[.!?:;)"”]\s*$/.test(lastText);
        if (asMain && this.mainPlay(i, t)) { done(); continue; }
        if (!asMain && ply >= 0 && this.cur !== this.root && t.black === (next % 2 === 0) && this.misnumbered(i, t, ply, next)) { done(); continue; }
        if (this.styled && ply < 0 && !t.chained) { this.say(t.raw, para); para = false; continue; }
        if (ply > next && (this.styled || para) && ply <= next + 40 && !this.stopped && this.bridge(i, t, ply)) { done(); continue; }
        if (ply >= next && (this.styled || (para && asMain)) && !this.stopped && this.future(i, ply, 4).length >= (this.styled ? 1 : 3)) {
          // Books also print side lines in the main font; those play on from the current line.
          if (!(ply === this.cur.ply + 1 && this.cur !== this.tip && this.variation(i, t))) {
            this.stopped = true;
            this.note('stopped', t, ply === next ? `"${t.raw}" is not legal here; the rest of the game is kept as text` : `moves are missing before "${t.raw}"; the rest of the game is kept as text`);
            this.settle(null, false); this.cur = this.tip; text(); para = false; continue;
          }
          done(); continue;
        }
      }
      if (ply < 0 && !t.chained && !t.afterOpen) { this.say(t.raw, para); para = false; afterText = true; lastText = t.raw; continue; }
      if (this.dead && (t.chained || ply < 0)) { this.say(t.raw, para); this.unplaced++; para = false; continue; }
      if (this.stopped && this.isMain(t, this.stack.length) && this.styled) { this.say(t.raw, para); this.unplaced++; para = false; continue; }
      if (this.variation(i, t)) { done(); continue; }
      text(); para = false; afterText = true; lastText = t.raw;
    }
    this.settle(null, false);
    return i;
  }
  lastDead: boolean[] = [];
  nextMain(i: number): boolean {
    const want = this.tip.ply + 1;
    let depth = 0;
    for (let j = i + 1; j < this.toks.length && j < i + 200; j++) {
      const t = this.toks[j];
      if (t.k === 'open') depth++; else if (t.k === 'close') depth = Math.max(0, depth - 1);
      if (t.k === 'move' && t.num !== null && this.isMain(t, depth) && plyOf(t.num, t.black) === want && this.styled) return true;
    }
    return false;
  }

  /** After a stop: do the moves in another font carry the game on from (nearly) where it stopped? */
  otherFont(): Change {
    if (!this.styled || !this.stopped) return null;
    const fonts = new Set(this.toks.flatMap((t) => (t.k === 'move' ? [t.font] : [])));
    let best: Change = null, top = 5;
    let n: Node = this.tip;
    for (let back = 0; back < 6 && n.parent; back++, n = n.parent) {
      for (const font of fonts) {
        const i = this.toks.findIndex((t) => t.k === 'move' && t.font === font && t.num !== null && plyOf(t.num, t.black) === n.ply + 1 && readings(n.pos, t.m, this.g).length > 0);
        if (i < 0) continue;
        const t = this.toks[i] as MoveTok;
        if (font === this.fontAt(t)) continue;
        const keep = this.change; this.change = { at: t.at, font };
        const f = this.future(i, n.ply + 1, 10);
        const d = Math.max(...readings(n.pos, t.m, this.g).map((m) => 1 + this.depthOf(play(n.pos, m), f))) - back;
        this.change = keep;
        if (d > top) { top = d; best = { at: t.at, font }; }
      }
    }
    return best;
  }

  /** Without a font to go by, a game that ends early shows up as later moves left in the text. */
  checkEnd(first: number) {
    if (this.stopped || this.styled) return;
    let depth = 0, seen: MoveTok | null = null, n = 0;
    for (const t of this.toks.slice(first)) {
      if (t.k === 'open') depth++; else if (t.k === 'close') depth = Math.max(0, depth - 1);
      else if (t.k === 'move' && t.num !== null && !depth && plyOf(t.num, t.black) > this.tip.ply) { n++; seen ??= t; }
    }
    if (seen && n >= 3 && this.unplaced >= 3) { this.stopped = true; this.note('stopped', seen, `the game could not be followed past move ${Math.ceil(this.tip.ply / 2)}; the rest is kept as text`); }
  }

  /** Unstyled books often name the alternative before the move played; the longer line is the game. */
  reorder() {
    if (this.styled) return;
    const len = (n: Node): number => 1 + Math.max(0, ...n.children.map(len));
    const lead = (n: Node): Node => { while (n.children.length) n = n.children.reduce((a, b) => (len(b) > len(a) ? b : a)); return n; };
    for (let n: Node | null = this.tip; n && n.parent; n = n.parent) {
      const mine = this.tip.ply - n.ply + 1;
      for (const sib of n.parent.children) {
        if (sib === n || len(sib) < mine + 12 || mine > 8) continue;
        const end = lead(sib);
        for (let x: Node | null = this.tip; x && x !== n.parent; x = x.parent) { x.main = false; this.varMoves++; }
        this.makeMain(end); this.tip = end;
        this.issues.push({ kind: 'reordered', page: n.page, ply: n.ply, message: `the longer line from ${sib.san} was taken as the game instead of ${n.san}` });
        return;
      }
    }
  }
}

// ---------- the whole book ----------
interface Section { from: number; to: number; header: (Header & { line: number; metaTo: number }) | null; start: boolean }

const startRe = /^\s*(?:1|l|I)\s?[.:]?\s?(?!\.|…|\s*\.\.)/;

export function convert(pages: PageText[], onProgress?: (done: number, total: number) => void): Conversion {
  const usual = bookGutter(pages);
  const perPage = stripFurniture(pages.map((p) => pageLines(p, usual)), pages.map((p) => p.height)).map(dropCoordinates);
  const ls = perPage.flat();
  const emptyPages = pages.filter((p, i) => !perPage[i].some((l) => l.text.trim() || l.diagram)).map((p) => p.page);

  // Language of the piece letters, and whether the book is in descriptive notation.
  const letters = new Map<string, number>();
  let desc = 0, alg = 0;
  for (const l of ls) {
    for (const m of l.text.matchAll(/(?:^|[\s.(…])([A-Z])(?:[a-h1-8]?x?[a-h][1-8])(?![a-z\d])/g)) { letters.set(m[1], (letters.get(m[1]) ?? 0) + 1); alg++; }
    desc += (l.text.match(/(?:^|[\s.(])(?:Kt|[KQRBNP]{1,2})\s?[-–x]\s?(?:Kt|[KQRB]{1,2}|N|P)\s?[1-8]?(?![a-z])/g) ?? []).length;
  }
  const descriptive = desc > 40 && desc > alg * 2;
  const language = descriptive ? 'english' : detectLang(letters);
  const glyphs = new Glyphs(language);

  const sizes = new Map<number, number>();
  for (const l of ls) { const k = Math.round(l.size * 2) / 2; sizes.set(k, (sizes.get(k) ?? 0) + l.text.length); }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;

  const sections = split(ls, glyphs, descriptive, body);
  const pool = ls.flatMap((l) => (l.diagram ? [{ d: l.diagram, page: l.page }] : []));
  const games: Game[] = [];
  let skipped: Skipped[] = [];
  // Learn unknown piece marks first, from plain readings only; each pass builds on the last.
  for (let pass = 0; pass < 4; pass++) {
    const n = glyphs.learned.size;
    sections.forEach((x) => readOnce(ls, x, glyphs, descriptive, body, pool, false));
    glyphs.learn();
    if (glyphs.learned.size === n) break;
  }
  sections.forEach((x, k) => {
    const r = readSection(ls, x, glyphs, descriptive, body, pool);
    if (r && 'reason' in r) skipped.push(r); else if (r) games.push(r);
    if (k % 5 === 0) onProgress?.(k, sections.length);
  });
  // A puzzle page and its solution page name the same players; the solution is the one that counts.
  const key = (w: string, b: string) => `${w.split(/[\s.]+/).pop()}|${b.split(/[\s.]+/).pop()}`.toLowerCase();
  const got = new Set(games.map((x) => key(x.header.white, x.header.black)));
  skipped = skipped.filter((x) => { const [w, b] = x.title.split(' – '); return !b || !got.has(key(w, b)); });
  onProgress?.(1, 1);
  return { games, skipped, pages: pages.length, emptyPages, language, descriptive };
}

function startsGame(l: Line, g: Glyphs, descriptive: boolean): string | null {
  // A game can also start on the line that ends its heading: "… Anderssen's Opening [A00]: 1.a3 e6".
  const m = startRe.exec(l.text) ?? /^.*[\]):]\s*1\s?\.\s?(?!\.|…)/.exec(l.text);
  if (!m) return null;
  const r = matchMove(l.text.slice(m[0].length), true, descriptive);
  if (!r || !readings(fromFen(START), r.m, g).length) return null;
  // "1 d4" with no dot: insist on a second move or the end of the line.
  let at = m[0].length + r.len, f = '';
  for (const s of l.spans) { if (at <= s.s.length) { f = s.font; break; } at -= s.s.length; }
  return f || l.spans[l.spans.length - 1].font;
}

function split(ls: Line[], g: Glyphs, descriptive: boolean, body: number): Section[] {
  type Cut = { line: number; start: number; header: Section['header'] };
  const cuts: Cut[] = [];
  const raw = ls.map((l) => parsePair(l.text));
  const named = raw.filter((p) => p?.strong), commas = named.filter((p) => p!.white.includes(',')).length >= Math.max(1, named.length * 0.2);
  const pairs = commas ? raw : ls.map((l) => parsePair(l.text, false));
  const starts: Array<{ i: number; font: string }> = [];
  ls.forEach((l, i) => { const f = startsGame(l, g, descriptive); if (f !== null) starts.push({ i, font: f }); });
  const numbered = /(?:^|\s)(\d{1,3})\s?\.\s?(?:\.\.\s?)?[^\s\d]{0,2}(?:[a-h][1-8x]|O-O|0-0(?!\d))/;
  const has = (t: string, n: number) => { const m = numbered.exec(t); return !!m && +m[1] >= n; };
  const result = /(?:^|\s)(1\s?[-–]\s?0|0\s?[-–]\s?1|½\s?[-–]\s?½)\s*$/;
  let prev = { i: -1, font: '', headed: false };
  for (const s of starts) {
    // Header: the nearest pair of names above, without game moves in between.
    let header: Section['header'] = null, sawEnd = false;
    for (let j = s.i - 1; j > prev.i && j >= s.i - 60; j--) {
      const p = pairs[j];
      if (p && (p.strong || /^[,(;\d]/.test(p.rest) || !p.rest)) {
        // "A. Fedorov (2600) – P.H. Nielsen (2515)" over "Aaland-Stockholm 1997": the line above can be the better one.
        let at = j;
        for (let q = j - 1; q >= j - 2 && q > prev.i; q--) if (pairs[q] && (pairs[q]!.strong && !p.strong || pairs[q]!.whiteElo && !p.whiteElo)) at = q;
        header = { ...pairs[at]!, line: at, metaTo: at + 1 }; break;
      }
      if (j >= s.i - 8 && j > 0) {
        const b = parseName(ls[j].text), a = parseName(ls[j - 1].text);
        if (a && b && ls[j].para !== undefined && !pairs[j - 1] && ls[j].text.length < 45 && ls[j - 1].text.length < 45 && ls[j].page === ls[j - 1].page && (a.elo || b.elo || Math.abs(ls[j].size - ls[j - 1].size) < 0.3 && ls[j].spans[0]?.font === ls[j - 1].spans[0]?.font && ls[j].spans[0]?.font !== undefined && s.i - j <= 5)) {
          header = { white: a.name, black: b.name, whiteElo: a.elo, blackElo: b.elo, line: j - 1, metaTo: j + 1 }; break;
        }
      }
      if (result.test(ls[j].text)) { sawEnd = true; }
      if (has(ls[j].text, 4)) break;
    }
    if (!header && prev.i >= 0 && !sawEnd) {
      // "1.e4" again with no header: a new game only if set like one and really followed by moves.
      const next = ls.slice(s.i, s.i + 3).map((l) => l.text).join(' ');
      const m = next.match(/\d{1,2}\s?\.\s?\S/g) ?? [];
      const ended = ls.slice(prev.i, s.i).some((l) => result.test(l.text));
      if (!ls[s.i].para || (s.font !== prev.font && prev.headed) || (m.length < 4 && !ended)) continue;
    }
    if (header) {
      let j = header.metaTo;
      while (j < s.i && j < header.line + 6) {
        const t = ls[j].text;
        if (ls[j].diagram !== undefined || t.length > 90 || /[a-z]{3,}\s+[a-z]{2,}\s+[a-z]{2,}\s+[a-z]{2,}/.test(t) && ls[j].size <= body + 0.5 || !meta(t, header)) break;
        j++;
      }
      header.metaTo = j;
    }
    cuts.push({ line: header ? header.line : s.i, start: s.i, header });
    prev = { i: s.i, font: s.font, headed: !!header };
  }
  // Fragments: a header followed by a diagram or by moves that do not start at 1.
  pairs.forEach((p, i) => {
    if (!p || !p.strong || !ls[i].para) return;
    const k = cuts.findIndex((c) => c.line >= i);
    if (k >= 0 && cuts[k].line === i) return;
    const before = k < 0 ? cuts[cuts.length - 1] : cuts[k - 1];
    if (before && i > before.line && i <= before.start) return;
    const lim = Math.min(ls.length, k < 0 ? ls.length : cuts[k].line, i + 14);
    let ok = false;
    for (let j = i; j < lim; j++) if (ls[j].diagram !== undefined || has(ls[j].text, 2)) { ok = true; break; }
    if (!ok) return;
    // Inside a running game a pair of names is usually a citation.
    const inGame = before && !ls.slice(before.start, i).some((l) => result.test(l.text) || /resign|draw agreed/i.test(l.text));
    if (inGame && !/^\s*(\(\d+\)|(Game|Example|Position|Exercise|Puzzle)\b)/i.test(ls[i].text) && !ls.slice(i, Math.min(lim, i + 8)).some((l) => l.diagram !== undefined)) return;
    const h: NonNullable<Section['header']> = { ...p, line: i, metaTo: i + 1 };
    if (ls[i + 1] && ls[i + 1].diagram === undefined && ls[i + 1].text.length < 60 && !has(ls[i + 1].text, 1) && /\b(1[5-9]|20)\d\d\b/.test(ls[i + 1].text) && meta(ls[i + 1].text, h)) h.metaTo++;
    cuts.splice(k < 0 ? cuts.length : k, 0, { line: i, start: -1, header: h });
  });
  return cuts.map((c, k) => ({ from: c.header ? c.header.metaTo : c.line, to: k + 1 < cuts.length ? cuts[k + 1].line : ls.length, header: c.header, start: c.start >= 0 }));
}

type Pool = Array<{ d: string; page: number }>;
/** Read a section as printed; if that breaks down, read it again allowing for damaged print. */
function readSection(ls: Line[], s: Section, g: Glyphs, descriptive: boolean, body: number, pool: Pool): Game | Skipped | null {
  const a = readOnce(ls, s, g, descriptive, body, pool, false);
  if (descriptive || (a && 'plies' in a && a.complete && a.unplaced < 4 && a.result !== '*')) return a;
  const b = readOnce(ls, s, g, descriptive, body, pool, true);
  if (!b || 'reason' in b) return a;
  if (!a || 'reason' in a) return s.start ? { ...b, repaired: true } : a;
  const worth = (x: Game) => x.plies * 1.5 - x.unplaced * 0.5 + (x.complete ? 5 : 0) - x.issues.length;
  return worth(b) > worth(a) + 3 ? { ...b, repaired: true } : a;
}

function readOnce(ls: Line[], s: Section, g: Glyphs, descriptive: boolean, body: number, pool: Pool, fuzzy: boolean): Game | Skipped | null {
  let toks = lex(buildStream(ls, s.from, s.to), ls, descriptive, fuzzy);
  const title = s.header ? `${s.header.white} – ${s.header.black}` : 'Untitled line';
  const page = ls[s.header ? s.header.line : s.from]?.page ?? 0;
  let first = -1, pos = fromFen(START), ply = 1, fen: string | null = null, from = 0;
  if (s.start) {
    first = toks.findIndex((t) => t.k === 'move' && t.num === 1 && !t.black && readings(pos, t.m, g).length > 0);
    if (first < 0) return s.header ? { page, title, reason: 'no legal moves found' } : null;
  } else {
    // Starting position: the diagram that the first game move fits.
    const mv = toks.map((t, i) => ({ t, i })).filter((x): x is { t: MoveTok; i: number } => x.t.k === 'move' && x.t.num !== null).slice(0, 6);
    const ds = toks.slice(0, (mv[0]?.i ?? toks.length) + 12).flatMap((t) => (t.k === 'diagram' && t.d ? [t.d] : [])).slice(0, 2);
    let best = 0, tie = false;
    const attempt = (d: string, from: typeof mv) => {
      let top = 0;
      for (const { t, i } of from) for (const flip of [false, true]) {
        const p0 = castling(fromFen(`${flip ? turn(d) : d} ${t.black ? 'b' : 'w'} - - 0 ${t.num}`));
        if (!plausible(p0.b) || legalKing(p0)) continue;
        const rs = readings(p0, t.m, g);
        if (!rs.length) continue;
        const b = new Builder(toks, p0, plyOf(t.num!, t.black), ls, g, i), run = [...b.future(i, plyOf(t.num!, t.black))];
        const sc = Math.max(...rs.map((m) => 1 + b.depthOf(play(p0, m), run))) - (flip ? 0.5 : 0);
        top = Math.max(top, sc);
        if (sc > best) { best = sc; tie = false; first = i; pos = p0; ply = plyOf(t.num!, t.black); fen = toFen(p0); }
        else if (sc === best) tie = true;
      }
      return top;
    };
    for (const d of ds) attempt(d, mv);
    if (first < 0 && mv.length) {
      // Solutions printed apart from their diagrams: find the one diagram in the book the moves fit.
      const seen = new Set<string>();
      const fits: Array<{ page: number; sc: number }> = [];
      for (const q of pool) { if (seen.has(q.d)) continue; seen.add(q.d); const sc = attempt(q.d, mv.slice(0, 1)); if (sc) fits.push({ page: q.page, sc }); }
      fits.sort((a, b) => b.sc - a.sc);
      if (!fits.length || tie || (fits[0].sc < 3 && fits.length > 1) || (fits[1] && fits[0].sc - fits[1].sc < 1)) first = -1;
      else from = fits[0].page;
    }
    if (first < 0) return { page, title, reason: ds.length ? 'the printed moves do not fit the diagram' : toks.some((t) => t.k === 'diagram') ? 'the diagram could not be read' : 'starts from a position with no readable diagram' };
  }
  let b = new Builder(toks, pos, ply, ls, g, first);
  // Text long after the game (next chapter's introduction) is not a comment on its last move.
  const cut = trimEnd(ls, toks, b, body, s);
  if (cut < toks.length) { toks = toks.slice(0, cut); b.toks.length = cut; }
  if (from) b.issues.push({ kind: 'inferred', page, ply, message: `starting position taken from the diagram on page ${from}, the only one the moves fit` });
  b.build(first);
  const change = b.otherFont();
  if (change) {
    const c = new Builder(toks, pos, ply, ls, g, first, change);
    c.issues.push(...b.issues.filter((x) => x.kind === 'inferred' && x.ply === ply));
    c.build(first);
    if (c.tip.ply > b.tip.ply) b = c;
  }
  b.reorder();
  b.checkEnd(first);
  if (!b.root.children.length) return { page, title, reason: 'no legal moves found' };
  const main = (): Node[] => { const o: Node[] = []; let n: Node | undefined = b.root.children.find((c) => c.main); while (n) { o.push(n); n = n.children.find((c) => c.main); } return o; };
  const line = main();
  if (!s.header && line.length < 6) return null;
  if (!line.length) return { page, title, reason: 'no legal moves found' };
  const last = line[line.length - 1];
  let result = b.result || s.header?.result || '';
  if (last.san.endsWith('#')) result = last.pos.white ? '0-1' : '1-0';
  if (!result) {
    const t = `${last.after}`;
    if (/\bWhite (?:resign|lost on time|overstepped)/i.test(t)) result = '0-1'; else if (/\bBlack (?:resign|lost on time|overstepped)/i.test(t)) result = '1-0';
    else if (/\b(?:draw(?:n)? (?:was )?agreed|agreed to a draw|stalemate)\b/i.test(t)) result = '1/2-1/2';
  }
  const seen = new Set<string>();
  const walk = (n: Node) => { const p = placement(n.pos.b); seen.add(p); for (const c of n.children) walk(c); };
  walk(b.root);
  const ds = b.diagrams;
  const matched = ds.filter((d) => seen.has(d) || seen.has(turn(d))).length;
  return {
    header: s.header ?? { white: '?', black: '?' }, root: b.root, fen, result: result || '*', page, endPage: last.page || page, issues: b.issues,
    plies: line.length, variationMoves: Math.max(0, b.varMoves), unplaced: b.unplaced, diagrams: ds.length, diagramsMatched: matched, complete: !b.stopped,
  };
}

/** Where the section stops being about its game: a large heading after the result. */
function trimEnd(ls: Line[], toks: Tok[], b: Builder, body: number, s: Section): number {
  let ended = false, moves = 0;
  const fc = new Map<string, number>();
  for (let j = s.from; j < s.to; j++) for (const x of ls[j].spans) fc.set(x.font, (fc.get(x.font) ?? 0) + x.s.length);
  const bodyFont = [...fc].sort((a, c) => c[1] - a[1])[0]?.[0];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.k === 'result' && (!b.styled || t.font === b.mainFont || toks[i + 1]?.k === 'para')) ended = true;
    if (t.k === 'move' && t.font === b.mainFont && t.num !== null) { moves++; if (t.num > 1 && ended && !b.styled) ended = false; }
    // After the result, a lone short line in another font is the next section's title.
    if (ended && t.k === 'text' && t.s.trim().length < 70 && toks[i - 1]?.k === 'para' && toks[i + 1]?.k === 'para' && !/[.!?]\s*$/.test(t.s) && ls[t.line].spans[0]?.font !== bodyFont) return i;
    if (t.k === 'text' && ls[t.line].size > body + 1.2 && (ended || (!s.start && moves > 0) || ls[t.line].size > body * 1.45 && moves > 8) && ls[t.line].para) return i;
  }
  return toks.length;
}

const turn = (d: string) => d.split('/').reverse().map((r) => [...r].reverse().join('')).join('/');
function castling(p: Pos): Pos {
  const b = p.b; let c = 0;
  if (b[60] === 6) { if (b[63] === 4) c |= 1; if (b[56] === 4) c |= 2; }
  if (b[4] === -6) { if (b[7] === -4) c |= 4; if (b[0] === -4) c |= 8; }
  return { ...p, castle: c };
}
/** The side that just moved may not be in check. */
function legalKing(p: Pos): boolean {
  const k = p.b.indexOf(p.white ? -6 : 6);
  return legal({ ...p, b: p.b, ep: -1, castle: 0 }, 0, k).length > 0;
}
