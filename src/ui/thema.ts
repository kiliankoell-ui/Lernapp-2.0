import type { Einstellungen } from '../db/typen';

export function wendeThemaAn(dunkel: Einstellungen['dunkel']): void {
  const root = document.documentElement;
  if (dunkel === 'auto') root.removeAttribute('data-thema');
  else root.setAttribute('data-thema', dunkel === 'an' ? 'dunkel' : 'hell');
}
