import fc from 'fast-check';
import { mapScenarioRows, checkTemplateHeader, TEMPLATE_FIELDS } from '../scenarioImport';
import type { ImportedCaseDraft } from '../scenarioImport';

// Feature: phase8-scenario-generator
// Property 3: Pemetaan kolom tidak bergantung urutan
// **Validates: Requirements 4.3**
// Untuk setiap tabel impor valid dengan header H dan data D, dan setiap permutasi kolom π,
// importCsvText(permute(π, text)) menghasilkan drafts dan summary yang sama.

// Property 4: Invarian dedup dan konsistensi hitungan
// **Validates: Requirements 7.1, 7.2, 7.5**
// (a) setiap sourceId pada draft unik dan tidak ada di existingSourceIds;
// (b) untuk setiap ID non-kosong yang muncul di beberapa baris yang lolos skip, hanya
//     kemunculan pertama yang diimpor;
// (c) imported + skipped + rejected sama dengan jumlah baris data.

// Property 5: Kolom sumber terlarang tidak masuk
// **Validates: Requirements 9.1, 9.2**
// Untuk setiap baris dengan nilai acak pada Actual Result, Status Android, Status iOS,
// Tester, Notes, dan Defect ID, setiap draft hanya memiliki kunci yang diizinkan,
// dan tidak ada nilai penanda di mana pun.

// Generator untuk field yang akan dipetakan
const stringArb = fc.string({ maxLength: 20 });

// Header wajib dan opsional
const requiredFields = [
  TEMPLATE_FIELDS.id,
  TEMPLATE_FIELDS.functionName,
  TEMPLATE_FIELDS.desc,
  TEMPLATE_FIELDS.expected,
  TEMPLATE_FIELDS.steps,
  TEMPLATE_FIELDS.testData,
];

const optionalFields = [TEMPLATE_FIELDS.jenis];

// Field yang tidak boleh diimpor (terlarang)
const forbiddenFields = [
  'Actual Result',
  'Status Android',
  'Status iOS',
  'Tester',
  'Notes',
  'Defect ID',
];

// Generator untuk nilai penanda unik yang tidak boleh muncul di draft
const markerGenerator = (): { [key: string]: string } => {
  const markers: { [key: string]: string } = {};
  forbiddenFields.forEach((field) => {
    markers[field] = `__MARKER_${field.toUpperCase().replace(/\s/g, '_')}__`;
  });
  return markers;
};

