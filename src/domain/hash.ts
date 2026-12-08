export async function sha256Hex(daten: ArrayBuffer | Uint8Array): Promise<string> {
  const puffer = daten instanceof Uint8Array ? daten : new Uint8Array(daten);
  const digest = await crypto.subtle.digest('SHA-256', puffer as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
