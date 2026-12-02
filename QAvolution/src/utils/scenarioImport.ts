// Phase 8: deteksi format berkas dan pengenalan header template Scenario.
// Murni: tanpa React, tanpa modul native, dan tanpa request jaringan.

/** Nama kolom template. Dipakai sebagai kunci pemetaan dan sebagai teks pesan. */
export const TEMPLATE_FIELDS = {
  id: 'Test Scenario ID',
  functionName: 'Function',
  desc: 'Test Scenario Desc',
  expected: 'Expected Result',
  steps: 'Test Steps',
  testData: 'Test Data',
  jenis: 'Jenis Scenario',
} as const;

/** Enam Header_Wajib. Jenis Scenario tidak termasuk karena opsional. */
export const REQUIRED_HEADERS: readonly string[] = [
  TEMPLATE_FIELDS.id,
  TEMPLATE_FIELDS.functionName,
  TEMPLATE_FIELDS.desc,
  TEMPLATE_FIELDS.expected,
  TEMPLATE_FIELDS.steps,
  TEMPLATE_FIELDS.testData,
];

/** Pesan Indonesia untuk pemeriksaan format dan header. */
export const IMPORT_MESSAGES = {
  headerMismatch: 'Header file tidak sesuai template Scenario',
  emptyImport: 'Tidak ada test case yang dapat diimpor',
  xlsxUnsupported: 'Format XLSX belum didukung. Ekspor sheet sebagai CSV.',
} as const;

export type FormatCheck = { kind: 'csv' } | { kind: 'xlsx' } | { kind: 'not_csv' };

const CSV_EXTENSION = '.csv';
const XLSX_EXTENSION = '.xlsx';
const EXCEL_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const CSV_MIME_TYPES: ReadonlySet<string> = new Set([
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
]);

/**
 * Menentukan format berkas dari nama lalu MIME.
 * Ekstensi `.csv` diutamakan, karena Android kadang melabeli CSV dengan MIME Excel.
 * XLSX dikenali dari ekstensi `.xlsx` atau MIME spreadsheet Excel. Selain itu `not_csv`.
 */
export function detectFormat(file: { name: string | null; mimeType: string | null }): FormatCheck {
  const name = (file.name ?? '').trim().toLowerCase();
  const mime = (file.mimeType ?? '').split(';')[0].trim().toLowerCase();

  if (name.endsWith(CSV_EXTENSION)) return { kind: 'csv' };
  if (name.endsWith(XLSX_EXTENSION) || EXCEL_MIME_TYPES.has(mime)) return { kind: 'xlsx' };
  if (CSV_MIME_TYPES.has(mime)) return { kind: 'csv' };
  return { kind: 'not_csv' };
}

/** Posisi kolom (indeks 0-based) untuk setiap field. `null` bila kolom tidak ada. */
export type HeaderIndex = Record<
  'id' | 'functionName' | 'desc' | 'expected' | 'steps' | 'testData' | 'jenis',
  number | null
>;

const normalizeHeader = (value: string): string => value.trim().toLowerCase();

/**
 * Mencocokkan nama header setelah trim dan huruf kecil, tanpa bergantung urutan kolom.
 * Bila ada kolom dengan nama sama, kemunculan pertama yang dipakai.
 * Mengembalikan daftar Header_Wajib yang hilang dengan nama persis dari template.
 */
export function checkTemplateHeader(
  header: string[],
): { ok: true; index: HeaderIndex } | { ok: false; missing: string[] } {
  const normalized = header.map(normalizeHeader);
  const find = (name: string): number | null => {
    const at = normalized.indexOf(normalizeHeader(name));
    return at === -1 ? null : at;
  };

  const missing = REQUIRED_HEADERS.filter((name) => find(name) === null);
  if (missing.length > 0) return { ok: false, missing: [...missing] };

  const index: HeaderIndex = {
    id: find(TEMPLATE_FIELDS.id),
    functionName: find(TEMPLATE_FIELDS.functionName),
    desc: find(TEMPLATE_FIELDS.desc),
    expected: find(TEMPLATE_FIELDS.expected),
    steps: find(TEMPLATE_FIELDS.steps),
    testData: find(TEMPLATE_FIELDS.testData),
    jenis: find(TEMPLATE_FIELDS.jenis),
  };
  return { ok: true, index };
}
