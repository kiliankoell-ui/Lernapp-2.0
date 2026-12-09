import type { Karte, Seitentext } from '../db/typen';

// Erzeugte (erfundene) Massendaten für den Leistungstest (M15): 5.000 Karten, 2.000 Folien.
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

