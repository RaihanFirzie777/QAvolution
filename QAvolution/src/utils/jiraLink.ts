// src/utils/jiraLink.ts
// Requirement 88.1: field Jira pada test case menerima link Jira, contoh
// https://jira.bri.co.id/browse/SQABRIMO26-8934. Validasi ringan: nilai kosong diperbolehkan,
// nilai yang diisi harus berawalan https:// dan memuat /browse/.
// Data lama (Phase 4) menyimpan kunci Jira seperti SQABRIMO26-7385; kunci itu tetap dibaca agar data tidak hilang.

const LEGACY_JIRA_KEY_PATTERN = /^[A-Z][A-Z0-9_]+-\d+$/;

/** Link Jira yang diterima: berawalan https:// dan memuat /browse/. Nilai sudah di-trim oleh pemanggil. */
export function isJiraLink(value: string): boolean {
  return value.startsWith('https://') && value.includes('/browse/');
}

/** Kunci Jira bentuk lama (Phase 4). Hanya untuk membaca data tersimpan, bukan untuk input baru. */
export function isLegacyJiraKey(value: string): boolean {
  return LEGACY_JIRA_KEY_PATTERN.test(value);
}
