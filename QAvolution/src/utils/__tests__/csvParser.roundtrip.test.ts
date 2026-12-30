import fc from 'fast-check';
import { parseCsv } from '../csvParser';
import { writeCsv } from './csvTestWriter';

// Feature: phase8-scenario-generator, Property 1: Round-trip CSV
// Untuk setiap tabel valid t, parseCsv(writeCsv(t)) menghasilkan { ok: true, rows: t }.
// **Validates: Requirements 6.2, 6.3**
//
// Feature: phase8-scenario-generator, Property 2: Abaikan BOM dan gaya akhir baris
// Untuk setiap tabel valid t, BOM di awal dan akhir baris CRLF tidak mengubah hasil parse.
// **Validates: Requirements 4.1, 6.1**

// Potongan teks: string biasa dari fc.string plus karakter khusus CSV (koma, kutip, CR, LF, spasi).
// fc.string default memakai ASCII, jadi U+FEFF tidak pernah muncul di isi field.
const SPECIAL_FRAGMENTS = [',', '"', '\r', '\n', '\r\n', ' ', '  ', '""'] as const;

const fragmentArb = fc.oneof(
  fc.string({ maxLength: 4 }),
  fc.constantFrom(...SPECIAL_FRAGMENTS),
);

const cellArb = fc
  .array(fragmentArb, { maxLength: 5 })
  .map((parts) => parts.join(''));

// parseCsv membuang baris yang hanya berisi satu field kosong (csvParser.ts). Baris seperti itu
// tidak dapat di-round-trip, jadi generator mengecualikannya. Tabel kosong tetap diuji.
const isDroppedByParser = (row: string[]): boolean =>
  row.length === 1 && row[0] === '';

const rowArb = fc
  .array(cellArb, { minLength: 1, maxLength: 5 })
  .filter((row) => !isDroppedByParser(row));

const tableArb = fc.array(rowArb, { maxLength: 6 });

describe('CSV round-trip (phase8 Property 1 dan 2)', () => {
  it('Property 1: parseCsv(writeCsv(t)) sama dengan t untuk tabel valid', () => {
    fc.assert(
      fc.property(tableArb, (table) => {
        expect(parseCsv(writeCsv(table))).toEqual({ ok: true, rows: table });
      }),
      { numRuns: 100 },
    );
  });

  it('Property 2: BOM dan CRLF antar baris tidak mengubah hasil parse', () => {
    fc.assert(
      fc.property(tableArb, (table) => {
        // Baris dipisah CRLF, tetapi LF di dalam field berkutip tetap dipertahankan.
        const text = '\uFEFF' + table.map((row) => writeCsv([row])).join('\r\n');
        expect(parseCsv(text)).toEqual({ ok: true, rows: table });
      }),
      { numRuns: 100 },
    );
  });
});
