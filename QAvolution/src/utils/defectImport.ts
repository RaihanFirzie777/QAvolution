// Phase 10 Part 3: pemetaan baris CSV Defect Tracker menjadi draft impor (Requirement 4 dan 5).
// Memakai hasil parseCsv (baris dan kolom). Tanpa React, tanpa import native, tanpa jaringan.
import { isValidIsoDate, type Severity } from './defectDraft';

/** Satu baris impor yang sudah dipetakan. defectId boleh '' (diberi nomor kemudian), assigneePn boleh ''. */
export type ImportedDefect = {
  defectId: string;
  detectedDate: string;
  closedDate: string | null;
  description: string;
  assigneePn: string;
  severity: Severity;
  /** URL gambar dari kolom Screen Capture (Error), null bila kosong */
  screenshotUrl: string | null;
  /** Hanya dengan `keepInvalidDates`: Detected Date di berkas tidak valid, `detectedDate` menjadi ''. */
  invalidDate?: true;
  /** Hanya dengan `keepInvalidDates`: Closed Date di berkas tidak valid, `closedDate` menjadi null. */
  invalidClosed?: true;
};

export type MapDefectRowsOptions = {
  /**
   * true: baris bertanggal tidak valid tetap masuk `drafts` (Detected '' dan/atau Closed null, plus penanda
   * `invalidDate`/`invalidClosed`) dan tidak masuk `rowErrors`, agar diperbaiki di langkah Review (Req 4.3).
   * Bawaan false: perilaku lama (baris masuk `rowErrors`).
   */
  keepInvalidDates?: boolean;
};

export type DefectRowError = { /** nomor baris di berkas, mulai 1 */ row: number; message: string };

export type DefectMapResult =
  | { ok: true; drafts: ImportedDefect[]; skipped: number; rowErrors: DefectRowError[] }
  | { ok: false; message: string };

export const DEFECT_IMPORT_MESSAGES = {
  missingDescriptions: 'Kolom wajib tidak ditemukan: Descriptions',
  badDetected: 'Detected Date tidak valid',
  badClosed: 'Closed Date tidak valid',
} as const;

const DEFAULT_SEVERITY: Severity = '3-Medium';

