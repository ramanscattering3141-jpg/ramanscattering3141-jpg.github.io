// Recognising "White – Black, Event Year" lines and turning them into PGN tags.
export interface Header { white: string; black: string; whiteElo?: string; blackElo?: string; event?: string; site?: string; date?: string; round?: string; eco?: string; opening?: string; result?: string }

const PARTICLE = '(?:van|von|der|den|de|del|della|di|da|la|le|el|al|ter|ten|zu|bin|ibn|dos|and|&)';
const W = "(?:[A-ZÀ-ÖØ-Þ](?!\\s?\\d)[\\p{L}'’.]*(?:-[\\p{L}'’.]+)?)";
const NAME = `(?:${W}|NN|N\\.N\\.)(?:(?:\\s+|,\\s?|(?<=\\.))(?:${W}|${PARTICLE}|Jr\\.?|[IVX]+))*`;
const ELO = '(?:\\s*[([]?\\s?(\\d{4})\\s?[)\\]]?)?';
const LEAD = '^\\s*(?:(?:Illustrative |Model |Supplemental |Example )?(?:Game|Example|Partie|No\\.?)\\s*#?\\s*\\d+\\s*[:.–-]?\\s*|\\(\\d{1,4}\\)\\s*|\\d{1,3}[.-]\\d{1,3}[.)]?\\s+|\\d{1,4}\\s*[.)]?\\s+|[□■▢○●]\\s*)?';
const SPACED = new RegExp(`${LEAD}(${NAME})${ELO}\\s*(?:\\s[-–—]\\s?|\\s?[–—]\\s?|\\s[-–—]|\\s+(?:vs?|versus|against|contre|gegen)\\.?\\s+)\\s*(?:[■□]\\s*)?(${NAME})${ELO}(.*)$`, 'u');
const TIGHT = new RegExp(`${LEAD}(${NAME})${ELO}-(${NAME})${ELO}((?:[,(;[\\s].*)?)$`, 'u');
const NOT_NAME = /\b(Kt|KtP|QKt|KKt|QB|KB|QR|KR|Qsq|Ksq|PXP|Defen[cs]e|Opening|Gambit|Attack|Variation|System|Chapter|Part|Game|Section|Diagram|Exercise|Solution|Position|Table|Contents|Index|Caro|Nimzo|Ruy|Queen|King|Bishop|Knight|Rook|Pawn|The|This|White|Black|After|With|If|In|Move|Moves|Benoni|Grünfeld|Najdorf|Dragon|Sicilian|French|Catalan|Slav|Published|Page|Edition|Preface|Introduction)\b/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const okName = (n: string) => n.length >= 2 && n.length <= 48 && !NOT_NAME.test(n) && n.split(/\s+/).length <= 6;
const tidy = (n: string) => n.replace(/\s+/g, ' ').replace(/,(?=\S)/, ', ').replace(/[\s,(]+$/, '').trim();

/** `commas`: this book prints names as "Surname, First"; otherwise a comma ends the name. */
export function parsePair(text: string, commas = true): (Header & { strong: boolean; rest: string }) | null {
  const t = text.trim();
  if (t.length > 130 || t.length < 5) return null;
  let m = SPACED.exec(t), strong = true;
  if (!m) { m = TIGHT.exec(t); strong = false; }
  if (!m) return null;
  let [, white, we, black, be, rest = ''] = m;
  rest = rest.trim();
  if (black.includes(',') && !commas) { const at = black.indexOf(','); rest = `${black.slice(at)} ${be ?? ''} ${rest}`.trim(); be = undefined as never; black = black.slice(0, at); }
  // "Smith – Jones London 1922": keep place words out of the name when a year follows.
  const words = black.split(/\s+/);
  if (words.length > 2 && !/^[,(]/.test(rest) && /^\d{4}\b/.test((be ?? '') + rest) && +(be ?? rest.slice(0, 4)) < 2100) {
    const keep = /\.$|^[A-Z]$/.test(words[0]) || words.length > 3 ? 2 : 1;
    rest = `${words.slice(keep).join(' ')} ${be ?? ''} ${rest}`.trim(); be = undefined as never; black = words.slice(0, keep).join(' ');
  } else if (be && +be >= 1700 && +be < 2100 && !we && !/^\s*[([]/.test(t.slice(t.lastIndexOf(be) - 1))) { rest = `${be} ${rest}`; be = undefined as never; }
  if (rest && !/^[,;:([.\d½]|^[A-E]\d\d\b|^\p{Lu}/u.test(rest)) return null;
  if (!okName(white) || !okName(black)) return null;
  if (/[a-z]{4,}[.?!]\s+[a-z]/.test(rest)) return null;
  const h: Header = { white: tidy(white), black: tidy(black), whiteElo: we, blackElo: be };
  if (rest) meta(rest, h);
  return { ...h, strong: strong || !!we || !!be, rest };
}

/** A lone player name on its own line ("Viswanathan Anand 2800"), for headers set on two lines. */
export function parseName(text: string): { name: string; elo?: string } | null {
  const m = new RegExp(`^(?:[□■○●]\\s*)?(${NAME})${ELO}\\s*[-–—]?$`, 'u').exec(text.trim());
  if (!m || !okName(m[1]) || !/\s|,/.test(m[1].trim()) || /\d/.test(m[1])) return null;
  return { name: tidy(m[1]), elo: m[2] };
}

const OPENING = /\b(Defen[cs]e|Opening|Gambit|Game|Lopez|López|Attack|Variation|System|Sicilian|Caro-Kann|French|English|Slav|Indian|Benoni|Catalan|Gr[uü]nfeld|Dutch|Scandinavian|Alekhine|Pirc|Modern|R[ée]ti|Tarrasch|Meran|Dragon|Najdorf)\b/;

/** Read event, place, date, round, ECO and opening from a header line. Returns false if it is prose. */
export function meta(line: string, h: Header): boolean {
  let t = line.replace(/\s*(?:\[[WB]\]|\(D\))(?=\s|$)/g, '').trim(); // side to move, diagram marker
  if (!t) return true;
  let used = false;
  const eco = /[([]?\b([A-E]\d\d)(?:\/[A-E]?\d\d)?\b[)\]]?/.exec(t);
  if (eco) { h.eco ??= eco[1]; t = t.replace(eco[0], ' '); used = true; }
  const res = /(?:^|\s)(1[-–]0|0[-–]1|½[-–]½)(?=\s|$)/.exec(t);
  if (res) { h.result ??= res[1].replace('–', '-').replace(/½/g, '1/2'); t = t.replace(res[1], ' '); used = true; }
  let d = /\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/.exec(t);
  if (d) { h.date ??= `${d[3]}.${d[2].padStart(2, '0')}.${d[1].padStart(2, '0')}`; t = t.replace(d[0], ' '); used = true; }
  d = /\b(?:([A-Z][a-z]+)\.?\s+(\d{1,2})(?:[-–]\d{1,2})?,?\s+((?:1[5-9]|20)\d\d)|(\d{1,2})\s+([A-Z][a-z]+)\.?,?\s+((?:1[5-9]|20)\d\d))\b/.exec(t);
  if (d) {
    const mi = MONTHS.indexOf((d[1] ?? d[5]).slice(0, 3).toLowerCase());
    if (mi >= 0) { h.date ??= `${d[3] ?? d[6]}.${String(mi + 1).padStart(2, '0')}.${(d[2] ?? d[4]).padStart(2, '0')}`; t = t.replace(d[0], ' '); used = true; }
  }
  const rd = /\((\d{1,2}(?:\.\d{1,2})?)\)|\b(?:Round|Rd\.?|Game)\s+(\d{1,2})\b/i.exec(t);
  if (rd) { h.round ??= rd[1] ?? rd[2]; t = t.replace(rd[0], ' '); used = true; }
  const y = /\b((?:1[5-9]|20)\d\d)\b/.exec(t);
  if (y) { h.date ??= `${y[1]}.??.??`; used = true; }
  t = t.replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/(,\s*)+/g, ', ').replace(/^[\s,;:.–-]+|[\s,;:–-]+$/g, '');
  if (t && OPENING.test(t) && !y) {
    // "Match, London, Ruy Lopez": the opening is the last part.
    const ps = t.split(/,\s*/), i = ps.findIndex((p) => OPENING.test(p));
    h.opening ??= ps.slice(i).join(', ').replace(/^[([]|[)\]]$/g, '');
    t = ps.slice(0, i).join(', '); used = true;
    if (t) h.event ??= t;
  } else if (t && (used || (t.length < 60 && /^\p{Lu}/u.test(t) && !/[.!?]$/.test(t)))) {
    const ev = t.replace(/,?\s*\b(?:1[5-9]|20)\d\d\b/, '').replace(/\(\s*\)/g, '').trim();
    if (ev && !h.event) h.event = ev; else if (ev && !h.site) h.site = ev;
    used = true;
  }
  return used;
}
