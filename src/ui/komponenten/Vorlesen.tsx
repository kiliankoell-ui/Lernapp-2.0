import { useEffect, useState } from 'react';
import { waehleStimme } from '../../domain/vorlesen';

// Vorlesen (2026-12-11): Sprachausgabe des Browsers, nur mit einer deutschen Stimme, die auf dem Gerät liegt
// (iPhone/iPad/Mac und Windows haben solche). Ohne lokale Stimme erscheint kein Knopf – Netzstimmen würden den
// Kartentext an einen Server schicken.

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

export function useStimme(): SpeechSynthesisVoice | null {
  const [stimme, setStimme] = useState<SpeechSynthesisVoice | null>(() => waehleStimme(synth()?.getVoices() ?? []));
  useEffect(() => {
    const s = synth();
    if (!s) return;
    const laden = () => setStimme(waehleStimme(s.getVoices()));
    laden();
    s.addEventListener?.('voiceschanged', laden);
    return () => s.removeEventListener?.('voiceschanged', laden);
  }, []);
  return stimme;
}

/** Knopf „Vorlesen“/„Stopp“. `text` wechselt mit Karte und Aufdecken; ein Wechsel beendet das laufende Vorlesen. */
export function VorlesenKnopf({ text }: { text: string }) {
  const stimme = useStimme();
  const [spricht, setSpricht] = useState(false);
  useEffect(() => () => { synth()?.cancel(); setSpricht(false); }, [text]);
  if (!stimme) return null;

  function umschalten() {
    const s = synth();
    if (!s || !stimme) return;
    if (spricht) { s.cancel(); setSpricht(false); return; }
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = stimme;
    u.lang = stimme.lang;
    u.rate = 0.95;
    u.onend = () => setSpricht(false);
    u.onerror = () => setSpricht(false);
    setSpricht(true);
    s.speak(u);
  }

  return (
    <button className="knopf" onClick={umschalten} aria-pressed={spricht} data-testid="vorlesen">
      <span aria-hidden="true">{spricht ? '⏹ ' : '🔊 '}</span>{spricht ? 'Stopp' : 'Vorlesen'}
    </button>
  );
}
