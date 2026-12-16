// Phase 10 Part 3: model dan aturan murni Defect_Draft (Defect Tracker).
// Tanpa React, tanpa import native, dan tanpa request jaringan.
// Tanggal disimpan sebagai teks YYYY-MM-DD; selisih hari dihitung dengan UTC agar tidak
// terpengaruh zona waktu atau perpindahan jam musim panas.

export const SEVERITIES = ['1-Critical', '2-High', '3-Medium', '4-Low'] as const;
export type Severity = (typeof SEVERITIES)[number];

export type DefectDraft = {
  defectId: string;
  /** YYYY-MM-DD */
  detectedDate: string;
  /** YYYY-MM-DD, null bila belum closed */
  closedDate: string | null;
  description: string;
  /** PN, dipakai apa adanya sebagai nama pengguna Jira */
  assigneePn: string;
  /** Nilai Assigned to dari sheet yang bukan PN, hanya sebagai catatan */
  assigneeNote?: string;
  severity: Severity;
  /** Jalur lokal gambar, dikosongkan setelah lampiran sukses */
  screenshotUri: string | null;
  /** URL Screen Capture dari sheet */
  screenshotUrl?: string;
  /** Catatan bila lampiran gagal */
  attachmentNote?: string;
  jiraKey: string | null;
  jiraStatus: string | null;
  createdAt: string;
};

export const SUMMARY_MAX = 255;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
const MIN_YEAR = 1000;

/** True bila teks adalah tanggal kalender nyata berformat YYYY-MM-DD. */
export function isValidIsoDate(text: string): boolean {
  const m = ISO_DATE.exec(text);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < MIN_YEAR) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function dayNumber(iso: string): number {
  const m = ISO_DATE.exec(iso) as RegExpExecArray;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_PER_DAY);
}

/** Nomor DF-NN terbesar + 1, minimal dua digit (DF-01). Entri yang bukan DF-<angka> diabaikan. */
export function nextDefectId(existing: ReadonlyArray<string | { defectId: string }>): string {
  let max = 0;
  for (const item of existing) {
    const id = typeof item === 'string' ? item : item.defectId;
    const m = /^DF-(\d+)$/i.exec(id.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `DF-${String(max + 1).padStart(2, '0')}`;
}

/** Hari dari Detected sampai Closed. null bila belum closed atau tanggal tidak valid. Tidak pernah negatif. */
export function computeDuration(detected: string, closed: string | null): number | null {
  if (closed === null || !isValidIsoDate(detected) || !isValidIsoDate(closed)) return null;
  return Math.max(0, dayNumber(closed) - dayNumber(detected));
}

/** Hari dari Detected sampai hari ini bila belum closed, 0 bila sudah closed. Tidak pernah negatif. */
export function computeAging(detected: string, closed: string | null, today: string): number {
  if (closed !== null) return 0;
  if (!isValidIsoDate(detected) || !isValidIsoDate(today)) return 0;
  return Math.max(0, dayNumber(today) - dayNumber(detected));
}

/** Baris pertama yang tidak kosong dari Descriptions, maksimal 255 karakter. */
export function buildSummary(description: string): string {
  const first = description.split(/\r\n|\r|\n/).find((line) => line.trim() !== '') ?? '';
  return first.trim().slice(0, SUMMARY_MAX);
}

export type DraftError = { field: keyof DefectDraft; message: string };
export type DraftValidation = { ok: true } | { ok: false; errors: DraftError[] };

export const DRAFT_MESSAGES = {
  defectId: 'Defect ID wajib diisi',
  detectedDate: 'Detected Date tidak valid',
  closedDate: 'Closed Date tidak valid',
  closedBeforeDetected: 'Closed Date tidak boleh sebelum Detected Date',
  description: 'Descriptions wajib diisi',
  assigneePn: 'Assigned to (PN) wajib diisi',
  severity: 'Severity tidak valid',
} as const;

export function validateDraft(draft: DefectDraft): DraftValidation {
  const errors: DraftError[] = [];
  if (draft.defectId.trim() === '') errors.push({ field: 'defectId', message: DRAFT_MESSAGES.defectId });
  const detectedOk = isValidIsoDate(draft.detectedDate);
  if (!detectedOk) errors.push({ field: 'detectedDate', message: DRAFT_MESSAGES.detectedDate });
  if (draft.closedDate !== null) {
    if (!isValidIsoDate(draft.closedDate)) {
      errors.push({ field: 'closedDate', message: DRAFT_MESSAGES.closedDate });
    } else if (detectedOk && dayNumber(draft.closedDate) < dayNumber(draft.detectedDate)) {
      errors.push({ field: 'closedDate', message: DRAFT_MESSAGES.closedBeforeDetected });
    }
  }
  if (draft.description.trim() === '') errors.push({ field: 'description', message: DRAFT_MESSAGES.description });
  if (draft.assigneePn.trim() === '') errors.push({ field: 'assigneePn', message: DRAFT_MESSAGES.assigneePn });
  if (!(SEVERITIES as readonly string[]).includes(draft.severity)) {
    errors.push({ field: 'severity', message: DRAFT_MESSAGES.severity });
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
