// Lines -> one text stream -> tokens. The font of each move is kept, because in most chess books
// the font is what separates the game itself (bold) from the analysis.
import type { Line } from './layout';
import type { Printed } from './notation';

export type Tok =
  | { k: 'move'; m: Printed; font: string; num: number | null; black: boolean; chained: boolean; afterOpen: boolean; nags: number[]; line: number; at: number; raw: string }
  | { k: 'text'; s: string; line: number }
  | { k: 'open'; line: number } | { k: 'close'; line: number } | { k: 'para'; line: number }
  | { k: 'result'; s: string; font: string; line: number }
  | { k: 'diagram'; d: string; line: number };
export type MoveTok = Extract<Tok, { k: 'move' }>;

const PIECE = '[KQRBNSTDLFCAPVHGWJ♔-♟¢£¦¥¤§]\\uFE0E?';
const CASTLE = /^([0Oo])\s?[-–—‑]\s?[0Oo](?:\s?[-–—‑]\s?([0Oo]))?(?![-–—\d])/;
const TAIL = '(?:\\s?e\\.?p\\.?(?![a-z]))?';
const SQ = '([a-h])([1-8])';
const FULL = new RegExp(`^(${PIECE})?([a-h])([1-8])\\s?[-–—x×:]\\s?${SQ}`);
const STD = new RegExp(`^(?:(${PIECE})\\s?)?([a-h])?([1-8])?(?:([x×:X])\\s?)?${SQ}`);
const BLOB = new RegExp(`^([^\\s\\d.,;()\\[\\]!?"“”…]{1,4}?)\\s?([a-h])?([1-8])?([x×:])?${SQ}`);
const PROMO = new RegExp(`^(?:\\s?\\(([QRBNDTLSFCAVWHGJ♕♖♗♘♛♜♝♞£¦¥¤])\\)|\\s?[=/]?\\s?([QRBNDTLSFCAVWHGJ♕♖♗♘♛♜♝♞£¦¥¤]|(?<==)[^\\s\\w.,;()!?+#]))(?![a-z])`);
const DP = '(?:QR|KR|QKt|KKt|QN|KN|QB|KB|Kt|[KQRBN])?P|(?:QR|KR|QKt|KKt|QN|KN|QB|KB|Kt|[KQRBN])';
const DSQ = '(?:QR|KR|QKt|KKt|QN|KN|QB|KB|Kt|[KQRBN])\\s?[1-8]';
const DESC = new RegExp(`^(${DP})(?:\\s?\\((${DSQ})\\))?\\s?([-–—x×])\\s?(?:(${DSQ})|(${DP})(?:\\s?\\((${DSQ})\\))?)(?:\\s?[=(]\\s?(Q|R|B|Kt|N)\\)?)?(?![a-z0-9])`);
const DCASTLE = /^(?:Castles|O-O)(?:\s?\(?\s?([QK])[RKt]*\)?)?(?![a-z-])/i;

const SYMBOLS: Array<[RegExp, number]> = [
  [/^\+\s?[-–−—]{1,2}(?!\d)/, 18], [/^[-–−—]{1,2}\s?\+(?!\d)/, 19], [/^\+\/[-–−]/, 16], [/^[-–−]\/\+/, 17], [/^(?:\+\/=|\+=|⩲|²)/, 14], [/^(?:=\/\+|=\+|⩱|³)/, 15],
  [/^±/, 16], [/^[∓μµ]/, 17], [/^∞/, 13], [/^=(?![\w♔-♟])/, 10], [/^□/, 7], [/^N(?=[\s,.)])/, 146], [/^⇄/, 132], [/^→/, 40], [/^↑/, 36], [/^⟳/, 32],
];

export interface Stream { text: string; fonts: string[]; fontAt: Uint16Array; lineAt: Int32Array }

