// Hash-based router: the site is served as static files, so the route lives after the '#',
// e.g. /pressor/#/scenarios?case=septic.

import { useEffect, useState } from 'preact/hooks';

export interface Location {
  path: string;
  query: URLSearchParams;
}

function read(): Location {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { path: normalise(path), query: new URLSearchParams(qs ?? '') };
}

/** '/pressor/evidence/', 'evidence', '#/evidence' → '/evidence' */
export function normalise(path: string): string {
  let p = path.replace(/^#/, '').replace(/^\/?pressor\//, '/');
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

export function href(route: string, query?: Record<string, string>): string {
  const [path, qs] = route.split('?');
  const q = new URLSearchParams(qs ?? '');
  if (query) for (const [k, v] of Object.entries(query)) q.set(k, v);
  const s = q.toString();
  return `#${normalise(path)}${s ? `?${s}` : ''}`;
}

export function navigate(route: string, query?: Record<string, string>) {
  window.location.hash = href(route, query);
}

export function useLocation(): Location {
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return loc;
}
