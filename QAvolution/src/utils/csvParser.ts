// Phase 8: parser CSV murni (RFC 4180 dengan perluasan) untuk impor Scenario_Generator.
// Tanpa React, tanpa import native, dan tanpa request jaringan.

export type CsvParseResult =
  | { ok: true; rows: string[][] }
  | { ok: false; message: string };

export const CSV_NOT_READABLE = 'File tidak dapat dibaca. Pastikan berkas adalah CSV.';

const BOM = '\uFEFF';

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
export function parseCsv(text: string): CsvParseResult {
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
      if (after !== undefined && after !== ',' && after !== '\r' && after !== '\n') return fail();
      atFieldStart = false;
      continue;
    }

    if (ch === ',') {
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
