import { useSyncExternalStore } from 'react';

// Hash-Router: #/heute, #/dokument/abc?seite=18 – braucht keine Server-Rewrites (GitHub Pages).
export interface Route {
  pfad: string[];
  query: URLSearchParams;
}

export function parseHash(hash: string): Route {
  const roh = hash.replace(/^#\/?/, '');
  const [pfadTeil = '', queryTeil = ''] = roh.split('?');
  const pfad = pfadTeil.split('/').filter(Boolean).map(decodeURIComponent);
  return { pfad: pfad.length ? pfad : ['heute'], query: new URLSearchParams(queryTeil) };
}

function abonnieren(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(abonnieren, () => window.location.hash, () => '');
  return parseHash(hash);
}

export function link(...teile: (string | number)[]): string {
  return '#/' + teile.map((t) => encodeURIComponent(String(t))).join('/');
}

export function navigiere(ziel: string): void {
  window.location.hash = ziel.startsWith('#') ? ziel.slice(1) : ziel;
}
