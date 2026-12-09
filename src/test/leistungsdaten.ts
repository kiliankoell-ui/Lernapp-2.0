import type { Ablaufplan, Karte, Seitentext } from '../db/typen';

// Erzeugte (erfundene) Massendaten für den Leistungstest (M15): 5.000 Karten, 2.000 Folien;
// Phase 3 (M22): zusätzlich 300 Fälle und 50 Ablaufpläne.
const ORGANE = ['Ösophagus', 'Magen', 'Duodenum', 'Jejunum', 'Ileum', 'Kolon', 'Rektum', 'Leber', 'Galle', 'Pankreas'];
const WOERTER = ['Schleimhaut', 'Muskelschicht', 'Arterie', 'Vene', 'Nerv', 'Enzym', 'Sekret', 'Resorption', 'Peristaltik', 'Sphinkter',
  'Lymphknoten', 'Serosa', 'Mukosa', 'Zotten', 'Krypten', 'Drüse', 'Faszie', 'Instrument', 'Naht', 'Klemme'];
const w = (i: number, n: number) => Array.from({ length: n }, (_, j) => WOERTER[(i * 7 + j * 3) % WOERTER.length]).join(' ');

export function erzeugeKarten(n: number): Karte[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `perf/${i}`, lernpfadId: 'perf', stationId: `s${i % 20}`, typ: 'basic', vorne: `Was gilt für ${ORGANE[i % 10]} Nr. ${i}? ${w(i, 6)}`,
    hinten: w(i + 1, 12), quelle: { dokumentDateiname: 'perf.pdf', seiten: [1 + (i % 2000)] }, herkunft: 'hand',
    status: i % 7 === 0 ? 'vorgeschlagen' : 'geprueft', geaendertAm: '2026-12-01T10:00:00.000Z',
  }));
}

export function erzeugeSeitentexte(n: number): Seitentext[] {
  return Array.from({ length: n }, (_, i) => {
    const zeilen = [`${ORGANE[i % 10]} – Folie ${i + 1}`, ...Array.from({ length: 8 }, (_, j) => w(i + j, 9))];
    return { id: `perfdok#${i + 1}`, dokumentId: 'perfdok', seite: i + 1, zeilen, text: zeilen.join('\n') };
  });
}


/** Fall-Karten (M19) in Lernpfad „perf-faelle“, je 3 Leitfragen; SP 3/4/6 im Wechsel, jede 10. eine Reflexionsfrage. */
export function erzeugeFaelle(n: number): Karte[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `perf-fall/${i}`, lernpfadId: 'perf-faelle', stationId: `f${i % 10}`, typ: 'fall' as const,
    vorne: `Erfundener Fall ${i}: ${w(i, 14)}`,
    leitfragen: [`Was ist bei ${ORGANE[i % 10]} zu beachten?`, `Welche Instrumente? ${w(i, 3)}`, `Welche Risiken? ${w(i + 2, 3)}`],
    erwartung: [[w(i, 3), w(i + 1, 3)], [w(i + 2, 2), w(i + 3, 2), w(i + 4, 2)], [w(i + 5, 3)]],
    schwerpunkte: [[3, 4, 6][i % 3]!], ...(i % 10 === 9 ? { fallArt: 'reflexion' as const } : {}),
    quelle: { dokumentDateiname: '', seiten: [] }, herkunft: 'hand' as const, status: 'geprueft' as const, geaendertAm: '2026-12-01T10:00:00.000Z',
  }));
}

/** Ablaufpläne (M20): 5 Abschnitte à 8 Zeilen, jeder 5. ein Muster, jeder 4. eine Fallvorstellung. */
export function erzeugeAblaufplaene(n: number): Ablaufplan[] {
  const abschnitte = ['praeop', 'intraop', 'postop', 'hygiene', 'risiken'];
  return Array.from({ length: n }, (_, i) => ({
    id: `perf-plan-${i}`, titel: `Plan ${i} – ${ORGANE[i % 10]}`, eingriff: `Erfundener Eingriff ${i}`, muster: i % 5 === 0,
    art: i % 4 === 3 ? 'fallvorstellung' as const : 'ablaufplan' as const,
    abschnitte: abschnitte.map((a, j) => ({ id: a, titel: a, zeilen: Array.from({ length: 8 }, (_, z) => ({ id: `z${z}`, text: w(i + j + z, 5) })) })),
    geaendertAm: '2026-12-01T10:00:00.000Z',
  }));
}
