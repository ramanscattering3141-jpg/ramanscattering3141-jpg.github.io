import { convert, type Game } from './core/convert';
import { writeAll } from './core/write';
import type { FromWorker, GameRow, ToWorker } from './protocol';

let games: Game[] = [];
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  try {
    if (m.type === 'write') { post({ type: 'text', key: m.key, text: writeAll(m.ids.map((i) => games[i]), m, m.source) }); return; }
    const r = convert(m.pages, (done, total) => post({ type: 'progress', done, total }));
    games = r.games;
    const scanned = new Set(m.pages.filter((p) => p.ocr).map((p) => p.page));
    const rows = games.map((g, id): GameRow => ({
      id, white: g.header.white, black: g.header.black, event: g.header.event ?? '', date: g.header.date?.slice(0, 4) ?? '', result: g.result, page: g.page, endPage: g.endPage,
      plies: g.plies, variationMoves: g.variationMoves, issues: g.issues, diagrams: g.diagrams, diagramsMatched: g.diagramsMatched, unplaced: g.unplaced,
      // Anything read with allowance for damaged print, or from a scan, deserves a look.
      status: !g.complete ? 'incomplete' : g.issues.length || g.repaired || scanned.has(g.page) || (g.diagrams > 1 && g.diagramsMatched < g.diagrams / 2) ? 'check' : 'ok',
    }));
    post({ type: 'result', summary: { rows, skipped: r.skipped, pages: r.pages, emptyPages: r.emptyPages, descriptive: r.descriptive } });
  } catch (err) { post({ type: 'error', message: (err as Error).message }); }
};
