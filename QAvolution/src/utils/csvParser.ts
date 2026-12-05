// Phase 8: parser CSV murni (RFC 4180 dengan perluasan) untuk impor Scenario_Generator.
// Tanpa React, tanpa import native, dan tanpa request jaringan.

export type CsvParseResult =
  | { ok: true; rows: string[][] }
  | { ok: false; message: string };

export const CSV_NOT_READABLE = 'File tidak dapat dibaca. Pastikan berkas adalah CSV.';

const BOM = '\uFEFF';

export type CsvDelimiter = ',' | ';' | '\t';
const DELIMITER_CANDIDATES: readonly CsvDelimiter[] = [',', ';', '\t'];
const DETECT_MAX_LINES = 10;

/**
 * Mendeteksi pemisah kolom dari beberapa baris awal. Pemisah di dalam tanda kutip tidak dihitung.
 * Pemisah dengan jumlah terbanyak menang. Bila seri (termasuk tanpa pemisah sama sekali), koma dipakai.
 */
export function detectDelimiter(text: string): CsvDelimiter {
  const src = text.startsWith(BOM) ? text.slice(1) : text;
  const counts: Record<CsvDelimiter, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  let lines = 0;
  for (let i = 0; i < src.length && lines < DETECT_MAX_LINES; i += 1) {
    const ch = src[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && src[i + 1] === '\n') i += 1;
        lines += 1;
      } else if (ch === ',' || ch === ';' || ch === '\t') {
        counts[ch] += 1;
      }
    }
  }
  let best: CsvDelimiter = ',';
  for (const d of DELIMITER_CANDIDATES) if (counts[d] > counts[best]) best = d;
  return best;
}

function fail(): CsvParseResult {
  return { ok: false, message: CSV_NOT_READABLE };
}

/**
 * Membaca teks CSV menjadi baris dan kolom.
 * - BOM U+FEFF di awal dibuang.
 * - Akhir baris boleh `\r\n`, `\n`, atau `\r`.
 * - Field berkutip boleh memuat koma, baris baru, dan `""` (berarti `"`).
 * - Karakter setelah kutip penutup selain koma atau akhir baris, dan kutip yang tidak
 *   tertutup, menghasilkan error.
 * - Baris yang hanya berisi satu field kosong (termasuk baris kosong) dibuang.
 * - Field di luar kutip tidak di-trim.
 */
export function parseCsv(text: string, delimiter: CsvDelimiter = ','): CsvParseResult {
  const src = text.startsWith(BOM) ? text.slice(1) : text;
  const n = src.length;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let atFieldStart = true;
  let i = 0;

  const endRow = (): void => {
    row.push(field);
    field = '';
    if (!(row.length === 1 && row[0] === '')) rows.push(row);
    row = [];
  };

  while (i < n) {
    const ch = src[i];

    if (atFieldStart && ch === '"') {
      i += 1;
      let closed = false;
      while (i < n) {
        if (src[i] === '"') {
          if (src[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          closed = true;
          i += 1;
          break;
        }
        field += src[i];
        i += 1;
      }
      if (!closed) return fail();
      const after = src[i];
      if (after !== undefined && after !== delimiter && after !== '\r' && after !== '\n') return fail();
      atFieldStart = false;
      continue;
    }

    if (ch === delimiter) {
      row.push(field);
      field = '';
      atFieldStart = true;
      i += 1;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      endRow();
      i += ch === '\r' && src[i + 1] === '\n' ? 2 : 1;
      atFieldStart = true;
      continue;
    }

    field += ch;
    atFieldStart = false;
    i += 1;
  }

  if (row.length > 0 || field !== '') endRow();
  return { ok: true, rows };
}
