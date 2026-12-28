import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { START, fromFen, legal, play, san, toFen, type Pos } from '../../src/pdf2pgn/core/board';
import { decodeDiagram, type Item, type PageText } from '../../src/pdf2pgn/core/layout';
import { convert } from '../../src/pdf2pgn/core/convert';
import { writeGame } from '../../src/pdf2pgn/core/write';
import { parsePair } from '../../src/pdf2pgn/core/headers';
import { fuzzyReadings } from '../../src/pdf2pgn/core/fuzzy';
import { Glyphs } from '../../src/pdf2pgn/core/notation';

/** Lines of text -> a page. "*bold*" switches font; a leading "¶" indents; "" leaves a gap. */
function page(n: number, lines: string[], font = 'Body'): PageText {
  const items: Item[] = [];
  lines.forEach((raw, i) => {
    let x = raw.startsWith('¶') ? 62 : 50;
    raw.replace(/^¶/, '').split('*').forEach((s, k) => {
      if (!s) return;
      items.push({ s, x, y: 80 + i * 12, w: s.length * 5, h: 10, font: k % 2 ? `${font}-Bold` : font });
      x += s.length * 5;
    });
  });
  return { page: n, width: 500, height: 800, items };
}
const pgn = (lines: string[], i = 0) => writeGame(convert([page(1, lines)]).games[i], { comments: true, variations: true });
const body = (s: string) => s.split('\n\n')[1].replace(/\s+/g, ' ').trim();

describe('rules', () => {
  const perft = (p: Pos, d: number): number => (d === 0 ? 1 : legal(p).reduce((a, m) => a + perft(play(p, m), d - 1), 0));
  it('counts positions correctly', () => {
    expect(perft(fromFen(START), 3)).toBe(8902);
    expect(perft(fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 3)).toBe(97862);
    expect(perft(fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 4)).toBe(43238);
    expect(perft(fromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3)).toBe(9467);
  });
  it('writes the same SAN and positions as chess.js', () => {
    let seed = 7;
    for (let g = 0; g < 8; g++) {
      const c = new Chess(); let p = fromFen(START);
      for (let i = 0; i < 80 && !c.isGameOver(); i++) {
        const mine = legal(p).map((m) => san(p, m)).sort();
        expect(mine).toEqual(c.moves().sort());
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const s = mine[seed % mine.length];
        p = play(p, legal(p).find((m) => san(p, m) === s)!); c.move(s);
        expect(toFen(p).split(' ').slice(0, 3)).toEqual(c.fen().split(' ').slice(0, 3));
      }
    }
  });
});

describe('books with a bold main line', () => {
  const out = pgn([
    '*Yuri Razuvaev – Vladimir Goldin*', 'Moscow 1966',
    '*1.d4 ¤f6 2.c4 e6 3.¤f3 c5 4.e3 cxd4 5.exd4*', '*d5 6.¤c3 ¥e7 7.¥d3 0–0 8.0–0 ¤c6 9.a3*', '*dxc4 10.¥xc4 ¤d5 11.¦e1 ¤xc3 12.bxc3 b6*',
    '*13.h4! ¥b7 14.¤g5 ¤a5 15.£h5 ¥xg5*', '*16.¥xg5 £d6 17.¥f6!*',
    '¶Shades of some games by Alekhine.', '*17...£f4*',
    '¶On 17...gxf6, White would continue 18.¥d3', 'f5 19.£g5† ¢h8, with advantage.',
    '¶The tempting 17...£c6 would be met by', '18.d5! exd5 (18...£xc4 19.£g5) 19.¥d3, with a', 'strong attack.',
    '*18.¥d3 g6 1–0*',
  ]);
  it('reads the header', () => { expect(out).toContain('[White "Yuri Razuvaev"]'); expect(out).toContain('[Event "Moscow"]'); expect(out).toContain('[Date "1966.??.??"]'); });
  it('separates game, side lines and comments', () => {
    expect(body(out)).toContain('17. Bf6 $1 {Shades of some games by Alekhine.} 17... Qf4 ({On} 17... gxf6 {White would continue} 18. Bd3 f5 19. Qg5+ Kh8 {with advantage.})');
    expect(body(out)).toContain('({The tempting} 17... Qc6 {would be met by} 18. d5 $1 exd5 (18... Qxc4 19. Qg5) 19. Bd3 {with a strong attack.}) 18. Bd3 g6 1-0');
  });
  it('gives PGN that chess.js accepts', () => { const c = new Chess(); c.loadPgn(out); expect(c.history()).toHaveLength(36); });
});

