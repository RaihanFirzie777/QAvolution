// src/utils/projectHeader.ts
// Phase 9 Requirement 16: teks header detail project (dua baris).
// Fungsi murni. Label mode dan status diterima sudah diterjemahkan oleh pemanggil.

/**
 * Baris 1: nama project. Baris 2: "<modeLabel> - <statusLabel> - <N> Test Case".
 * Label tidak di-hardcode ke bahasa tertentu. `tcCount` ditulis apa adanya sebagai angka.
 */
export function formatProjectHeaderLines(
  projectTitle: string,
  modeLabel: string,
  statusLabel: string,
  tcCount: number,
): readonly [string, string] {
  const line1 = projectTitle.trim();
  const line2 = `${modeLabel.trim()} - ${statusLabel.trim()} - ${tcCount} Test Case`;
  return [line1, line2];
}
