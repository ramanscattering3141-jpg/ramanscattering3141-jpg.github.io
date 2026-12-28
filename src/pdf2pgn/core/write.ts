import type { Game, Node } from './convert';

export interface WriteOptions { comments: boolean; variations: boolean }

const clean = (s: string) => s.replace(/\{/g, '(').replace(/\}/g, ')').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/\s+(?!\.\.)([,.;:!?)])/g, '$1').replace(/([(])\s+/g, '$1').trim();
/** Punctuation left over when moves were lifted out of a sentence is not a comment. */
const comment = (s: string) => { const t = clean(s).replace(/^[,.;:)\s]+(?=\S)/, (m) => (m.includes('...') ? m : '')); return /[\p{L}\d]/u.test(t) ? t : ''; };
const tag = (k: string, v?: string) => (v ? `[${k} "${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]\n` : '');

function plain(n: Node): string {
  // A line after the last game move cannot be a PGN variation, so it is written as text.
  const num = (x: Node, force: boolean) => (x.ply % 2 ? `${(x.ply + 1) / 2}.` : force ? `${x.ply / 2}...` : '');
  let s = '', x: Node | undefined = n, first = true;
  while (x) {
    s += ` ${x.before} ${num(x, first || !!x.before)}${x.san} ${x.after}`;
    for (const alt of x === n ? [] : x.parent!.children.filter((c) => c !== x)) s += ` (${plain(alt)})`;
    first = !!x.after; x = x.children[0];
  }
  return s;
}

export function writeGame(g: Game, o: WriteOptions, source = ''): string {
  const h = g.header;
  let out = tag('Event', h.event ?? '?') + tag('Site', h.site ?? '?') + tag('Date', h.date ?? '????.??.??') + tag('Round', h.round ?? '?')
    + tag('White', h.white) + tag('Black', h.black) + tag('Result', g.result) + tag('WhiteElo', h.whiteElo) + tag('BlackElo', h.blackElo)
    + tag('ECO', h.eco) + tag('Opening', h.opening) + (g.fen ? tag('SetUp', '1') + tag('FEN', g.fen) : '') + tag('Source', source ? `${source}, p. ${g.page}` : `p. ${g.page}`);
  const t: string[] = [];
  const say = (s: string) => { const c = o.comments ? comment(s) : ''; if (c) t.push(...`{${c}}`.split(' ')); return !!c; };
  // Returns true when the next Black move needs its number printed again.
  const move = (n: Node, force: boolean) => {
    if (n.ply % 2) t.push(`${(n.ply + 1) / 2}.`); else if (force) t.push(`${n.ply / 2}...`);
    t.push(n.san);
    for (const x of n.nags) t.push(`$${x}`);
  };
  const line = (start: Node, force: boolean) => {
    let n: Node | undefined = start, f = force;
    while (n) {
      if (n.before && n !== start) f = say(n.before) || f;
      move(n, f);
      f = false;
      const main: Node | undefined = n.main ? n.children.find((c) => c.main) : n.children[0];
      let after = n.after;
      if (n.main && !main) for (const c of n.children) after += ` ${plain(c)}`;
      if (after) f = say(after) || f;
      if (o.variations && (n.main || n.parent!.children[0] === n)) {
        for (const alt of n.parent!.children) {
          if (alt === n) continue;
          t.push('(');
          if (alt.before) say(alt.before);
          line(alt, true);
          t.push(')');
          f = true;
        }
      }
      n = main;
    }
  };
  if (g.root.after) say(g.root.after);
  const first = g.root.children.find((c) => c.main);
  if (first) line(first, true);
  t.push(g.result);
  let row = '';
  out += '\n';
  for (const w of t.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')').split(' ')) {
    if (row.length + w.length + 1 > 80) { out += `${row}\n`; row = w; } else row = row ? `${row} ${w}` : w;
  }
  return `${out}${row}\n`;
}

export const writeAll = (gs: Game[], o: WriteOptions, source = '') => gs.map((g) => writeGame(g, o, source)).join('\n');
