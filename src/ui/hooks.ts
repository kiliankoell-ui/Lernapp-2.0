import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { ladeEinstellungen, STANDARD_EINSTELLUNGEN } from '../db/db';
import type { Einstellungen } from '../db/typen';

export function useEinstellungen(): Einstellungen {
  return useLiveQuery(() => ladeEinstellungen(), [], STANDARD_EINSTELLUNGEN);
}

export function useBreit(grenze = 900): boolean {
  const abfrage = `(min-width: ${grenze}px)`;
  const [breit, setBreit] = useState(() => window.matchMedia?.(abfrage).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(abfrage);
    if (!mq) return;
    const f = () => setBreit(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [abfrage]);
  return breit;
}
