// Page items (text with position and font) -> lines in reading order, grouped into paragraphs.

export interface Item { s: string; x: number; y: number; w: number; h: number; font: string } // y = baseline, downwards
export interface PageText { page: number; width: number; height: number; items: Item[]; ocr?: boolean }
export interface Span { s: string; font: string }
export interface Line {
  page: number; spans: Span[]; text: string; x0: number; x1: number; y: number; size: number;
  /** Starts a paragraph (indent, gap, or the line before stopped short). */
  para: boolean;
  /** Piece placement if this entry stands for a printed diagram. */
  diagram?: string;
}

interface Frag { items: Item[]; x0: number; x1: number; y: number; h: number; diagram?: string }

const familyOf = (f: string) => f.replace(/^[A-Z]{6}\+/, '');

function fragments(p: PageText): Frag[] {
  const seen = new Set<string>();
  const items = p.items.filter((i) => {
    if (!i.s) return false;
    if (!i.s.trim()) return true;
    // Fake bold and layered diagram fonts print the same string twice in the same place.
    const k = `${i.s}|${Math.round(i.x)}|${Math.round(i.y)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const out: Frag[] = [];
  let cur: Frag | null = null;
  for (const i of items) {
    if (!i.s.trim() && (!cur || Math.abs(cur.y - i.y) > cur.h * 0.5)) continue;
    const gap: number = cur ? i.x - cur.x1 : 0;
    if (cur && Math.abs(cur.y - i.y) <= Math.max(cur.h, i.h) * 0.38 && gap < Math.max(cur.h, i.h) * 1.1 && gap > -cur.h * 1.2) {
      if (gap > cur.h * 0.16 && !/\s$/.test(cur.items[cur.items.length - 1].s) && !/^\s/.test(i.s)) cur.items.push({ ...i, s: ' ', w: gap });
      cur.items.push(i);
      cur.x1 = Math.max(cur.x1, i.x + i.w);
      cur.h = Math.max(cur.h, i.h);
    } else {
      cur = { items: [i], x0: i.x, x1: i.x + i.w, y: i.y, h: i.h };
      out.push(cur);
    }
  }
  return out;
}

/** x of the gutter of a two-column page, or null. */
function gutter(fr: Frag[]): number | null {
  if (fr.length < 12) return null;
  const x0 = Math.min(...fr.map((f) => f.x0)), x1 = Math.max(...fr.map((f) => f.x1));
  const w = x1 - x0;
  let best: { x: number; cross: number; bal: number } | null = null;
  for (let t = 0.36; t <= 0.64; t += 0.01) {
    const x = x0 + w * t;
    let cross = 0, left = 0, right = 0;
    for (const f of fr) if (f.x1 < x + 1) left++; else if (f.x0 > x - 1) right++; else cross++;
    const bal = Math.min(left, right);
    if (bal < fr.length * 0.12 || cross > fr.length * 0.6) continue;
    if (!best || cross < best.cross || (cross === best.cross && Math.abs(t - 0.5) < Math.abs((best.x - x0) / w - 0.5))) best = { x, cross, bal };
  }
  if (!best) return null;
  // Real columns have many wide lines on both sides; a single column of short moves does not.
  const wide = (side: (f: Frag) => boolean, room: number) => fr.filter((f) => side(f) && f.x1 - f.x0 > room * 0.6).length;
  const l = wide((f) => f.x1 < best!.x + 1, best.x - x0), r = wide((f) => f.x0 > best!.x - 1, x1 - best.x);
  return Math.min(l, r) >= 5 ? best.x : null;
}

function toLines(fr: Frag[], page: number): Line[] {
  const s = [...fr].sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const rows: Frag[][] = [];
  for (const f of s) {
    const row = rows.length && f.diagram === undefined && rows[rows.length - 1][0].diagram === undefined ? rows[rows.length - 1] : null;
    if (row && Math.abs(row[0].y - f.y) <= Math.min(row[0].h, f.h) * 0.4) row.push(f); else rows.push([f]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x0 - b.x0);
    const spans: Span[] = [];
    row.forEach((f, k) => {
      if (k) spans.push({ s: ' ', font: spans[spans.length - 1].font });
      for (const i of f.items) {
        const last = spans[spans.length - 1], font = familyOf(i.font);
        if (last && (last.font === font || !i.s.trim())) last.s += i.s; else spans.push({ s: i.s, font });
      }
    });
    const sizes = row.flatMap((f) => f.items).filter((i) => i.s.trim());
    const size = sizes.length ? sizes.reduce((a, i) => a + i.h * i.s.length, 0) / sizes.reduce((a, i) => a + i.s.length, 0) : 10;
    return { page, spans, diagram: row.find((f) => f.diagram !== undefined)?.diagram, text: spans.map((x) => x.s).join(''), x0: row[0].x0, x1: Math.max(...row.map((f) => f.x1)), y: row[0].y, size, para: false };
  });
}

/** Rough width of a line's first word: a line may end early only because the next word did not fit. */
const firstWord = (l: Line) => (l.x1 - l.x0) * (/^\S*/.exec(l.text)![0].length / Math.max(1, l.text.length));

/** Mark paragraph starts inside one column. */
function paragraphs(ls: Line[], colRight: number) {
  if (!ls.length) return;
  const count = new Map<number, number>();
  for (const l of ls) { const k = Math.round(l.x0 / 2); count.set(k, (count.get(k) ?? 0) + 1); }
  const left = [...count].sort((a, b) => b[1] - a[1])[0][0] * 2;
  const gaps = ls.slice(1).map((l, i) => l.y - ls[i].y).filter((g) => g > 0).sort((a, b) => a - b);
  const lead = gaps[Math.floor(gaps.length * 0.4)] ?? 12;
  ls.forEach((l, i) => {
    const p = ls[i - 1];
    if (l.diagram !== undefined || p?.diagram !== undefined) { l.para = true; return; }
    if (!p) { l.para = l.x0 > left + l.size * 0.7; return; }
    l.para = (l.x0 > left + l.size * 0.7 && l.x0 - p.x0 > l.size * 0.5) || l.y - p.y > lead * 1.45
      || (p.x1 < colRight - (colRight - left) * 0.16 && p.x1 + firstWord(l) + l.size * 0.25 < colRight) || Math.abs(l.size - p.size) > 1.2;
  });
}

/** Gutter used by most pages of the book, for pages too short to show their own. */
export function bookGutter(pages: PageText[]): number | null {
  const all = pages.map((p) => gutter(fragments({ ...p, items: p.items.filter((i) => !isChessFont(i.font)) })));
  const found = all.filter((g): g is number => g !== null).sort((a, b) => a - b);
  return found.length >= 3 && found.length > pages.length * 0.5 ? found[found.length >> 1] : null;
}

export function pageLines(p: PageText, usual: number | null = null): Line[] {
  const fr = [...fragments({ ...p, items: p.items.filter((i) => !isChessFont(i.font)) }), ...diagrams(p)];
  if (!fr.length) return [];
  let g = gutter(fr);
  if (g === null && usual !== null) {
    const text = fr.filter((f) => f.diagram === undefined);
    const left = text.filter((f) => f.x1 <= usual + 2).length, over = text.filter((f) => f.x0 < usual - 2 && f.x1 > usual + 2).length;
    if (left >= 2 && text.length - left - over >= 2 && over <= text.length * 0.25) g = usual;
  }
  const right = Math.max(...fr.map((f) => f.x1));
  if (g === null) { const l = toLines(fr, p.page); paragraphs(l, right); return l; }
  // Lines that cross the gutter split the page into bands; columns are read band by band.
  const cross = fr.filter((f) => f.x0 < g - 2 && f.x1 > g + 2).sort((a, b) => a.y - b.y);
  const rest = fr.filter((f) => !cross.includes(f));
  const out: Line[] = [];
  let from = -Infinity, full: Frag[] = [];
  const lefts = rest.filter((f) => f.x1 <= g + 2), colR = Math.max(...lefts.map((f) => f.x1), 0);
  const flushFull = () => { if (!full.length) return; const l = toLines(full, p.page); paragraphs(l, right); l[0].para = true; out.push(...l); full = []; };
  for (const c of [...cross, null]) {
    const y = c ? c.y : Infinity;
    const band = rest.filter((f) => f.y > from - 1 && f.y <= y - 1);
    if (band.length) {
      flushFull();
      for (const [side, r] of [[band.filter((f) => f.x1 <= g + 2), colR], [band.filter((f) => f.x1 > g + 2), right]] as Array<[Frag[], number]>) {
        const l = toLines(side, p.page);
        paragraphs(l, r);
        out.push(...l);
      }
    }
    if (c) full.push(c);
    from = Math.max(from, y);
  }
  flushFull();
  return out;
}

// ---------- running heads and page numbers ----------
export function stripFurniture(pages: Line[][], heights: number[]): Line[][] {
  // Only lines at the very edge, set apart from the text by more than normal line spacing.
  const edge = (ls: Line[], h: number) => {
    const y = [...ls].sort((a, b) => a.y - b.y), n = y.length, out: Line[] = [];
    const lone = (l: Line, inner?: Line) => !inner || Math.abs(inner.y - l.y) > Math.max(l.size, inner.size) * 1.45 || Math.abs(inner.y - l.y) < 1;
    for (let k = 0; k < Math.min(3, n) && y[k].y < h * 0.14; k++) if (lone(y[k], y[k + 1])) { out.push(...y.slice(0, k + 1)); break; }
    for (let k = 0; k < Math.min(3, n) && y[n - 1 - k].y > h * 0.87; k++) if (lone(y[n - 1 - k], y[n - 2 - k])) { out.push(...y.slice(n - 1 - k)); break; }
    return out;
  };
  const norm = (t: string) => t.replace(/\d+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const heads = new Map<string, number>(), offs = new Map<number, number>();
  const nums = (t: string) => { const a = /^\s*(\d{1,4})(?!\d|\s*[.…])/.exec(t), b = /(?:^|\s)(\d{1,4})\s*$/.exec(t); return [a, b].filter(Boolean).map((m) => +m![1]); };
  pages.forEach((ls, i) => {
    for (const l of edge(ls, heights[i])) {
      const k = norm(l.text);
      if (k) heads.set(k, (heads.get(k) ?? 0) + 1);
      for (const n of new Set(nums(l.text))) offs.set(n - i, (offs.get(n - i) ?? 0) + 1);
    }
  });
  const off = [...offs].sort((a, b) => b[1] - a[1])[0];
  const numbered = off && off[1] >= Math.max(3, pages.length * 0.3);
  return pages.map((ls, i) => {
    const drop = new Set(edge(ls, heights[i]).filter((l) => {
      const t = l.text.trim(), k = norm(t);
      if (/^\W*\d{1,4}\W*$/.test(t)) return true;
      if (numbered && nums(t).includes(i + off[0])) return true;
      // A repeated line is a running head unless it is made of moves.
      return !!k && (heads.get(k) ?? 0) >= 2 && !/\d\s*\.\s*\S/.test(t);
    }));
    return ls.filter((l) => !drop.has(l));
  });
}

// ---------- diagrams set in a chess font ----------
// Each table maps font characters to pieces: [white PNBRQK, black pnbrqk] on light and dark squares.
interface Enc { light: Record<string, string>; dark: Record<string, string> }
function enc(lightP: string, darkP: string, lightE: string, darkE: string): Enc {
  const light: Record<string, string> = {}, dark: Record<string, string> = {};
  'PNBRQKpnbrqk'.split('').forEach((p, i) => { light[lightP[i]] = p; dark[darkP[i]] = p; });
  for (const c of lightE) light[c] = '.';
  for (const c of darkE) dark[c] = '.';
  return { light, dark };
}
export const ENCODINGS: Record<string, Enc> = {
  merida: enc('pnbrqkomvtwl', 'PNBRQKOMVTWL', ' *', '+'),
  linares: enc('PHGRQKphgrqk', ')HG$!I0hg41i', 'wW', 'dD'),
  linares2: enc('PNBRQKpnbrqk', ')HG$!I0hg41i', 'wWdD', 'wWdD'),
  roest: enc('INBRQKJSLTDM', 'inbrqkjsltdm', '._', '._'),
};

function decodeRow(s: string, e: Enc, row: number): string | null {
  // Squares are placed by their colour, which recovers blanks the PDF text dropped.
  let out = '';
  for (const ch of s) {
    for (let tries = 0; ; tries++) {
      if (out.length >= 8) return ch.trim() ? null : out;
      const dark = (row + out.length) % 2 === 1;
      const v = (dark ? e.dark : e.light)[ch];
      if (v) { out += v; break; }
      if (tries || !(dark ? e.light : e.dark)[ch]) return null;
      out += '.';
    }
  }
  return out.length >= 7 ? out.padEnd(8, '.') : null;
}

/** Decode a block of 8 text rows. Tries every known chess-font table. */
export function decodeDiagram(rows: string[]): string | null {
  for (const [nm, e] of Object.entries(ENCODINGS)) {
    const out: string[] = [];
    for (let r = 0; r < 8; r++) {
      let s = rows[r].replace(/[\uF000-\uF0FF]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xf000)).replace(/\s+$/, '');
      if (nm.startsWith('linares')) s = s.replace(/^[^A-Za-z0-9)$!]/, '').replace(/[^A-Za-z0-9)$!]$/, '');
      if (nm === 'merida') s = s.replace(/^[\u00c0-\u00cf4$]/, '').replace(/[5%]$/, '');
      const d = decodeRow(s, e, r) ?? decodeRow(s.trim(), e, r);
      if (!d) break;
      out.push(d);
    }
    if (out.length === 8 && (out.join('').match(/K/g) ?? []).length === 1 && (out.join('').match(/k/g) ?? []).length === 1) {
      return out.map((r) => r.replace(/\.+/g, (m) => String(m.length))).join('/');
    }
  }
  return null;
}

const CHESS_FONT = /merida|diagram|roest|cases|leipzig|marroquin|chess-?(alpha|board|cases)|hastings|skak(?!new-?fig)/i;
const isChessFont = (f: string) => CHESS_FONT.test(f) && !/fig/i.test(f);

/** Diagrams on a page, lifted out before the text is laid out. '' = a diagram that could not be read. */
function diagrams(p: PageText): Frag[] {
  const groups: Frag[][] = [];
  const rows = fragments({ ...p, items: p.items.filter((i) => isChessFont(i.font)) }).sort((a, b) => a.y - b.y);
  for (const f of rows) {
    const g = groups.find((q) => { const l = q[q.length - 1]; return f.y - l.y < Math.max(l.h, f.h) * 1.6 && f.y - l.y > 1 && f.x0 < l.x1 + l.h * 8 && f.x1 > l.x0 - l.h * 8 && Math.min(...q.map((z) => z.x0)) < f.x0 + f.h * 8 && f.x0 < Math.min(...q.map((z) => z.x0)) + f.h * 8.5; });
    if (g) g.push(f); else groups.push([f]);
  }
  const out: Frag[] = [];
  for (const g of groups) {
    if (g.length < 6) continue;
    const text = g.map((f) => f.items.map((i) => i.s).join(''));
    let k = 0, found = false;
    for (; k + 8 <= g.length; k++) {
      const d = decodeDiagram(text.slice(k, k + 8));
      if (d) { out.push(box(g.slice(k, k + 8), d)); k += 7; found = true; }
    }
    if (!found) out.push(box(g, ''));
  }
  return out;
}
const box = (g: Frag[], diagram: string): Frag => ({ items: [], x0: Math.min(...g.map((f) => f.x0)), x1: Math.max(...g.map((f) => f.x1)), y: g[0].y, h: g[0].h, diagram });

/** Coordinates printed around diagrams are not text. */
export const dropCoordinates = (ls: Line[]) => ls.filter((l) => l.diagram !== undefined
  || !(/^\s*(a\s*b\s*c\s*d\s*e\s*f\s*g\s*h|h\s*g\s*f\s*e\s*d\s*c\s*b\s*a)\s*$/i.test(l.text) || /^\s*[1-8]\s*$/.test(l.text)));
