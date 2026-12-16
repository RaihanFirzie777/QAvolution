// Phase 10 task 25.3 (Requirement 24.3, 24.6, 24.7): sesi tiket yang dibuat di modal untuk satu Jira Task.
// Tanpa React, tanpa import native, tanpa jaringan.

/** Format key issue Jira: PROJEK-ANGKA (sama dengan klien Jira). */
const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/;

export type TicketSession = {
  /** Key Jira Task yang dipakai sesi ini, null bila belum ada tiket dibuat. */
  taskKey: string | null;
  /** Key tiket yang dibuat untuk Jira Task tersebut, tanpa duplikat, urutan pembuatan. */
  keys: string[];
};

export function emptySession(): TicketSession {
  return { taskKey: null, keys: [] };
}

/** True bila sesi sudah memakai Jira Task lain daripada `taskKey`. */
export function isNewTask(session: TicketSession, taskKey: string): boolean {
  return session.taskKey !== null && session.taskKey !== taskKey;
}

/** Menambah tiket baru. Jira Task berbeda memulai ulang daftar dengan tiket baru saja. */
export function addSessionKey(session: TicketSession, taskKey: string, key: string): TicketSession {
  const base = session.taskKey === taskKey ? session.keys : [];
  return { taskKey, keys: base.includes(key) ? base.slice() : [...base, key] };
}

/** Mengeluarkan tiket (mis. setelah dihapus). Jira Task tetap. */
export function removeSessionKey(session: TicketSession, key: string): TicketSession {
  return { taskKey: session.taskKey, keys: session.keys.filter((k) => k !== key) };
}

/** JQL daftar tiket sesi, null bila tidak ada key valid. Key tidak valid dan duplikat dibuang. */
export function buildSessionJql(keys: readonly string[]): string | null {
  const valid: string[] = [];
  for (const key of keys) {
    if (typeof key === 'string' && ISSUE_KEY_PATTERN.test(key) && !valid.includes(key)) valid.push(key);
  }
  return valid.length === 0 ? null : `key in (${valid.join(', ')}) ORDER BY created DESC`;
}
