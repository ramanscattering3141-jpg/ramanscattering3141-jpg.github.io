import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Cancelled, readPdf, type ReadProgress } from './pdf';
import type { FromWorker, GameRow, Summary, ToWorker } from './protocol';
import './style.css';

type Stage = { k: 'idle' } | { k: 'reading'; p: ReadProgress; since: number } | { k: 'parsing'; f: number } | { k: 'done'; s: Summary };
const LABEL = { ok: 'Complete', check: 'Check', incomplete: 'Incomplete' } as const;
const moves = (g: GameRow) => Math.ceil(g.plies / 2);
const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

function App() {
  const [stage, setStage] = useState<Stage>({ k: 'idle' });
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [ocr, setOcr] = useState(false);
  const [comments, setComments] = useState(true);
  const [variations, setVariations] = useState(true);
  const [off, setOff] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<'all' | GameRow['status']>('all');
  const [open, setOpen] = useState<number | null>(null);
  const [preview, setPreview] = useState('');
  const worker = useRef<Worker | null>(null);
  const abort = useRef<AbortController | null>(null);
  const waiting = useRef(new Map<number, (t: string) => void>());
  const key = useRef(0);

  const send = (m: ToWorker) => worker.current!.postMessage(m);
  const write = (ids: number[]) => new Promise<string>((res) => {
    const k = ++key.current;
    waiting.current.set(k, res);
    send({ type: 'write', key: k, ids, comments, variations, source: name.replace(/\.pdf$/i, '') });
  });

  const stop = () => { abort.current?.abort(); worker.current?.terminate(); worker.current = null; };
  const start = async (file: File) => {
    stop();
    const ac = abort.current = new AbortController();
    setName(file.name); setError(''); setOff(new Set()); setOpen(null); setFilter('all');
    const since = Date.now();
    setStage({ k: 'reading', p: { done: 0, total: 0, scanned: 0, ocr: false }, since });
    try {
      let ocrSince = 0;
      const pages = await readPdf(file, ocr, ac.signal, (p) => { if (p.ocr && !ocrSince) ocrSince = Date.now(); setStage({ k: 'reading', p, since: ocrSince || since }); });
      if (ac.signal.aborted) return;
      setStage({ k: 'parsing', f: 0 });
      const w = worker.current = new Worker(new URL('./convert.worker.ts', import.meta.url), { type: 'module' });
      w.onerror = (e) => { setError(e.message || 'The converter could not start.'); setStage({ k: 'idle' }); };
      w.onmessage = (e: MessageEvent<FromWorker>) => {
        const m = e.data;
        if (m.type === 'progress') setStage({ k: 'parsing', f: m.done / m.total });
        else if (m.type === 'result') setStage({ k: 'done', s: m.summary });
        else if (m.type === 'text') { waiting.current.get(m.key)?.(m.text); waiting.current.delete(m.key); }
        else { setError(`Something went wrong while reading the games: ${m.message}`); setStage({ k: 'idle' }); }
      };
      send({ type: 'convert', pages });
    } catch (e) {
      if (e instanceof Cancelled || ac.signal.aborted) return;
      setError((e as Error).message); setStage({ k: 'idle' });
    }
  };
  const cancel = () => { stop(); setStage({ k: 'idle' }); };
  useEffect(() => {
    const busy = stage.k === 'reading' || stage.k === 'parsing';
    const f = (e: BeforeUnloadEvent) => { if (busy) e.preventDefault(); };
    addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f);
  }, [stage.k]);

  const s = stage.k === 'done' ? stage.s : null;
  const chosen = useMemo(() => s?.rows.filter((g) => !off.has(g.id)).map((g) => g.id) ?? [], [s, off]);
  useEffect(() => { if (open === null || !s) return; let live = true; void write([open]).then((t) => { if (live) setPreview(t); }); return () => { live = false; }; }, [open, comments, variations, s]);

  const save = async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await write(chosen)], { type: 'application/x-chess-pgn' }));
    a.download = `${name.replace(/\.pdf$/i, '')}.pgn`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const pick = (files?: FileList | null) => { const f = files?.[0]; if (f) void start(f); };
  const count = (k: GameRow['status']) => s!.rows.filter((g) => g.status === k).length;
  const shown = s?.rows.filter((g) => filter === 'all' || g.status === filter) ?? [];
  const allOn = shown.length > 0 && shown.every((g) => !off.has(g.id));

  return (
    <main>
      <header>
        <h1>PDF to PGN</h1>
        <p>Give it a chess book. You get back its games in one PGN file, with the author's comments and variations. The PDF stays on your device.</p>
      </header>

      {(stage.k === 'idle' || stage.k === 'done') && (
        <label class={`drop${over ? ' over' : ''}${s ? ' small' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer?.files); }}>
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => { pick(e.currentTarget.files); e.currentTarget.value = ''; }} />
          <strong>{s ? 'Convert another PDF' : 'Choose a PDF'}</strong><span>or drop it here</span>
        </label>
      )}
      {stage.k === 'idle' && (
        <label class="opt"><input type="checkbox" checked={ocr} onChange={(e) => setOcr(e.currentTarget.checked)} />
          <span>Read the page images instead of the PDF's own text. Slow (a few seconds a page); try it if the first result is full of gaps.</span></label>
      )}
      {error && <p class="error" role="alert">{error}</p>}

      {(stage.k === 'reading' || stage.k === 'parsing') && <Progress stage={stage} name={name} cancel={cancel} />}

      {s && (
        <section aria-label="Result">
          <h2>{name}</h2>
          {s.rows.length === 0 ? <p>No games were found in {plural(s.pages, 'page')}. {s.descriptive ? 'The book uses old descriptive notation (P-K4), which is only partly supported.' : 'If the pages are scans with poor text, try again with "Read the page images".'}</p> : <>
            <p class="lead">{plural(s.rows.length, 'game')} from {plural(s.pages, 'page')}: {count('ok')} complete{count('check') > 0 && <>, {count('check')} to check</>}{count('incomplete') > 0 && <>, {count('incomplete')} incomplete</>}.</p>
            {s.descriptive && <p class="note">This book uses old descriptive notation (P-K4). Support for it is partial, so expect gaps.</p>}
            {s.emptyPages.length > 0 && s.emptyPages.length > s.pages * 0.1 && <p class="note">{plural(s.emptyPages.length, 'page')} had no readable text.</p>}
            <div class="bar">
              <button class="primary" disabled={!chosen.length} onClick={() => void save()}>Download PGN ({plural(chosen.length, 'game')})</button>
              <label><input type="checkbox" checked={comments} onChange={(e) => setComments(e.currentTarget.checked)} /> Comments</label>
              <label><input type="checkbox" checked={variations} onChange={(e) => setVariations(e.currentTarget.checked)} /> Variations</label>
              <label class="show">Show <select value={filter} onChange={(e) => setFilter(e.currentTarget.value as never)}>
                <option value="all">all games</option><option value="ok">complete</option><option value="check">to check</option><option value="incomplete">incomplete</option></select></label>
            </div>
            <table>
              <thead><tr><th><input type="checkbox" aria-label="Include all shown games" checked={allOn} onChange={() => setOff((o) => { const n = new Set(o); for (const g of shown) if (allOn) n.add(g.id); else n.delete(g.id); return n; })} /></th><th>Game</th><th class="wide">Event</th><th class="num">Moves</th><th>Result</th><th class="num">Page</th><th>Status</th></tr></thead>
              <tbody>{shown.map((g) => <>
                <tr key={g.id} class={off.has(g.id) ? 'off' : ''}>
                  <td><input type="checkbox" aria-label={`Include ${g.white} – ${g.black}`} checked={!off.has(g.id)} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(g.id)) n.add(g.id); return n; })} /></td>
                  <td><button class="link" aria-expanded={open === g.id} onClick={() => { setPreview(''); setOpen(open === g.id ? null : g.id); }}>{g.white === '?' && g.black === '?' ? 'No players named' : `${g.white} – ${g.black}`}</button></td>
                  <td class="wide">{[g.event, g.date].filter((x) => x && x !== '????').join(', ')}</td><td class="num">{moves(g)}</td><td>{g.result === '1/2-1/2' ? '½–½' : g.result.replace('-', '–')}</td><td class="num">{g.page}</td>
                  <td><span class={`chip ${g.status}`}>{LABEL[g.status]}</span></td>
                </tr>
                {open === g.id && <tr key={`d${g.id}`} class="detail"><td colSpan={7}>
                  {g.issues.length > 0 && <ul>{g.issues.map((i) => <li>Page {i.page}, move {Math.ceil(i.ply / 2)}: {i.message}.</li>)}</ul>}
                  {!g.issues.length && g.status === 'check' && <p>Read from a scan or damaged text. Compare it with page {g.page}.</p>}
                  {g.diagrams > 0 && <p>{g.diagramsMatched} of {plural(g.diagrams, 'printed diagram')} match a position in this game.</p>}
                  <pre>{preview || 'Loading…'}</pre></td></tr>}
              </>)}</tbody>
            </table>
          </>}
          {s.skipped.length > 0 && <details><summary>{plural(s.skipped.length, 'position')} left out</summary>
            <ul>{s.skipped.map((x) => <li>Page {x.page}, {x.title}: {x.reason}.</li>)}</ul></details>}
        </section>
      )}

      {stage.k === 'idle' && <section class="about">
        <h2>What to expect</h2>
        <p>Every move is played out on a board while the book is read, so the PGN contains only legal moves. Where a game can't be followed, the rest of its text is kept as a comment and the game is marked incomplete, with the page number.</p>
        <p>It works best on PDFs made from a typeset book. Scans take longer and need checking, especially when the pieces are printed as little figures. Old descriptive notation (P-K4) is only partly supported. Puzzles are included when their diagram can be read.</p>
      </section>}
    </main>
  );
}

function Progress({ stage, name, cancel }: { stage: Extract<Stage, { k: 'reading' | 'parsing' }>; name: string; cancel: () => void }) {
  let label = 'Opening the PDF', f = 0, eta = '';
  if (stage.k === 'parsing') { label = 'Working out the games'; f = stage.f; }
  else if (stage.p.total) {
    f = stage.p.done / stage.p.total;
    label = stage.p.ocr ? `Reading scanned page ${stage.p.done} of ${stage.p.total}` : `Reading page ${stage.p.done} of ${stage.p.total}`;
    const left = (Date.now() - stage.since) / 1000 * (1 - f) / Math.max(f, 0.001);
    if (stage.p.done >= 4 && left > 8) eta = left > 90 ? `about ${Math.round(left / 60)} min left` : `about ${Math.round(left / 5) * 5} s left`;
  }
  return <section class="work" aria-live="polite"><h2>{name}</h2><progress max={1} value={f} aria-label={label} /><p>{label}{eta && `, ${eta}`}</p><button onClick={cancel}>Cancel</button></section>;
}

render(<App />, document.getElementById('app')!);