export function buildStream(ls: Line[], from: number, to: number): Stream {
  const parts: string[] = [], f: number[] = [], li: number[] = [], fonts: string[] = [], idx = new Map<string, number>();
  const put = (s: string, font: string, line: number) => {
    let k = idx.get(font);
    if (k === undefined) { k = fonts.length; fonts.push(font); idx.set(font, k); }
    parts.push(s);
    for (let i = 0; i < s.length; i++) { f.push(k); li.push(line); }
  };
  let tail = '';
  for (let i = from; i < to; i++) {
    const l = ls[i];
    if (l.diagram !== undefined) { put('\n\u0001\n', '', i); tail = '\n'; continue; }
    // A line that starts in lower case after an unfinished sentence goes on with it, whatever the spacing says.
    const runsOn = /^[a-z]{3,}/.test(l.text) && /[a-z\d,+#]$/i.test(tail) && ls[i - 1]?.diagram === undefined;
    if (l.para && !runsOn) put('\n', '', i);
    else if (/(?:^|[^a-z])[a-h]-$/i.test(tail) && /^file|^rank|^pawn/.test(l.text)) { /* "c-" + "file" */ }
    else if (/[a-z]-$/.test(tail) && !/(?:^|[^a-z])[a-h]-$/i.test(tail) && /^\s*[a-z]/.test(l.text) && !/^\s*[a-h][1-8]/.test(l.text)) {
      // Word broken at the line end.
      parts[parts.length - 1] = parts[parts.length - 1].slice(0, -1); f.pop(); li.pop();
    } else if (tail && !/\s$/.test(tail)) put(' ', '', i);
    l.spans.forEach((s, k) => put(k === l.spans.length - 1 ? s.s.replace(/\s+$/, '') : s.s, s.font, i));
    tail = l.text.trimEnd().slice(-3);
  }
  return { text: parts.join('').replace(/\u00a0|\u2009|\u200a|\u2002|\u2003/g, ' ').replace(/\u00ad/g, '-'), fonts, fontAt: Uint16Array.from(f), lineAt: Int32Array.from(li) };
}

const strip = (s: string) => s.replace(/\s+/g, '').replace(/[–—]/g, '-').toUpperCase();

/** Match one printed move at the start of `s`. `loose` also accepts unknown marks as piece letters. */
export function matchMove(s: string, loose: boolean, descriptive: boolean): { m: Printed; len: number; sqAt: number } | null {
  let r = CASTLE.exec(s);
  if (r) return { m: { raw: r[0], castle: r[2] ? 2 : 1 }, len: r[0].length, sqAt: 0 };
  let m: Printed | null = null, len = 0;
  if (descriptive) {
    const d = DESC.exec(s);
    if (d) {
      const capture = /[x×]/.test(d[3]);
      if (capture || d[4]) {
        const t = d[4] ? strip(d[4]) : strip(d[5]) + (d[6] ? `@${strip(d[6])}` : '');
        return { m: { raw: d[0], desc: { piece: strip(d[1]), from: d[2] && strip(d[2]), target: t, capture, promo: d[7] && strip(d[7]), check: false } }, len: d[0].length, sqAt: 0 };
      }
    }
    const c = DCASTLE.exec(s);
    if (c) return { m: { raw: c[0], castle: c[1]?.toUpperCase() === 'Q' ? 2 : 1 }, len: c[0].length, sqAt: 0 };
  }
  if ((r = FULL.exec(s))) {
    m = { raw: r[0], glyph: r[1], fromFile: r[2], fromRank: r[3], to: r[4] + r[5], capture: /[x×:]/.test(r[0]) }; len = r[0].length;
  } else if ((r = STD.exec(s))) {
    m = { raw: r[0], glyph: r[1], fromFile: r[2], fromRank: r[3], to: r[5] + r[6], capture: !!r[4] }; len = r[0].length;
  } else if (loose && (r = BLOB.exec(s)) && !/^[a-z]{2,}$/.test(r[1]) && !/^[-–—+=/]/.test(r[1])) {
    m = { raw: r[0], glyph: r[1], fromFile: r[2], fromRank: r[3], to: r[5] + r[6], capture: !!r[4] }; len = r[0].length;
  }
  if (!m) return null;
  if (m.glyph && /^[P♙♟§]/.test(m.glyph)) m.glyph = undefined;
  const sqAt = len - 1;
  if (/[18]$/.test(m.to!) && !m.glyph) { const p = PROMO.exec(s.slice(len)); if (p) { m.promo = p[1] ?? p[2]; len += p[0].length; m.raw = s.slice(0, len); } }
  const t = new RegExp(`^${TAIL}`).exec(s.slice(len));
  if (t) len += t[0].length;
  return { m, len, sqAt };
}

const NUM = /^(\d{1,3})\s?(\.\s?\.\s?\.?\.?|\.\s?…|…|\.\s?[-–—]{1,2}\s|\.|\s\.\.\.?|)\s*/;
const RESULT = /^(1\s?[-–—:]\s?0|0\s?[-–—:]\s?1|½\s?[-–—:]\s?½|1\/2\s?[-–—:]\s?1\/2)(?![\d–-])/;

export function lex(st: Stream, diagrams: Line[], descriptive: boolean, fuzzy = false): Tok[] {
  const { text, fonts, fontAt, lineAt } = st, out: Tok[] = [];
  let i = 0, buf = '', bufLine = 0;
  let chain = false, opened = false, firm = false; // firm: the last move belongs to a line, not to prose
  const flush = () => { if (buf.trim()) out.push({ k: 'text', s: buf, line: bufLine }); buf = ''; };
  const say = (s: string) => { if (!buf) bufLine = lineAt[i]; buf += s; };
  const fontOf = (a: number) => fonts[fontAt[Math.min(a, fontAt.length - 1)]];

  const takeMove = (at: number, start: number, num: number | null, black: boolean, loose: boolean): boolean => {
    const s = text.slice(at, at + 40);
    let r = matchMove(s, loose && !fuzzy, descriptive);
    if (fuzzy && !descriptive && (num !== null || (chain && !buf))) {
      const c = /^[^\s()[\],;]{2,11}/.exec(s)?.[0].replace(/[.!?+#=:'"”’*]+[1l]?$/, '') ?? '';
      const word = num === null && /^[A-Za-z]?[a-z]{2,}$/.test(c.replace(/[lI]$/, '1')) && !/^[a-h]x[a-h]/.test(c) && !/^[KQRBN][a-h][bdsa]$/.test(c);
      if (c.length >= 2 && !word && !/^\d+[.…]/.test(c) && /[1-8lISZz&$|£¢O0bdsaA]/.test(c.slice(1)) && !(num !== null && /^[A-Z]?[a-z]{4,}$/.test(c) && !c.includes('x'))) {
        // Keep the plain reading where it is well formed and complete; the comparison covers both.
        if (!r || r.len < c.length || !r.m.castle) r = { m: { raw: c, fuzzy: c }, len: c.length, sqAt: c.length - 1 };
      }
    }
    if (!r) return false;
    let j = at + r.len;
    const nags: number[] = [];
    const c = /^\s?(?:\+\+|\+(?![-–−/=])|[†‡]|#(?!\d{2})|(?:dbl\.? |dis\.? )?ch\.?(?![a-z])|mate(?![a-z]))/.exec(text.slice(j, j + 12));
    if (c && !(c[0][0] === ' ' && c[0][1] === '+')) j += c[0].length;
    const q = /^\s?\(?([!?]{1,2})[!?]*\)?/.exec(text.slice(j, j + 6));
    if (q && (q[0].includes('(') === q[0].includes(')'))) { nags.push({ '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 }[q[1]]!); j += q[0].length; }
    const c2 = /^[+†‡#]/.exec(text.slice(j, j + 2));
    if (c2 && !/^\+[-–−/=]/.test(text.slice(j, j + 2))) j++;
    for (let go = true; go;) {
      go = false;
      const rest = text.slice(j, j + 8), sp = /^ ?/.exec(rest)![0].length;
      for (const [re, n] of SYMBOLS) { const x = re.exec(rest.slice(sp)); if (x && !/^[A-Za-z0-9]/.test(rest.slice(sp + x[0].length))) { nags.push(n); j += sp + x[0].length; go = true; break; } }
    }
    const font = fontOf(at + r.sqAt);
    // Linares-family text fonts print evaluation signs as letters.
    if (/linares/i.test(font)) { const x = /^([a-z])(?![a-z0-9])/i.exec(text.slice(j, j + 2)); if (x) { if (x[1] === 'i') nags.push(18); if (x[1] === 'j') nags.push(19); j++; } }
    if (!r.m.fuzzy && /^[a-z0-9]/i.test(text.slice(j, j + 1)) && !/^\d{1,3}\s?\./.test(text.slice(j, j + 5))) return false;
    if (!r.m.fuzzy && /^[-–—][a-z\d]/i.test(text.slice(j, j + 2))) return false; // "d5-square", "e7-pawn"
    flush();
    firm = num !== null || opened || (chain && firm);
    out.push({ k: 'move', m: r.m, font, num, black, chained: chain && start === at ? true : num === null && chain, afterOpen: opened, nags, line: lineAt[at], at: start, raw: text.slice(start, j).replace(/\s+/g, ' ') });
    i = j; chain = true; opened = false;
    return true;
  };

  while (i < text.length) {
    const ch = text[i];
    if (ch === '\n') { flush(); if (out.length && out[out.length - 1].k !== 'para') out.push({ k: 'para', line: lineAt[i] }); i++; continue; }
    if (ch === '\u0001') { out.push({ k: 'diagram', d: diagrams[lineAt[i]].diagram!, line: lineAt[i] }); i++; continue; }
    if (ch === ' ') { if (buf) buf += ' '; i++; continue; }
    const prev = i ? text[i - 1] : ' ', free = !/[\w♔-♟¢£¦¥¤½/]/.test(prev) || (chain && !buf);
    if (ch === '(' || ch === '[') {
      const d = /^[([]\s?(D|diagram|see diagram|W|B)\s?[)\]]/i.exec(text.slice(i, i + 16));
      if (d) { i += d[0].length; continue; }
      // Brackets holding only words stay part of the sentence.
      let depth = 0, e = i;
      for (; e < text.length && e < i + 6000; e++) { if (/[([]/.test(text[e])) depth++; else if (/[)\]]/.test(text[e]) && --depth === 0) break; }
      const inside = text.slice(i + 1, e);
      const has = depth === 0 && (/(?:^|[^\d\w])\d{1,3}\s?(?:\.|…)[\s.…]*\S/.test(inside) || (chain && !buf && !!matchMove(inside, false, descriptive)));
      if (has) { flush(); out.push({ k: 'open', line: lineAt[i] }); chain = false; opened = true; i++; continue; }
      if (depth === 0 && e > i) { const s = text.slice(i, e + 1).replace(/\n/g, ' '); say(s); i = e + 1; chain = false; continue; }
    }
    if ((ch === ')' || ch === ']') && out.length) { flush(); out.push({ k: 'close', line: lineAt[i] }); chain = false; opened = false; i++; continue; }
    if (free) {
      const r = RESULT.exec(text.slice(i, i + 12));
      if (r) { flush(); out.push({ k: 'result', s: r[1].replace(/\s/g, '').replace(/[–—:]/g, '-').replace(/½/g, '1/2'), font: fontOf(i), line: lineAt[i] }); i += r[0].length; chain = false; continue; }
      if (/\d/.test(ch) || (fuzzy && /^[lI|]\s?\.\s?\S/.test(text.slice(i, i + 4)))) {
        const n = NUM.exec(fuzzy ? text.slice(i, i + 14).replace(/^[lI|]/, '1') : text.slice(i, i + 14));
        if (n && +n[1] > 0) {
          const dots = n[2].replace(/\s/g, ''), black = dots.length >= 2 || dots.includes('…');
          const start = i;
          // "12.Nd2" — with a plain space instead of a dot only a well-formed move counts.
          if (dots ? takeMove(i + n[0].length, start, +n[1], black, true) : /\s$/.test(n[0]) && takeMove(i + n[0].length, start, +n[1], false, false)) continue;
        }
      }
      if (/^(\.{2,4}|…)\s?/.test(text.slice(i, i + 5)) && chain && !buf) {
        const d = /^(\.{2,4}|…)\s?/.exec(text.slice(i, i + 5))!;
        // "1.c4 ..." : the reply is given later.
        i += d[0].length; continue;
      }
      if (/[A-Za-z♔-♟¢£¦¥¤0]/.test(ch) || (chain && !buf)) {
        if (takeMove(i, i, null, false, chain && !buf)) continue;
      }
    }
    if (chain && firm && !buf && /[,;.]/.test(ch) && /^[,;.]\s*(?:\d|\n|$)/.test(text.slice(i, i + 4))) { i++; if (ch !== ',') chain = false; continue; }
    // Plain word.
    const w = /^(?:[A-Za-zÀ-ž'’]+|\d+|[^\s])/.exec(text.slice(i, i + 60))![0];
    say(w); i += w.length; chain = false; opened = false;
  }
  flush();
  return out;
}
