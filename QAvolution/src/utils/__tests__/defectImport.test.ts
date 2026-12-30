import fc from 'fast-check';
import { parseCsv } from '../csvParser';
import { writeCsv } from './csvTestWriter';
import { findHeaderRow, mapDefectRows, markDuplicates, parseDefectDate } from '../defectImport';

// Phase 10 Part 3, task 1.2. **Validates: Requirements 4.2, 4.3, 4.4, 4.5, 4.7, 5.2**

const HEADER = [
  'Defect ID',
  'Detected Date',
  'Closed Date',
  'Aging',
  'Duration',
  'Status',
  'Severity',
  'Descriptions',
  'Assigned to',
  'Screen Capture (Error)',
];

describe('parseDefectDate', () => {
  it('menerima M/D/YYYY dan YYYY-MM-DD', () => {
    expect(parseDefectDate('10/20/2026')).toBe('2026-10-20');
    expect(parseDefectDate('1/5/2026')).toBe('2026-01-05');
    expect(parseDefectDate('2026-10-20')).toBe('2026-10-20');
    expect(parseDefectDate(' 2026-10-20 ')).toBe('2026-10-20');
  });
  it('menolak D/M/YYYY yang mustahil, tanggal palsu, dan teks lain', () => {
    expect(parseDefectDate('20/10/2026')).toBeNull();
    expect(parseDefectDate('2/30/2026')).toBeNull();
    expect(parseDefectDate('')).toBeNull();
    expect(parseDefectDate('besok')).toBeNull();
  });
  it('properti: M/D/YYYY dan YYYY-MM-DD untuk tanggal yang sama menghasilkan nilai sama', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2000, max: 2040 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        (y, m, d) => {
          const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          expect(parseDefectDate(`${m}/${d}/${y}`)).toBe(iso);
          expect(parseDefectDate(iso)).toBe(iso);
        },
      ),
    );
  });
});

describe('findHeaderRow', () => {
  it('mencari header di bawah baris catatan, tanpa peka huruf besar', () => {
    const rows = [['Catatan severity'], ['1-Critical: sistem mati'], ['  DEFECT  id ', 'x', 'descriptions']];
    expect(findHeaderRow(rows)).toBe(2);
  });
  it('null bila tidak ada', () => {
    expect(findHeaderRow([['Defect ID'], ['Descriptions']])).toBeNull();
    expect(findHeaderRow([])).toBeNull();
  });
});

describe('mapDefectRows', () => {
  it('memetakan baris, mengabaikan Aging/Duration/Status, melewati Descriptions kosong', () => {
    const rows = [
      HEADER,
      ['DF-01', '10/20/2026', '10/21/2026', '1', '1', 'Closed', '1-Critical', 'Login gagal', '123', 'https://x/a.png'],
      ['DF-02', '2026-10-22', '', '', '', '', '4-Low', '', '', ''],
      ['DF-03', 'salah', '', '', '', '', '2-High', 'Teks', '', ''],
    ];
    const r = mapDefectRows(rows);
    expect(r).toEqual({
      ok: true,
      drafts: [
        {
          defectId: 'DF-01',
          detectedDate: '2026-10-20',
          closedDate: '2026-10-21',
          description: 'Login gagal',
          assigneePn: '123',
          severity: '1-Critical',
          screenshotUrl: 'https://x/a.png',
        },
      ],
      skipped: 1,
      rowErrors: [{ row: 4, message: 'Detected Date tidak valid' }],
    });
  });
  it('membaca sheet dengan baris catatan di atas header', () => {
    const rows = [['Catatan'], ['1-Critical = mati'], HEADER, ['DF-01', '2026-10-20', '', '', '', '', '3-Medium', 'Isi', 'p', '']];
    const r = mapDefectRows(rows);
    expect(r.ok && r.drafts.length).toBe(1);
  });
  it('menolak berkas tanpa kolom Descriptions', () => {
    const r = mapDefectRows([['Defect ID', 'Severity'], ['DF-01', '1-Critical']]);
    expect(r).toEqual({ ok: false, message: 'Kolom wajib tidak ditemukan: Descriptions' });
  });
  it('urutan kolom bebas dan Severity tak dikenal menjadi 3-Medium', () => {
    const r = mapDefectRows([['Descriptions', 'Detected Date', 'Severity'], ['Isi', '2026-01-02', '???']]);
    expect(r.ok && r.drafts[0].severity).toBe('3-Medium');
  });
  it('round-trip dari writeCsv dan parseCsv', () => {
    const cellArb = fc
      .string({ minLength: 1, maxLength: 20 })
      .map((s) => s.trim())
      .filter((s) => s !== '');
    const rowArb = fc.record({
      n: fc.integer({ min: 1, max: 999 }),
      y: fc.integer({ min: 2000, max: 2040 }),
      m: fc.integer({ min: 1, max: 12 }),
      d: fc.integer({ min: 1, max: 28 }),
      severity: fc.constantFrom('1-Critical', '2-High', '3-Medium', '4-Low'),
      description: cellArb,
      pn: fc.option(cellArb, { nil: '' }),
      shot: fc.option(cellArb, { nil: '' }),
    });
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 8 }), (items) => {
        const table = [
          HEADER,
          ...items.map((i) => [
            `DF-${String(i.n).padStart(2, '0')}`,
            `${i.m}/${i.d}/${i.y}`,
            '',
            '0',
            '0',
            'Open',
            i.severity,
            i.description,
            i.pn ?? '',
            i.shot ?? '',
          ]),
        ];
        const parsed = parseCsv(writeCsv(table));
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        const r = mapDefectRows(parsed.rows);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.skipped).toBe(0);
        expect(r.rowErrors).toEqual([]);
        expect(r.drafts).toEqual(
          items.map((i) => ({
            defectId: `DF-${String(i.n).padStart(2, '0')}`,
            detectedDate: `${i.y}-${String(i.m).padStart(2, '0')}-${String(i.d).padStart(2, '0')}`,
            closedDate: null,
            description: i.description,
            assigneePn: i.pn ?? '',
            severity: i.severity,
            screenshotUrl: (i.shot ?? '') === '' ? null : i.shot,
          })),
        );
      }),
    );
  });
});

