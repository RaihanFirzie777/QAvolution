import fc from 'fast-check';
import type { DefectDraft } from '../defectDraft';
import {
  addBlankDefect,
  canDeleteGroup,
  canProceedToSend,
  defectReadiness,
  draftGroups,
  groupStatus,
  isValidPn,
  newGroup,
  pendingDefects,
  pnBreakdown,
  removeDefectFromGroup,
  updateDefectInGroup,
  type DefectGroup,
} from '../defectGroup';

// Phase 10 Part 3 revisi, task 8.1.

const TODAY = '2026-10-25';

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

function group(defects: DefectDraft[], over: Partial<DefectGroup> = {}): DefectGroup {
  return {
    id: 'g1',
    title: 'Login gagal',
    sitTaskKey: 'BRIMO25-100',
    sitTaskTitle: 'SIT Login',
    source: 'manual',
    createdAt: '2026-10-20T00:00:00.000Z',
    updatedAt: '2026-10-20T00:00:00.000Z',
    defects,
    ...over,
  };
}

describe('groupStatus', () => {
  it('draft bila kosong atau tanpa key, partial bila sebagian, sent bila semua', () => {
    expect(groupStatus(group([]))).toBe('draft');
    expect(groupStatus(group([draft()]))).toBe('draft');
    expect(groupStatus(group([draft({ jiraKey: 'BRIMO25-1' }), draft({ defectId: 'DF-02' })]))).toBe('partial');
    expect(groupStatus(group([draft({ jiraKey: 'BRIMO25-1' })]))).toBe('sent');
  });
});

describe('newGroup dan addBlankDefect', () => {
  it('newGroup mengisi createdAt dan updatedAt dari now, men-trim judul, dan menyalin defect', () => {
    const defects = [draft()];
    const g = newGroup({
      id: 'x',
      title: '  Judul  ',
      sitTaskKey: ' brimo25-7 ',
      sitTaskTitle: 'SIT',
      source: 'csv',
      defects,
      now: '2026-10-21T01:02:03.000Z',
    });
    expect(g).toMatchObject({ id: 'x', title: 'Judul', sitTaskKey: 'BRIMO25-7', source: 'csv' });
    expect(g.createdAt).toBe('2026-10-21T01:02:03.000Z');
    expect(g.updatedAt).toBe('2026-10-21T01:02:03.000Z');
    expect(g.defects).toEqual(defects);
    expect(g.defects).not.toBe(defects);
  });

  it('addBlankDefect memakai Defect ID berikutnya di dalam kelompok tanpa mengubah masukan', () => {
    const g = group([draft({ defectId: 'DF-03' }), draft({ defectId: 'DF-07' })]);
    const next = addBlankDefect(g, TODAY);
    expect(g.defects).toHaveLength(2);
    expect(next.defects).toHaveLength(3);
    expect(next.defects[2]).toMatchObject({
      defectId: 'DF-08',
      detectedDate: TODAY,
      description: '',
      assigneePn: '',
      jiraKey: null,
    });
    expect(addBlankDefect(group([]), TODAY).defects[0].defectId).toBe('DF-01');
  });
});

describe('updateDefectInGroup dan removeDefectFromGroup', () => {
  it('update hanya mengubah defect yang dituju', () => {
    const g = group([draft(), draft({ defectId: 'DF-02' })]);
    const next = updateDefectInGroup(g, 'DF-02', { assigneePn: '12345' });
    expect(next.defects[1].assigneePn).toBe('12345');
    expect(next.defects[0]).toBe(g.defects[0]);
    expect(g.defects[1].assigneePn).toBe('90187245');
    expect(updateDefectInGroup(g, 'DF-99', { description: 'x' })).toBe(g);
  });

  it('hapus ditolak bila defect punya key', () => {
    const g = group([draft({ jiraKey: 'BRIMO25-1' }), draft({ defectId: 'DF-02' })]);
    expect(removeDefectFromGroup(g, 'DF-01')).toBe(g);
    expect(removeDefectFromGroup(g, 'DF-02').defects.map((d) => d.defectId)).toEqual(['DF-01']);
    expect(g.defects).toHaveLength(2);
  });
});

describe('isValidPn dan defectReadiness', () => {
  it('PN hanya angka 5 sampai 12 digit', () => {
    expect(isValidPn('90187245')).toBe(true);
    expect(isValidPn(' 12345 ')).toBe(true);
    expect(isValidPn('1234')).toBe(false);
    expect(isValidPn('1234567890123')).toBe(false);
    expect(isValidPn('Rauf')).toBe(false);
    expect(isValidPn('')).toBe(false);
  });

  it('memberi status dan alasan', () => {
    expect(defectReadiness(draft(), TODAY)).toEqual({ status: 'ready', reasons: [] });
    expect(defectReadiness(draft({ jiraKey: 'BRIMO25-1', assigneePn: '' }), TODAY).status).toBe('created');
    expect(defectReadiness(draft({ assigneePn: 'Rauf', description: ' ', detectedDate: '' }), TODAY)).toEqual({
      status: 'incomplete',
      reasons: ['pn', 'description', 'date'],
    });
    expect(defectReadiness(draft({ detectedDate: '2026-02-30' }), TODAY).reasons).toEqual(['date']);
    expect(defectReadiness(draft({ closedDate: '2026-10-19' }), TODAY).reasons).toEqual(['date']);
    expect(defectReadiness(draft({ closedDate: '2026-10-20' }), TODAY).status).toBe('ready');
    expect(defectReadiness(draft({ detectedDate: '2026-10-26' }), TODAY).reasons).toEqual(['date']);
  });
});