describe('books in a single font', () => {
  it('keeps prose, brackets and moves apart', () => {
    const b = body(pgn(['Smith – Jones, London 1922', '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 (4.Bxc6 dxc6 5.0-0 is quiet) 4...Nf6 5.0-0', 'The knight on c6 is pinned no more, and the', 'd5-square matters. 5...Be7 6.Re1 b5 7.Bb3 d6 1/2-1/2']));
    expect(b).toBe('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 (4. Bxc6 dxc6 5. O-O {is quiet}) 4... Nf6 5. O-O {The knight on c6 is pinned no more, and the d5-square matters.} 5... Be7 6. Re1 b5 7. Bb3 d6 1/2-1/2');
  });
  it('reads German piece letters', () => expect(body(pgn(['Lasker – Tarrasch, Berlin 1908', '1.e4 e5 2.Sf3 Sc6 3.Lb5 a6 4.Lxc6 dxc6 5.Sc3 Lc5 6.d3 Lg4 7.Le3 Dd6 1-0']))).toContain('5. Nc3 Bc5 6. d3 Bg4 7. Be3 Qd6 1-0'));
  it('reads clean descriptive notation', () => {
    const line = '1. P-K4 P-K4 2. Kt-KB3 Kt-QB3 3. B-Kt5 P-QR3 4. B-R4 Kt-B3 5. O-O B-K2 6. R-K1 P-QKt4 7. B-Kt3 P-Q3 8. P-B3 O-O';
    const r = convert([page(1, ['Capablanca – Marshall, New York 1918', line, ...Array(3).fill(line)])]);
    expect(r.descriptive).toBe(true);
    expect(body(writeGame(r.games[0], { comments: false, variations: false }))).toContain('7. Bb3 d6 8. c3 O-O');
  });
});

describe('comment placement', () => {
  const g = (pages: string[][]) => writeGame(convert(pages.map((l, i) => page(i + 1, l))).games[0], { comments: true, variations: true });
  const head = ['*01.02 Smith – Jones*', 'London 1922 [W] (D)', '*1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.0-0 Be7 6.Re1 b5 7.Bb3 d6 8.c3 0-0*'];
  it('reads chapter-style game numbers and leaves markers out of the event', () => {
    const out = g([[...head, '*1-0*']]);
    expect(out).toContain('[White "Smith"]'); expect(out).toMatch(/\[Event "London"\]/);
  });
  it('puts each comment on the move it follows', () => {
    expect(body(g([[...head, '¶A quiet move that prepares the advance in the centre.', '*9.h3*', '¶White stops the pin on the knight.', '*9...Na5 10.Bc2 c5 1-0*']])))
      .toContain('O-O {A quiet move that prepares the advance in the centre.} 9. h3 {White stops the pin on the knight.} 9... Na5 10. Bc2 c5 1-0');
  });
  it('keeps a side line together over a page break', () => {
    expect(body(g([[...head, '*9.h3*', '¶Also possible was 9.d4 Bg4 10.Be3 exd4 with a sharp'], ['position.', '*9...Na5 10.Bc2 c5 1-0*']])))
      .toContain('9. h3 ({Also possible was} 9. d4 Bg4 10. Be3 exd4 {with a sharp position.}) 9... Na5');
  });
});

describe('honesty about damage', () => {
  it('reports a repaired move', () => {
    const r = convert([page(1, ['A. Smith – B. Jones, London 1922', '*1.e4 e5 2.Nf3 Nc6 3.Bb6 a6 4.Ba4 Nf6 5.0-0 Be7 6.Re1 b5 7.Bb3 1-0*'])]);
    expect(r.games[0].plies).toBe(13);
    expect(r.games[0].issues[0]).toMatchObject({ kind: 'repaired' });
  });
  it('marks a game with missing moves incomplete and keeps its text', () => {
    const g = convert([page(1, ['A. Smith – B. Jones, London 1922', '*1.e4 e5 2.Nf3 Nc6 3.Bb5 a6*', '*14.Rad1 Qc7 15.Nf5 Bxf5 16.exf5 Rfe8 1-0*'])]).games[0];
    expect(g.complete).toBe(false);
    expect(writeGame(g, { comments: true, variations: true })).toMatch(/\{14\.Rad1 Qc7 15\.Nf5/);
  });
  it('compares scanned moves with the legal ones', () => {
    const p = fromFen('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1');
    const top = (s: string) => san(p, fuzzyReadings(p, s, new Glyphs())[0].mv);
    expect(top('Bcs')).toBe('Bc5'); expect(top('Nf6')).toBe('Nf6'); expect(top('N£6')).toBe('Nf6');
  });
});

describe('headers and diagrams', () => {
  it('parses the usual header styles', () => {
    expect(parsePair('(126) Matulovic,Milan – Fischer')).toMatchObject({ white: 'Matulovic, Milan', black: 'Fischer' });
    expect(parsePair('A.Fedorov (2600) – P.H.Nielsen (2515) C35')).toMatchObject({ white: 'A.Fedorov', whiteElo: '2600', blackElo: '2515', eco: 'C35' });
    expect(parsePair('Blackburne-Lasker, Match, London (1),', false)).toMatchObject({ white: 'Blackburne', black: 'Lasker', round: '1' });
    expect(parsePair('The bishop – a strong piece – controls it')).toBeNull();
  });
  it('decodes chess-font diagrams', () => {
    expect(decodeDiagram(['{w1w4w4wD}', '{DwDwgpiw}', '{pDnDbhp0}', '{Dp0w0wDw}', '{PDwDPDwD}', '{Dw)wHNDP}', '{w)BGQ)PD}', '{DwDR$wIw}'])).toBe('1q1r1r2/4bpk1/p1n1bnpp/1pp1p3/P3P3/2P1NN1P/1PBBQPP1/3RR1K1');
    expect(decodeDiagram(['T_L_.tM_', 'jJ_SdJl.', '._J_J_Jj', '_._._._.', '._IiN_._', '_._._Ni.', 'Ii._QiBi', 'r._._Rk.'])).toBe('r1b2rk1/pp1nqpb1/2p1p1pp/8/2PPN3/5NP1/PP2QPBP/R4RK1');
  });
});
