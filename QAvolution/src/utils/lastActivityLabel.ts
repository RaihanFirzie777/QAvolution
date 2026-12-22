// src/utils/lastActivityLabel.ts
// Phase 11 Part 3 findings: teks kolom "Terakhir diakses" di tabel project terbaru Dashboard. Fungsi murni.

/** Tanggal dan jam interaksi terakhir, masing-masing satu baris (kolom sempit). */
export type LastActivityLabel = { date: string; time: string };

/**
 * Format `iso` menurut `locale` (mis. "id" atau "en"): tanggal "5 Jan 2025" dan jam "14.30". Stempel yang tidak
 * terbaca dikembalikan apa adanya sebagai tanggal dengan jam kosong, supaya baris tetap tampil.
 */
export function formatLastActivity(iso: string, locale: string): LastActivityLabel {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: typeof iso === 'string' ? iso : '', time: '' };
  return {
    date: d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
  };
}
