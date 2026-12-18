// Small shared pieces. Nothing here knows any physiology.

import type { ComponentChildren } from 'preact';
import { citation, doiUrl, pubmedUrl, ref } from '../content/refs';

export function Card(props: { title?: string; right?: ComponentChildren; children: ComponentChildren; class?: string }) {
  return (
    <section class={`card ${props.class ?? ''}`}>
      {props.title && (
        <h2 class="card-title">
          <span>{props.title}</span>
          {props.right && (
            <>
              <span style="flex:1" />
              {props.right}
            </>
          )}
        </h2>
      )}
      {props.children}
    </section>
  );
}

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onInput: (v: number) => void;
  format?: (v: number) => string;
  hint?: string;
}) {
  const shown = props.format ? props.format(props.value) : props.value.toFixed(2);
  return (
    <div class="slider">
      <span class="name" title={props.hint}>
        {props.label}
      </span>
      <span class="read">{shown}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        aria-label={props.label}
        onInput={(e) => props.onInput(Number((e.target as HTMLInputElement).value))}
      />
    </div>
  );
}

export function Seg<T extends string | number>(props: {
  options: Array<{ value: T; label: string; title?: string }>;
  value: T;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <div class="seg" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          aria-pressed={o.value === props.value}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A clickable primary source. `id` is a key into content/refs.ts. */
export function RefLink(props: { id: string; short?: boolean }) {
  const r = ref(props.id);
  const label = props.short ? (r.shortName ?? `${r.authors.split(' ')[0]} ${r.year}`) : citation(r);
  return (
    <a href={pubmedUrl(r)} target="_blank" rel="noreferrer noopener" title={citation(r)}>
      {label}
    </a>
  );
}

/** A full reference line with both links. */
export function RefLine(props: { id: string }) {
  const r = ref(props.id);
  const doi = doiUrl(r);
  return (
    <div class="refline">
      {citation(r)}{' '}
      <a href={pubmedUrl(r)} target="_blank" rel="noreferrer noopener">
        PMID {r.pmid}
      </a>
      {doi && (
        <>
          {' · '}
          <a href={doi} target="_blank" rel="noreferrer noopener">
            doi
          </a>
        </>
      )}
    </div>
  );
}

export function RefList(props: { ids: string[]; title?: string }) {
  const seen = new Set<string>();
  const ids = props.ids.filter((id) => (seen.has(id) ? false : (seen.add(id), true)));
  return (
    <div class="stack" style="gap:4px">
      {props.title && <div class="card-title" style="margin-bottom:0">{props.title}</div>}
      {ids.map((id) => (
        <RefLine key={id} id={id} />
      ))}
    </div>
  );
}

export function Pill(props: { kind?: string; children: ComponentChildren; title?: string }) {
  return (
    <span class={`pill ${props.kind ?? ''}`} title={props.title}>
      {props.children}
    </span>
  );
}

export function Disclaimer(props: { children?: ComponentChildren }) {
  return (
    <div class="disclaimer">
      <strong>Educational simulator.</strong> {props.children ?? (
        <>
          The patient here is a simplified mathematical model, not a person. The numbers it produces are
          illustrative of physiological relationships; they are not validated clinical predictions and must
          not be used to guide the treatment of any patient.
        </>
      )}
    </div>
  );
}

/** Simulation clock, mm:ss. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function Field(props: { label: string; children: ComponentChildren }) {
  return (
    <>
      <label>{props.label}</label>
      <span class="row" style="gap:6px">
        {props.children}
      </span>
    </>
  );
}
