// Phase 10 Part 3: mengambil key issue Jira dari link atau teks yang ditempel (Requirement 12.1).
// Menerima `.../browse/KEY`, `...?selectedIssue=KEY`, atau key saja (huruf besar atau kecil, spasi di tepi
// diabaikan). Hanya mengambil key; host tidak diperiksa karena key dipakai pada host Jira yang tetap.
// Tanpa React, tanpa import native, tanpa global `URL`, dan tanpa jaringan.

const KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/;

/** Key issue (huruf besar) atau null bila input tidak valid. */
export function parseJiraIssueKey(input: string): string | null {
  const text = typeof input === 'string' ? input.trim() : '';
  if (text === '') return null;
  const selected = /[?&]selectedIssue=([^&#\s]+)/i.exec(text);
  const browse = /\/browse\/([^/?#\s]+)/i.exec(text);
  const candidate = (selected?.[1] ?? browse?.[1] ?? text).toUpperCase();
  return KEY_PATTERN.test(candidate) ? candidate : null;
}

/** Kode project Jira (bagian key sebelum `-`, mis. BRIMO25). null bila key tidak valid. */
export function jiraProjectCode(key: string): string | null {
  const parsed = parseJiraIssueKey(key);
  return parsed === null ? null : parsed.slice(0, parsed.lastIndexOf('-'));
}
