import type { PageText } from './core/layout';
import type { Issue, Skipped } from './core/convert';

export interface GameRow {
  id: number; white: string; black: string; event: string; date: string; result: string; page: number; endPage: number;
  plies: number; variationMoves: number; issues: Issue[]; diagrams: number; diagramsMatched: number; unplaced: number;
  status: 'ok' | 'check' | 'incomplete';
}
export interface Summary { rows: GameRow[]; skipped: Skipped[]; pages: number; emptyPages: number[]; descriptive: boolean }
export type ToWorker = { type: 'convert'; pages: PageText[] } | { type: 'write'; key: number; ids: number[]; comments: boolean; variations: boolean; source: string };
export type FromWorker = { type: 'progress'; done: number; total: number } | { type: 'result'; summary: Summary } | { type: 'text'; key: number; text: string } | { type: 'error'; message: string };