// Helper: permutasi array
const permute = <T,>(arr: T[]): T[] => {
  if (arr.length <= 1) return arr;
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

// Helper: buat header dengan semua field
const makeHeader = (): string[] => {
  return [...requiredFields, ...optionalFields, ...forbiddenFields];
};

// Helper: cari index kolom di header
const findColumnIndex = (header: string[], columnName: string): number => {
  const idx = header.indexOf(columnName);
  return idx === -1 ? -1 : idx;
};

// Helper: buat baris data dengan nilai tertentu
const makeDataRow = (
  header: string[],
  values: { [key: string]: string },
): string[] => {
  return header.map((col) => values[col] ?? '');
};

// Penomor untuk ID baris valid. Tanpa ini, ID dari fc.string bisa kebetulan sama
// di dua baris, lalu dedup (kemunculan kedua ditolak) membuat tes flaky.
// Prefiks unik menjamin ID tidak pernah sama dan tidak pernah kosong.
let validRowIdSeq = 0;

// Generator untuk baris data valid (dengan Function dan Test Scenario Desc)
const validDataRowArb = fc
  .record({
    functionName: fc.string({ minLength: 1, maxLength: 10 }),
    desc: fc.string({ minLength: 1, maxLength: 10 }),
    testData: stringArb,
    expected: stringArb,
    steps: stringArb,
    // ID unik: prefiks nomor urut, jadi dua baris valid tidak pernah punya ID sama.
    id: stringArb.map((suffix) => `row${validRowIdSeq++}_${suffix}`),
    jenis: fc.oneof(
      fc.constant('Normal'),
      fc.constant('Variasi'),
      fc.constant('Abnormal'),
      fc.constant('Unknown'),
      fc.string({ maxLength: 5 }),
    ),
  })
  .map((values) => ({
    ...values,
    // Pastikan Function dan Desc tidak kosong atau hanya spasi
    functionName: values.functionName.trim() || 'Function1',
    desc: values.desc.trim() || 'Scenario1',
  }));

// Generator untuk baris data yang bisa diskip (Function atau Desc kosong)
const skippableDataRowArb = fc
  .record({
    functionName: fc.oneof(fc.constant(''), fc.string({ maxLength: 10 })),
    desc: fc.oneof(fc.constant(''), fc.string({ maxLength: 10 })),
    testData: stringArb,
    expected: stringArb,
    steps: stringArb,
    id: stringArb,
    jenis: fc.string({ maxLength: 5 }),
  })
  .filter((values) => !values.functionName.trim() || !values.desc.trim());

describe('Scenario Import Mapper Properties (phase8 Property 3, 4, 5)', () => {
  describe('Property 3: Pemetaan kolom tidak bergantung urutan', () => {
    it('permutasi kolom menghasilkan drafts dan summary yang sama', () => {
      fc.assert(
        fc.property(
          fc.array(validDataRowArb, { minLength: 1, maxLength: 10 }),
          (rowValues) => {
            const header = makeHeader();

            // Buat 2 permutasi berbeda dari header
            const permuted1 = permute(header);
            const permuted2 = permute(header);

            // Mapping untuk permutasi pertama
            const checkResult1 = checkTemplateHeader(permuted1);
            if (!checkResult1.ok) {
              // Skip jika header tidak valid (jarang terjadi karena field ada)
              return true;
            }

            // Mapping untuk permutasi kedua
            const checkResult2 = checkTemplateHeader(permuted2);
            if (!checkResult2.ok) {
              return true;
            }

            // Buat baris data sesuai permutasi pertama
            const dataRows1 = rowValues.map((values) =>
              makeDataRow(permuted1, {
                [TEMPLATE_FIELDS.functionName]: values.functionName,
                [TEMPLATE_FIELDS.desc]: values.desc,
                [TEMPLATE_FIELDS.testData]: values.testData,
                [TEMPLATE_FIELDS.expected]: values.expected,
                [TEMPLATE_FIELDS.steps]: values.steps,
                [TEMPLATE_FIELDS.id]: values.id,
                [TEMPLATE_FIELDS.jenis]: values.jenis,
              }),
            );

            // Buat baris data sesuai permutasi kedua
            const dataRows2 = rowValues.map((values) =>
              makeDataRow(permuted2, {
                [TEMPLATE_FIELDS.functionName]: values.functionName,
                [TEMPLATE_FIELDS.desc]: values.desc,
                [TEMPLATE_FIELDS.testData]: values.testData,
                [TEMPLATE_FIELDS.expected]: values.expected,
                [TEMPLATE_FIELDS.steps]: values.steps,
                [TEMPLATE_FIELDS.id]: values.id,
                [TEMPLATE_FIELDS.jenis]: values.jenis,
              }),
            );

            const result1 = mapScenarioRows(dataRows1, checkResult1.index, new Set());
            const result2 = mapScenarioRows(dataRows2, checkResult2.index, new Set());

            // Summary harus sama (jumlah imported, skipped, rejected sama)
            expect(result1.summary).toEqual(result2.summary);

            // Drafts harus sama (isi, order, tidak peduli urutan kolom)
            expect(result1.drafts).toEqual(result2.drafts);
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  describe('Property 4: Invarian dedup dan konsistensi hitungan', () => {
    it('sourceId unik, kemunculan pertama diimpor, dan total baris konsisten', () => {
      fc.assert(
        fc.property(
          fc.array(validDataRowArb, { minLength: 1, maxLength: 20 }),
          fc.array(fc.string({ maxLength: 10 }), { maxLength: 5 }),
          (rowValues, existingIds) => {
            const header = makeHeader();
            const checkResult = checkTemplateHeader(header);
            if (!checkResult.ok) return true;

            const existingSourceIds = new Set(existingIds);
            const dataRows = rowValues.map((values) =>
              makeDataRow(header, {
                [TEMPLATE_FIELDS.functionName]: values.functionName,
                [TEMPLATE_FIELDS.desc]: values.desc,
                [TEMPLATE_FIELDS.testData]: values.testData,
                [TEMPLATE_FIELDS.expected]: values.expected,
                [TEMPLATE_FIELDS.steps]: values.steps,
                [TEMPLATE_FIELDS.id]: values.id,
                [TEMPLATE_FIELDS.jenis]: values.jenis,
              }),
            );

            const result = mapScenarioRows(dataRows, checkResult.index, existingSourceIds);

            // (a) Setiap sourceId pada draft unik
            const sourceIds = result.drafts
              .map((d) => d.sourceId)
              .filter((id): id is string => id !== undefined);
            const uniqueSourceIds = new Set(sourceIds);
            expect(sourceIds.length).toBe(uniqueSourceIds.size);

            // (a) Tidak ada sourceId yang sudah ada di existingSourceIds
            sourceIds.forEach((id) => {
              expect(existingSourceIds.has(id)).toBe(false);
            });

            // (c) imported + skipped + rejected = total baris
            const total =
              result.summary.imported +
              result.summary.skipped +
              result.summary.rejected;
            expect(total).toBe(dataRows.length);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('kemunculan pertama ID yang duplikat di sumber diimpor, sisanya ditolak', () => {
      fc.assert(
        fc.property(
          // ID yang kosong setelah trim sama dengan "tanpa ID" dan sengaja tidak
          // dicek duplikat (spec Phase 8), jadi ID yang dibangun harus tidak kosong.
          fc.string({ minLength: 1, maxLength: 10 }).filter((s) => s.trim().length > 0),
          fc.string({ minLength: 1, maxLength: 10 }),
          fc.array(fc.string({ maxLength: 5 }), { maxLength: 3 }),
          (sharedId, functionNameInput, otherData) => {
            // Pastikan functionName valid (tidak kosong atau spasi saja)
            const functionName = functionNameInput.trim() || 'Function1';

            const header = makeHeader();
            const checkResult = checkTemplateHeader(header);
            if (!checkResult.ok) return true;

            // Buat 3 baris dengan ID yang sama
            const dataRows = [1, 2, 3].map((i) =>
              makeDataRow(header, {
                [TEMPLATE_FIELDS.functionName]: functionName,
                [TEMPLATE_FIELDS.desc]: `Scenario${i}`,
                [TEMPLATE_FIELDS.id]: sharedId,
                [TEMPLATE_FIELDS.expected]: otherData[0] ?? '',
                [TEMPLATE_FIELDS.steps]: otherData[1] ?? '',
                [TEMPLATE_FIELDS.testData]: otherData[2] ?? '',
                [TEMPLATE_FIELDS.jenis]: '',
              }),
            );

            const result = mapScenarioRows(dataRows, checkResult.index, new Set());

            // Hanya 1 yang diimpor (kemunculan pertama), 2 lainnya ditolak
            expect(result.summary.imported).toBe(1);
            expect(result.summary.rejected).toBe(2);

            // Yang diimpor adalah yang pertama
            expect(result.drafts[0]?.name).toBe('Scenario1');
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  describe('Property 5: Kolom sumber terlarang tidak masuk', () => {
    it('draft hanya memiliki kunci yang diizinkan', () => {
      fc.assert(
        fc.property(
          fc.array(validDataRowArb, { minLength: 1, maxLength: 10 }),
          fc.string({ maxLength: 10 }),
          (rowValues, markerSuffix) => {
            const header = makeHeader();
            const checkResult = checkTemplateHeader(header);
            if (!checkResult.ok) return true;

            // Buat penanda unik untuk setiap field terlarang
            const markers: { [key: string]: string } = {};
            forbiddenFields.forEach((field) => {
              markers[field] = `MARKER_${markerSuffix}`;
            });

            const dataRows = rowValues.map((values) =>
              makeDataRow(header, {
                [TEMPLATE_FIELDS.functionName]: values.functionName,
                [TEMPLATE_FIELDS.desc]: values.desc,
                [TEMPLATE_FIELDS.testData]: values.testData,
                [TEMPLATE_FIELDS.expected]: values.expected,
                [TEMPLATE_FIELDS.steps]: values.steps,
                [TEMPLATE_FIELDS.id]: values.id,
                [TEMPLATE_FIELDS.jenis]: values.jenis,
                // Field terlarang diisi dengan penanda
                ...markers,
              }),
            );

            const result = mapScenarioRows(dataRows, checkResult.index, new Set());

            // Allowed keys dalam ImportedCaseDraft
            const allowedKeys = new Set([
              'functionName',
              'name',
              'testData',
              'steps',
              'expectedResult',
              'sourceId',
              'scenarioType',
            ]);

            // Periksa setiap draft
            result.drafts.forEach((draft) => {
              const draftKeys = Object.keys(draft);
              draftKeys.forEach((key) => {
                expect(allowedKeys.has(key)).toBe(true);
              });

              // Periksa tidak ada nilai penanda di mana pun
              Object.values(draft).forEach((value) => {
                if (typeof value === 'string') {
                  forbiddenFields.forEach((field) => {
                    expect(value).not.toContain(markers[field]);
                  });
                } else if (Array.isArray(value)) {
                  value.forEach((item) => {
                    if (typeof item === 'string') {
                      forbiddenFields.forEach((field) => {
                        expect(item).not.toContain(markers[field]);
                      });
                    }
                  });
                }
              });
            });
          },
        ),
        { numRuns: 100 },
      );
    });

    it('field terlarang tidak masuk ke dalam draft apakah pun nilainya', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 10 }),
          fc.string({ minLength: 1, maxLength: 10 }),
          fc.string({ maxLength: 20 }),
          fc.string({ maxLength: 20 }),
          fc.string({ maxLength: 20 }),
          fc.string({ maxLength: 20 }),
          (functionName, desc, actualResult, statusAndroid, statusIos, tester) => {
            if (!functionName.trim() || !desc.trim()) return true;

            const header = makeHeader();
            const checkResult = checkTemplateHeader(header);
            if (!checkResult.ok) return true;

            const dataRows = [
              makeDataRow(header, {
                [TEMPLATE_FIELDS.functionName]: functionName,
                [TEMPLATE_FIELDS.desc]: desc,
                [TEMPLATE_FIELDS.testData]: 'test',
                [TEMPLATE_FIELDS.expected]: 'expected',
                [TEMPLATE_FIELDS.steps]: 'step1',
                [TEMPLATE_FIELDS.id]: 'id1',
                [TEMPLATE_FIELDS.jenis]: 'Normal',
                'Actual Result': actualResult,
                'Status Android': statusAndroid,
                'Status iOS': statusIos,
                'Tester': tester,
                'Notes': 'notes',
                'Defect ID': 'defect123',
              }),
            ];

            const result = mapScenarioRows(dataRows, checkResult.index, new Set());

            // Tidak ada field terlarang di draft
            result.drafts.forEach((draft) => {
              expect(draft).not.toHaveProperty('actualResult');
              expect(draft).not.toHaveProperty('statusAndroid');
              expect(draft).not.toHaveProperty('statusIos');
              expect(draft).not.toHaveProperty('tester');
              expect(draft).not.toHaveProperty('notes');
              expect(draft).not.toHaveProperty('defectId');
            });
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  describe('Property 4 continuation: Baris kosong dan skip dilewati', () => {
    it('baris tanpa Function atau Test Scenario Desc dilewati (skipped)', () => {
      fc.assert(
        fc.property(
          fc.array(skippableDataRowArb, { minLength: 1, maxLength: 10 }),
          fc.array(validDataRowArb, { minLength: 0, maxLength: 5 }),
          (skippableRows, validRows) => {
            const header = makeHeader();
            const checkResult = checkTemplateHeader(header);
            if (!checkResult.ok) return true;

            const dataRows = [
              ...skippableRows.map((values) =>
                makeDataRow(header, {
                  [TEMPLATE_FIELDS.functionName]: values.functionName,
                  [TEMPLATE_FIELDS.desc]: values.desc,
                  [TEMPLATE_FIELDS.testData]: values.testData,
                  [TEMPLATE_FIELDS.expected]: values.expected,
                  [TEMPLATE_FIELDS.steps]: values.steps,
                  [TEMPLATE_FIELDS.id]: values.id,
                  [TEMPLATE_FIELDS.jenis]: values.jenis,
                }),
              ),
              ...validRows.map((values) =>
                makeDataRow(header, {
                  [TEMPLATE_FIELDS.functionName]: values.functionName,
                  [TEMPLATE_FIELDS.desc]: values.desc,
                  [TEMPLATE_FIELDS.testData]: values.testData,
                  [TEMPLATE_FIELDS.expected]: values.expected,
                  [TEMPLATE_FIELDS.steps]: values.steps,
                  [TEMPLATE_FIELDS.id]: values.id,
                  [TEMPLATE_FIELDS.jenis]: values.jenis,
                }),
              ),
            ];

            const result = mapScenarioRows(dataRows, checkResult.index, new Set());

            // Jumlah imported harus sama dengan validRows
            expect(result.summary.imported).toBe(validRows.length);
            // Jumlah skipped harus sama dengan skippableRows
            expect(result.summary.skipped).toBe(skippableRows.length);
            // Total harus sama
            expect(
              result.summary.imported + result.summary.skipped + result.summary.rejected,
            ).toBe(dataRows.length);
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  describe('Property 4 continuation: Order lokal dalam blok impor urut 1,2,3', () => {
    it('draft diimpor sesuai urutan baris dalam sumber', () => {
      fc.assert(
        fc.property(
          fc.array(validDataRowArb, { minLength: 1, maxLength: 10 }),
          (rowValues) => {
            const header = makeHeader();
            const checkResult = checkTemplateHeader(header);
            if (!checkResult.ok) return true;

            // Assign urutan eksplisit: order 1, 2, 3, ... sesuai rowValues
            const dataRows = rowValues.map((values, idx) =>
              makeDataRow(header, {
                [TEMPLATE_FIELDS.functionName]: `Func${idx}`,
                [TEMPLATE_FIELDS.desc]: `Scenario${idx}`,
                [TEMPLATE_FIELDS.testData]: values.testData,
                [TEMPLATE_FIELDS.expected]: values.expected,
                [TEMPLATE_FIELDS.steps]: values.steps,
                [TEMPLATE_FIELDS.id]: `id_${idx}`, // Unik untuk setiap baris
                [TEMPLATE_FIELDS.jenis]: values.jenis,
              }),
            );

            const result = mapScenarioRows(dataRows, checkResult.index, new Set());

            // Periksa urutan: draft[i].name harus sesuai dengan Scenario{i}
            result.drafts.forEach((draft, idx) => {
              expect(draft.name).toBe(`Scenario${idx}`);
            });
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
