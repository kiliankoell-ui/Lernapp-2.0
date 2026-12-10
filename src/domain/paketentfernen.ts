import type { LernDb } from '../db/db';
import { glossarOhneKarten } from './glossar';
import { paketBildId, paketKarteId } from './kartenpaket';

export interface PaketUmfang { karten: number; ereignisse: number }

async function karteIdsDesPakets(d: LernDb, paketId: string): Promise<string[]> {
  return (await d.karten.where('paketId').equals(paketId).primaryKeys()) as string[];
}

/** Was „Entfernen“ mitlöschen würde – für die Rückfrage. */
export async function paketUmfang(d: LernDb, paketId: string): Promise<PaketUmfang> {
  const ids = await karteIdsDesPakets(d, paketId);
  const ereignisse = ids.length ? await d.lernereignisse.where('karteId').anyOf(ids).count() : 0;
  return { karten: ids.length, ereignisse };
}

/**
 * Entfernt ein importiertes Kartenpaket ganz von diesem Gerät: seine Karten samt Lernverlauf (Ereignisse, FSRS),
 * Widersprüche und Bilder; den Lernpfad nur, wenn keine anderen Karten mehr darin liegen. Die Unterlage (PDF) bleibt –
 * sie kann zu anderen Karten gehören. Ein späterer Lernstand-Import von einem anderen Gerät bringt das Paket zurück.
 */
export async function entfernePaket(d: LernDb, paketId: string): Promise<PaketUmfang> {
  const paket = await d.pakete.get(paketId);
  let umfang: PaketUmfang = { karten: 0, ereignisse: 0 };
  await d.transaction('rw', [d.karten, d.lernereignisse, d.fsrs, d.konflikte, d.bilder, d.lernpfade, d.pakete, d.glossar], async () => {
    const ids = await karteIdsDesPakets(d, paketId);
    const ereignisse = ids.length ? await d.lernereignisse.where('karteId').anyOf(ids).primaryKeys() : [];
    umfang = { karten: ids.length, ereignisse: ereignisse.length };
    if (ids.length) {
      await d.lernereignisse.bulkDelete(ereignisse);
      await d.fsrs.where('karteId').anyOf(ids).delete();
      await d.karten.bulkDelete(ids);
    }
    const praefix = paketKarteId(paketId, '');
    await d.konflikte.where('id').startsWith(praefix).delete();
    await d.bilder.where('id').startsWith(paketBildId(paketId, '')).delete();
    if (paket?.lernpfadId) {
      const rest = await d.karten.where('lernpfadId').equals(paket.lernpfadId).count();
      const anderesPaket = (await d.pakete.toArray()).some((p) => p.id !== paketId && p.lernpfadId === paket.lernpfadId);
      if (!rest && !anderesPaket) await d.lernpfade.delete(paket.lernpfadId);
    }
    await d.pakete.delete(paketId);
    await glossarOhneKarten(d, ids); // Glossar-Einträge, die nur an diesen Karten hingen
  });
  return umfang;
}
