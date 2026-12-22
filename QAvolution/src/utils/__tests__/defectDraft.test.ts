import fc from 'fast-check';
import {
  buildSummary,
  computeAging,
  computeDuration,
  isValidIsoDate,
  nextDefectId,
  SUMMARY_MAX,
  validateDraft,
  type DefectDraft,
} from '../defectDraft';

// Phase 10 Part 3, task 1.1. **Validates: Requirements 3.1, 3.2, 3.3**

const isoArb = fc
  .tuple(fc.integer({ min: 2000, max: 2040 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

function draft(over: Partial<DefectDraft> = {}): DefectDraft {
  return {
    defectId: 'DF-01',
    detectedDate: '2026-10-20',
    closedDate: null,
    description: 'Tombol tidak responsif',
    assigneePn: '90187245',
    severity: '2-High',
    screenshotUri: null,
    jiraKey: null,
    jiraStatus: null,
    createdAt: '2026-10-20T00:00:00.000Z',
    ...over,
  };
}

describe('nextDefectId', () => {
  it('mulai dari DF-01 dan memakai minimal dua digit', () => {
    expect(nextDefectId([])).toBe('DF-01');
    expect(nextDefectId(['DF-09'])).toBe('DF-10');
    expect(nextDefectId(['DF-99'])).toBe('DF-100');
  });
  it('memakai nomor terbesar, mengabaikan entri lain, menerima objek', () => {
    expect(nextDefectId([{ defectId: 'DF-03' }, 'DF-12', 'XX-99', 'DF-', 'df-5'])).toBe('DF-13');
  });
  it('properti: hasil lebih besar dari semua nomor masukan dan belum dipakai', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 5000 })), (nums) => {
        const ids = nums.map((n) => `DF-${String(n).padStart(2, '0')}`);
        const next = nextDefectId(ids);
        expect(/^DF-\d{2,}$/.test(next)).toBe(true);
        expect(ids).not.toContain(next);
        expect(Number(next.slice(3))).toBe(Math.max(0, ...nums) + 1);
      }),
    );
  });
});

describe('computeDuration dan computeAging', () => {
  it('contoh', () => {
    expect(computeDuration('2026-10-20', '2026-10-20')).toBe(0);
    expect(computeDuration('2026-10-20', '2026-11-01')).toBe(12);
    expect(computeDuration('2026-10-20', null)).toBeNull();
    expect(computeAging('2026-10-20', null, '2026-10-25')).toBe(5);
    expect(computeAging('2026-10-20', '2026-10-22', '2026-12-01')).toBe(0);
    expect(computeAging('2026-10-20', null, '2026-10-01')).toBe(0);
  });
  it('melewati batas tahun dan tahun kabisat', () => {
    expect(computeDuration('2024-02-28', '2024-03-01')).toBe(2);
    expect(computeDuration('2025-12-31', '2026-01-01')).toBe(1);
  });
  it('properti: Duration = selisih hari, Aging 0 bila closed, keduanya tak negatif', () => {
    fc.assert(
      fc.property(isoArb, fc.integer({ min: 0, max: 800 }), (detected, n) => {
        const base = Date.parse(`${detected}T00:00:00Z`);
        const later = new Date(base + n * 86_400_000).toISOString().slice(0, 10);
        expect(computeDuration(detected, later)).toBe(n);
        expect(computeAging(detected, later, later)).toBe(0);
        expect(computeAging(detected, null, later)).toBe(n);
      }),
    );
  });
});

describe('buildSummary', () => {
  it('memakai baris pertama yang tidak kosong', () => {
    expect(buildSummary('  \nJudul\nisi lain')).toBe('Judul');
    expect(buildSummary('Satu\r\nDua')).toBe('Satu');
  });
  it('properti: tidak pernah lebih dari 255 karakter dan tanpa baris baru', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 600 }), (s) => {
        const out = buildSummary(s);
        expect(out.length).toBeLessThanOrEqual(SUMMARY_MAX);
        expect(/[\r\n]/.test(out)).toBe(false);
      }),
    );
    expect(buildSummary('x'.repeat(1000))).toHaveLength(SUMMARY_MAX);
  });
});

describe('isValidIsoDate', () => {
  it('menolak tanggal yang tidak nyata', () => {
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-1-1')).toBe(false);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
  });
});

describe('validateDraft', () => {
  it('draft lengkap valid', () => {
    expect(validateDraft(draft())).toEqual({ ok: true });
  });
  it('mengumpulkan galat per field', () => {
    const r = validateDraft(draft({ description: '  ', assigneePn: '' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.field).sort()).toEqual(['assigneePn', 'description']);
  });
  it('Closed Date sebelum Detected Date ditolak', () => {
    const r = validateDraft(draft({ closedDate: '2026-10-01' }));
    expect(r.ok).toBe(false);
  });
  it('Severity dan tanggal tidak valid ditolak', () => {
    const r = validateDraft(draft({ severity: '9-X' as never, detectedDate: '20/10/2026' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['severity', 'detectedDate']));
  });
});
