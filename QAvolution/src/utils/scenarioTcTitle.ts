// Judul header dropdown test case: "TC 01 - <judul scenario>" (Phase 8 task 22.1).

/** Nomor TC minimal dua digit: 1 -> "01", 12 -> "12", 100 -> "100". */
export function formatTcNumber(order: number): string {
  const n = Number.isFinite(order) && order > 0 ? Math.floor(order) : 0;
  return String(n).padStart(2, '0');
}

/** "TC 01 - Judul". Judul kosong menghasilkan "TC 01" saja. */
export function formatScenarioTcTitle(order: number, name: string | undefined | null): string {
  const title = (name ?? '').trim();
  const head = `TC ${formatTcNumber(order)}`;
  return title === '' ? head : `${head} - ${title}`;
}
