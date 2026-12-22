// Phase 9 (task 119.2): menyaring daftar field Jira ke field yang dibutuhkan untuk ID.
// Murni: tanpa React, tanpa jaringan, tanpa mengubah input.

/** Potongan nama field yang dicari. Field cocok bila namanya memuat salah satu potongan ini. */
export const RELEVANT_FIELD_NAME_PARTS = [
  'Working Months',
  'Cucumber',
  'Test Type',
  'Expected Result',
  'Issue in epic',
  'Test Set',
  'Epic',
] as const;

/**
 * Mengembalikan field yang namanya memuat salah satu potongan. Pencocokan tidak membedakan huruf
 * besar kecil. Urutan input dipertahankan. Array baru dikembalikan, input tidak diubah.
 */
export function filterRelevantFields<T extends { name: string }>(
  fields: readonly T[],
  parts: readonly string[] = RELEVANT_FIELD_NAME_PARTS,
): T[] {
  const needles = parts.map((p) => p.toLowerCase());
  return fields.filter((field) => {
    const name = field.name.toLowerCase();
    return needles.some((needle) => name.includes(needle));
  });
}