function norm(cell: string | undefined): string {
  return (cell ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Indeks baris header pertama yang memuat "defect id" dan "descriptions" (tanpa peka huruf besar), atau null. */
export function findHeaderRow(rows: string[][]): number | null {
  for (let i = 0; i < rows.length; i += 1) {
    const cells = rows[i].map(norm);
    if (cells.includes('defect id') && cells.includes('descriptions')) return i;
  }
  return null;
}

/** Mengubah `M/D/YYYY` atau `YYYY-MM-DD` menjadi `YYYY-MM-DD`. null bila format salah atau tanggal tidak nyata. */
export function parseDefectDate(text: string): string | null {
  const t = text.trim();
  let y: string;
  let mo: string;
  let d: string;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) {
    [, y, mo, d] = m;
  } else {
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
    if (!m) return null;
    [, mo, d, y] = m;
  }
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

function parseSeverity(text: string): Severity {
  const s = text.trim().toLowerCase();
  if (s.includes('critical')) return '1-Critical';
  if (s.includes('high')) return '2-High';
  if (s.includes('medium')) return '3-Medium';
  if (s.includes('low')) return '4-Low';
  const m = /^([1-4])\b/.exec(s);
  if (m) return (['1-Critical', '2-High', '3-Medium', '4-Low'] as const)[Number(m[1]) - 1];
  return DEFAULT_SEVERITY;
}

function columnIndex(header: string[], match: (h: string) => boolean): number {
  return header.findIndex(match);
}

/**
 * Memetakan baris CSV. Header dicari lewat findHeaderRow; bila tidak ada, baris pertama yang memuat
 * "descriptions" dipakai; bila itu juga tidak ada, hasilnya galat. Kolom Aging, Duration, dan Status diabaikan.
 * Sel di-trim. Baris tanpa Descriptions (termasuk baris kosong) dilewati dan dihitung di `skipped`.
 * Baris dengan Detected Date atau Closed Date tidak valid masuk `rowErrors` dan tidak masuk `drafts`.
 * Dengan `options.keepInvalidDates` baris itu tetap masuk `drafts` dengan penanda (lihat MapDefectRowsOptions).
 * Severity kosong atau tidak dikenal menjadi 3-Medium.
 */
export function mapDefectRows(rows: string[][], options: MapDefectRowsOptions = {}): DefectMapResult {
  const keep = options.keepInvalidDates === true;
  let headerAt = findHeaderRow(rows);
  if (headerAt === null) {
    const i = rows.findIndex((r) => r.map(norm).includes('descriptions'));
    headerAt = i === -1 ? null : i;
  }
  if (headerAt === null) return { ok: false, message: DEFECT_IMPORT_MESSAGES.missingDescriptions };

  const header = rows[headerAt].map(norm);
  const col = {
    id: columnIndex(header, (h) => h === 'defect id'),
    detected: columnIndex(header, (h) => h === 'detected date'),
    closed: columnIndex(header, (h) => h === 'closed date'),
    severity: columnIndex(header, (h) => h === 'severity'),
    desc: columnIndex(header, (h) => h === 'descriptions'),
    assignee: columnIndex(header, (h) => h === 'assigned to'),
    shot: columnIndex(header, (h) => h.startsWith('screen capture')),
  };
  const cell = (row: string[], i: number): string => (i < 0 ? '' : (row[i] ?? '').trim());

  const drafts: ImportedDefect[] = [];
  const rowErrors: DefectRowError[] = [];
  let skipped = 0;
  for (let r = headerAt + 1; r < rows.length; r += 1) {
    const row = rows[r];
    const description = cell(row, col.desc);
    if (description === '') {
      skipped += 1;
      continue;
    }
    const rowNo = r + 1;
    const detectedDate = parseDefectDate(cell(row, col.detected));
    if (detectedDate === null && !keep) {
      rowErrors.push({ row: rowNo, message: DEFECT_IMPORT_MESSAGES.badDetected });
      continue;
    }
    const closedText = cell(row, col.closed);
    let closedDate: string | null = null;
    let closedInvalid = false;
    if (closedText !== '') {
      closedDate = parseDefectDate(closedText);
      if (closedDate === null) {
        if (!keep) {
          rowErrors.push({ row: rowNo, message: DEFECT_IMPORT_MESSAGES.badClosed });
          continue;
        }
        closedInvalid = true;
      }
    }
    const shot = cell(row, col.shot);
    const draft: ImportedDefect = {
      defectId: cell(row, col.id),
      detectedDate: detectedDate ?? '',
      closedDate,
      description,
      assigneePn: cell(row, col.assignee),
      severity: parseSeverity(cell(row, col.severity)),
      screenshotUrl: shot === '' ? null : shot,
    };
    if (detectedDate === null) draft.invalidDate = true;
    if (closedInvalid) draft.invalidClosed = true;
    drafts.push(draft);
  }
  return { ok: true, drafts, skipped, rowErrors };
}

/**
 * Menandai draft yang Defect ID-nya sudah ada di penyimpanan lokal (`duplicate: true`).
 * Defect ID kosong tidak pernah dianggap duplikat. Perbandingan tanpa peka huruf besar.
 */
export function markDuplicates<T extends { defectId: string }>(
  drafts: readonly T[],
  existing: ReadonlyArray<string | { defectId: string }>,
): Array<T & { duplicate: boolean }> {
  const ids = new Set(
    existing.map((e) => (typeof e === 'string' ? e : e.defectId).trim().toLowerCase()).filter((s) => s !== ''),
  );
  return drafts.map((d) => ({ ...d, duplicate: ids.has(d.defectId.trim().toLowerCase()) }));
}