describe('ringkasan dan daftar draft', () => {
  it('pendingDefects, canProceedToSend, pnBreakdown', () => {
    const g = group([
      draft({ jiraKey: 'BRIMO25-1' }),
      draft({ defectId: 'DF-02', assigneePn: '11111' }),
      draft({ defectId: 'DF-03', assigneePn: '22222' }),
      draft({ defectId: 'DF-04', assigneePn: '11111' }),
    ]);
    expect(pendingDefects(g).map((d) => d.defectId)).toEqual(['DF-02', 'DF-03', 'DF-04']);
    expect(canProceedToSend(g, TODAY)).toBe(true);
    expect(pnBreakdown(g)).toEqual([
      { pn: '11111', count: 2 },
      { pn: '22222', count: 1 },
    ]);
    expect(canProceedToSend(group([]), TODAY)).toBe(false);
    expect(canProceedToSend(group([draft({ jiraKey: 'BRIMO25-1' })]), TODAY)).toBe(false);
    expect(canProceedToSend(group([draft({ assigneePn: '' })]), TODAY)).toBe(false);
  });

  it('draftGroups memuat draft dan partial, terbaru dahulu; canDeleteGroup hanya tanpa key', () => {
    const a = group([draft()], { id: 'a', createdAt: '2026-10-01T00:00:00.000Z' });
    const b = group([draft({ jiraKey: 'K-1' }), draft({ defectId: 'DF-02' })], {
      id: 'b',
      createdAt: '2026-10-03T00:00:00.000Z',
    });
    const c = group([draft({ jiraKey: 'K-2' })], { id: 'c', createdAt: '2026-10-05T00:00:00.000Z' });
    const input = [a, b, c];
    expect(draftGroups(input).map((g) => g.id)).toEqual(['b', 'a']);
    expect(input.map((g) => g.id)).toEqual(['a', 'b', 'c']);
    expect(canDeleteGroup(a)).toBe(true);
    expect(canDeleteGroup(b)).toBe(false);
  });
});

// Generator kelompok: Defect ID unik, sebagian ber-key, field siap/tidak siap acak.
const isoArb = fc
  .tuple(fc.integer({ min: 2020, max: 2026 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

const defectArb = fc.record({
  hasKey: fc.boolean(),
  pn: fc.oneof(fc.stringMatching(/^\d{5,12}$/), fc.constantFrom('', 'Rauf', '1234', '12a45')),
  description: fc.oneof(fc.string({ minLength: 1 }).filter((s) => s.trim() !== ''), fc.constantFrom('', '  ')),
  detectedDate: fc.oneof(isoArb, fc.constantFrom('', '2026-02-30', '10/20/2026')),
});

const groupArb = fc.array(defectArb, { maxLength: 8 }).map((items) =>
  group(
    items.map((it, i) =>
      draft({
        defectId: `DF-${String(i + 1).padStart(2, '0')}`,
        jiraKey: it.hasKey ? `BRIMO25-${i + 1}` : null,
        assigneePn: it.pn,
        description: it.description,
        detectedDate: it.detectedDate,
      }),
    ),
  ),
);

describe('Property 1: Status kelompok mengikuti key', () => {
  // **Validates: Requirements 6.7, 12.1, 12.4**
  it('sent tepat bila ada defect dan semua ber-key, partial bila sebagian, draft bila tidak ada', () => {
    fc.assert(
      fc.property(groupArb, (g) => {
        const withKey = g.defects.filter((d) => d.jiraKey !== null).length;
        const total = g.defects.length;
        const expected = total > 0 && withKey === total ? 'sent' : withKey > 0 ? 'partial' : 'draft';
        expect(groupStatus(g)).toBe(expected);
        expect(draftGroups([g]).length).toBe(expected === 'sent' ? 0 : 1);
      }),
      { numRuns: 200 },
    );
  });
});

describe('Property 4: Siap kirim setara dengan semua defect siap', () => {
  // **Validates: Requirements 5.5, 5.7**
  it('canProceedToSend tepat bila ada defect tanpa key dan semuanya ready', () => {
    fc.assert(
      fc.property(groupArb, (g) => {
        const pending = g.defects.filter((d) => d.jiraKey === null);
        const expected = pending.length > 0 && pending.every((d) => defectReadiness(d, TODAY).status === 'ready');
        expect(canProceedToSend(g, TODAY)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});

describe('Property 5: Defect ber-key tidak dikirim ulang dan tidak bisa dihapus', () => {
  // **Validates: Requirements 5.4, 6.4, 12.3**
  it('pendingDefects tanpa key, dan hapus defect ber-key tidak mengubah kelompok', () => {
    fc.assert(
      fc.property(groupArb, fc.nat(), (g, pick) => {
        const snapshot = JSON.stringify(g);
        expect(pendingDefects(g).every((d) => d.jiraKey === null)).toBe(true);
        expect(pendingDefects(g).length).toBe(g.defects.filter((d) => d.jiraKey === null).length);
        if (g.defects.length > 0) {
          const target = g.defects[pick % g.defects.length];
          const result = removeDefectFromGroup(g, target.defectId);
          if (target.jiraKey !== null) {
            expect(result).toBe(g);
          } else {
            expect(result.defects.map((d) => d.defectId)).not.toContain(target.defectId);
            expect(result.defects.length).toBe(g.defects.length - 1);
          }
        }
        expect(JSON.stringify(g)).toBe(snapshot);
      }),
      { numRuns: 200 },
    );
  });
});
