/** Bietet Bytes als Datei zum Speichern an (Download-Link). */
export function herunterladen(d: { dateiname: string; mime: string; bytes: Uint8Array | string }): void {
  const url = URL.createObjectURL(new Blob([d.bytes as BlobPart], { type: d.mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = d.dateiname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
