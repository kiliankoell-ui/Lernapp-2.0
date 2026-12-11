import { useEffect, useRef, useState } from 'react';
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
    // iPadOS/iOS melden die Stimmen oft verzögert und ohne „voiceschanged“ – einige Sekunden nachfragen.
    let versuche = 0;
    const takt = setInterval(() => {
      laden();
      if (++versuche >= 20 || waehleStimme(s.getVoices())) clearInterval(takt);
    }, 250);
    return () => { clearInterval(takt); s.removeEventListener?.('voiceschanged', laden); };
  }, []);
  return stimme;
}

/** Knopf „Vorlesen“/„Stopp“. `text` wechselt mit Karte und Aufdecken; ein Wechsel beendet das laufende Vorlesen. */
export function VorlesenKnopf({ text }: { text: string }) {
  const stimme = useStimme();
  const [spricht, setSpricht] = useState(false);
  // Safari räumt eine Äußerung sonst evtl. vor dem Ende weg (dann kein „onend“ und teils gar kein Ton).
  const aeusserung = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => () => { const s = synth(); if (s?.speaking || s?.pending) s.cancel(); setSpricht(false); }, [text]);
  if (!stimme) return null;

  function umschalten() {
    const s = synth();
    if (!s || !stimme) return;
    if (spricht) { s.cancel(); setSpricht(false); return; }
    // Kein cancel() direkt vor speak(): iOS-Safari verschluckt das Vorlesen dann.
    if (s.speaking || s.pending) s.cancel();
    if (s.paused) s.resume();
    const u = new SpeechSynthesisUtterance(text);
    aeusserung.current = u;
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