// Revisi Req 4.3: opsi keepInvalidDates (dipakai langkah Info Defect_Wizard).
describe('mapDefectRows keepInvalidDates', () => {
  const rows = [
    HEADER,
    ['DF-01', '10/20/2026', '10/21/2026', '', '', '', '1-Critical', 'Valid', '', ''],
    ['DF-02', 'salah', '', '', '', '', '2-High', 'Detected salah', '', ''],
    ['DF-03', '2026-10-22', '31/12/2026', '', '', '', '4-Low', 'Closed salah', '', ''],
    ['DF-04', '', 'x', '', '', '', '', 'Keduanya salah', '', ''],
    ['DF-05', '2026-10-22', '', '', '', '', '', '', '', ''],
  ];

  it('menyimpan baris bertanggal tidak valid dengan penanda, tanpa rowErrors', () => {
    const r = mapDefectRows(rows, { keepInvalidDates: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.skipped).toBe(1);
    expect(r.rowErrors).toEqual([]);
    expect(r.drafts.map((d) => [d.defectId, d.detectedDate, d.closedDate, d.invalidDate, d.invalidClosed])).toEqual([
      ['DF-01', '2026-10-20', '2026-10-21', undefined, undefined],
      ['DF-02', '', null, true, undefined],
      ['DF-03', '2026-10-22', null, undefined, true],
      ['DF-04', '', null, true, true],
    ]);
    expect('invalidDate' in r.drafts[0]).toBe(false);
    expect('invalidClosed' in r.drafts[0]).toBe(false);
  });

  it('perilaku bawaan tidak berubah (tanpa opsi atau opsi false)', () => {
    for (const r of [mapDefectRows(rows), mapDefectRows(rows, {}), mapDefectRows(rows, { keepInvalidDates: false })]) {
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.drafts.map((d) => d.defectId)).toEqual(['DF-01']);
      expect('invalidDate' in r.drafts[0] || 'invalidClosed' in r.drafts[0]).toBe(false);
      expect(r.skipped).toBe(1);
      expect(r.rowErrors).toEqual([
        { row: 3, message: 'Detected Date tidak valid' },
        { row: 4, message: 'Closed Date tidak valid' },
        { row: 5, message: 'Detected Date tidak valid' },
      ]);
    }
  });

  it('properti: opsi hanya memindahkan baris rowErrors ke drafts, baris valid sama persis', () => {
    const dateArb = fc.constantFrom('10/20/2026', '2026-01-02', '', 'salah', '31/12/2026', '2/30/2026');
    const rowArb = fc.record({
      id: fc.integer({ min: 1, max: 99 }).map((n) => `DF-${String(n).padStart(2, '0')}`),
      detected: dateArb,
      closed: dateArb,
      desc: fc.constantFrom('', 'Isi', 'Login gagal'),
    });
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 10 }), (items) => {
        const table = [HEADER, ...items.map((i) => [i.id, i.detected, i.closed, '', '', '', '', i.desc, '', ''])];
        const base = mapDefectRows(table);
        const kept = mapDefectRows(table, { keepInvalidDates: true });
        if (!base.ok || !kept.ok) throw new Error('unexpected');
        expect(kept.skipped).toBe(base.skipped);
        expect(kept.rowErrors).toEqual([]);
        expect(kept.drafts.length).toBe(base.drafts.length + base.rowErrors.length);
        const clean = kept.drafts.filter((d) => !d.invalidDate && !d.invalidClosed);
        expect(clean).toEqual(base.drafts);
        for (const d of kept.drafts) {
          if (d.invalidDate) expect(d.detectedDate).toBe('');
          else expect(parseDefectDate(d.detectedDate)).toBe(d.detectedDate);
          if (d.invalidClosed) expect(d.closedDate).toBeNull();
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('markDuplicates', () => {
  it('menandai Defect ID yang sudah ada, kosong tidak pernah duplikat', () => {
    const drafts = [{ defectId: 'DF-01' }, { defectId: 'df-02' }, { defectId: '' }];
    const out = markDuplicates(drafts, [{ defectId: 'DF-02' }, 'DF-09', '']);
    expect(out.map((d) => d.duplicate)).toEqual([false, true, false]);
  });
});
