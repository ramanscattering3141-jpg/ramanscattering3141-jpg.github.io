// PDF pages -> positioned text. Pages without text are read with OCR. Everything runs in the browser.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, type Worker as Ocr } from 'tesseract.js';
import type { Item, PageText } from './core/layout';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const vendor = (p: string) => new URL(`../chess-vendor/${p}`, location.href.replace(/[?#].*$/, '')).href;

export interface ReadProgress { done: number; total: number; scanned: number; ocr: boolean }
export class Cancelled extends Error {}

export async function readPdf(file: File, forceOcr: boolean, signal: AbortSignal, onProgress: (p: ReadProgress) => void): Promise<PageText[]> {
  const head = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer());
  if (!head.includes('%PDF-')) throw new Error('This is not a PDF file.');
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()), enableXfa: false, cMapUrl: vendor('pdfjs/cmaps/'), cMapPacked: true, standardFontDataUrl: vendor('pdfjs/standard_fonts/'),
    // Real font names: they tell the game (bold) from the analysis, and identify diagram fonts.
    fontExtraProperties: true,
  });
  let doc: pdfjs.PDFDocumentProxy;
  try { doc = await task.promise; } catch (e) {
    throw new Error((e as Error).name === 'PasswordException' ? 'This PDF is protected with a password. Remove the password first.' : `The PDF could not be opened: ${(e as Error).message}`);
  }
  const out: PageText[] = [], scans: number[] = [], total = doc.numPages;
  try {
    const names = new Map<string, string>();
    let next = 1, done = 0;
    const read = async () => {
      while (next <= total) {
        if (signal.aborted) throw new Cancelled();
        const n = next++, page = await doc.getPage(n), vp = page.getViewport({ scale: 1 });
        const p: PageText = { page: n, width: vp.width, height: vp.height, items: forceOcr ? [] : await textItems(page, names) };
        out[n - 1] = p;
        if (p.items.reduce((a, i) => a + i.s.trim().length, 0) < 20 && (forceOcr || await hasImage(page))) scans.push(n);
        page.cleanup();
        if (++done % 4 === 0 || done === total) onProgress({ done, total, scanned: scans.length, ocr: false });
      }
    };
    await Promise.all([read(), read(), read(), read()]);
    scans.sort((x, y) => x - y);
    if (scans.length) await ocrPages(doc, scans, out, signal, onProgress);
    return out;
  } finally { void task.destroy(); }
}

async function textItems(page: pdfjs.PDFPageProxy, names: Map<string, string>): Promise<Item[]> {
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent(), out: Item[] = [];
  // Font names only become known when a page's drawing list is built, which is slow: do it for new fonts only.
  if (tc.items.some((t) => 'fontName' in t && t.str && !names.has(t.fontName))) await page.getOperatorList();
  for (const t of tc.items) {
    if (!('str' in t) || !t.str) continue;
    let font = names.get(t.fontName);
    if (font === undefined) {
      font = t.fontName;
      try { font = (page.commonObjs.get(t.fontName) as { name?: string }).name ?? font; } catch { /* font not loaded: its id still tells fonts apart */ }
      names.set(t.fontName, font);
    }
    const m = pdfjs.Util.transform(vp.transform, t.transform) as number[];
    if (Math.abs(m[1]) > Math.abs(m[0])) continue; // sideways text
    out.push({ s: t.str, x: m[4], y: m[5], w: t.width, h: Math.hypot(m[2], m[3]), font });
  }
  return out;
}

async function hasImage(page: pdfjs.PDFPageProxy): Promise<boolean> {
  const ops = await page.getOperatorList(), O = pdfjs.OPS;
  return ops.fnArray.some((f) => f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject || f === O.paintImageXObjectRepeat);
}

async function ocrPages(doc: pdfjs.PDFDocumentProxy, pages: number[], out: PageText[], signal: AbortSignal, onProgress: (p: ReadProgress) => void) {
  const count = Math.min(pages.length, 4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
  const workers: Ocr[] = [];
  let next = 0, done = 0;
  onProgress({ done, total: pages.length, scanned: pages.length, ocr: true });
  const run = async () => {
    const w = await createWorker('eng', 1, { workerPath: vendor('tesseract/worker.min.js'), corePath: vendor('tesseract/'), langPath: vendor('tesseract/lang/'), gzip: true, workerBlobURL: false });
    workers.push(w);
    while (next < pages.length) {
      if (signal.aborted) throw new Cancelled();
      const n = pages[next++], page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 });
      const scale = Math.min(4.2, 2000 / Math.min(v1.width, v1.height) * 0.78), vp = page.getViewport({ scale });
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.floor(vp.width), height: Math.floor(vp.height) });
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      const { data } = await w.recognize(canvas, {}, { blocks: true, text: false });
      const items: Item[] = [];
      for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) {
        const base = l.baseline ? (l.baseline.y0 + l.baseline.y1) / 2 : l.bbox.y1;
        const h = ((l as { rowAttributes?: { rowHeight: number } }).rowAttributes?.rowHeight ?? l.bbox.y1 - l.bbox.y0) * 0.8;
        for (const x of l.words) items.push({ s: x.text, x: x.bbox.x0 / scale, y: base / scale, w: (x.bbox.x1 - x.bbox.x0) / scale, h: h / scale, font: 'ocr' });
      }
      out[n - 1] = { ...out[n - 1], items, ocr: true };
      canvas.width = canvas.height = 0;
      page.cleanup();
      onProgress({ done: ++done, total: pages.length, scanned: pages.length, ocr: true });
    }
  };
  try { await Promise.all(Array.from({ length: count }, run)); } finally { for (const w of workers) void w.terminate(); }
}
