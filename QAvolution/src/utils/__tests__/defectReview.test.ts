import fc from 'fast-check';
import type { DefectDraft } from '../defectDraft';
import { addBlankDefect, type DefectGroup } from '../defectGroup';
import {
  applyGroupHeader,
  canEditGroupHeader,
  clampIndex,
  incompleteCount,
  indexAfterRemove,
  isValidGroupTitle,
  renameDefectId,
} from '../defectReview';
// Phase 10 Part 3 revisi, task 11.2: aturan murni langkah Review.

const TODAY = '2026-10-25';

function draft(over: Partial<DefectDraft> = {}): DefectDraft {
  return {
    defectId: 'DF-01',
    detectedDate: '2026-10-20',
    closedDate: null,
    description: 'Tombol login tidak merespons',
    assigneePn: '90187245',
    severity: '3-Medium',
    screenshotUri: null,
    jiraKey: null,
    jiraStatus: null,
    createdAt: '2026-10-20T00:00:00.000Z',
    ...over,
  };
}

function group(defects: DefectDraft[]): DefectGroup {
  return {
    id: 'g1',
    title: 'Login defect',
    sitTaskKey: 'BRIMO25-100',
    sitTaskTitle: 'SIT Login',
    source: 'manual',
    createdAt: '2026-10-20T00:00:00.000Z',
    updatedAt: '2026-10-20T00:00:00.000Z',
    defects,
  };
}

describe('renameDefectId', () => {
  const g = group([draft({ defectId: 'DF-01' }), draft({ defectId: 'DF-02' })]);

  it('renames to a trimmed unused id without mutating the input', () => {
    const r = renameDefectId(g, 'DF-02', '  DF-10 ');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.group.defects.map((d) => d.defectId)).toEqual(['DF-01', 'DF-10']);
    expect(g.defects[1].defectId).toBe('DF-02');
  });

  it('rejects ids that would duplicate another defect, case-insensitively', () => {
    expect(renameDefectId(g, 'DF-02', 'df-01')).toEqual({ ok: false, reason: 'duplicate' });
  });

  it('rejects empty, keyed, and unknown targets; same id is a no-op', () => {
    expect(renameDefectId(g, 'DF-01', '   ')).toEqual({ ok: false, reason: 'empty' });
    expect(renameDefectId(g, 'DF-99', 'DF-50')).toEqual({ ok: false, reason: 'notFound' });
    const keyed = group([draft({ jiraKey: 'BRIMO25-1' })]);
    expect(renameDefectId(keyed, 'DF-01', 'DF-05')).toEqual({ ok: false, reason: 'locked' });
    const same = renameDefectId(g, 'DF-01', 'DF-01');
    expect(same.ok && same.group).toBe(g);
  });

  it('property: ids stay unique after any sequence of renames and adds', () => {
    const op = fc.oneof(
      fc.record({ kind: fc.constant('rename' as const), at: fc.nat(20), to: fc.stringMatching(/^(DF|df)-0?[0-9]{1,2}$/) }),
      fc.record({ kind: fc.constant('add' as const) }),
    );
    fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), (ops) => {
        let g2 = group([draft({ defectId: 'DF-01' })]);
        for (const o of ops) {
          if (o.kind === 'add') g2 = addBlankDefect(g2, TODAY);
          else {
            const target = g2.defects[o.at % g2.defects.length];
            const r = renameDefectId(g2, target.defectId, o.to);
            if (r.ok) g2 = r.group;
          }
        }
        const norm = g2.defects.map((d) => d.defectId.trim().toUpperCase());
        return new Set(norm).size === norm.length;
      }),
      { numRuns: 200 },
    );
  });
});

describe('index helpers', () => {
  it('clamps to the list bounds', () => {
    expect(clampIndex(5, 3)).toBe(2);
    expect(clampIndex(-1, 3)).toBe(0);
    expect(clampIndex(2, 0)).toBe(0);
  });

  it('keeps the viewed defect when another one is removed', () => {
    expect(indexAfterRemove(3, 1, 5)).toBe(2);
    expect(indexAfterRemove(1, 3, 5)).toBe(1);
    expect(indexAfterRemove(2, 2, 5)).toBe(2);
    expect(indexAfterRemove(4, 4, 5)).toBe(3);
    expect(indexAfterRemove(0, 0, 1)).toBe(0);
  });

  it('property: after removal the index is in range and points at the same defect when it survived', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 30 }).chain((n) => fc.tuple(fc.constant(n), fc.nat(n - 1), fc.nat(n - 1))),
        ([n, current, removed]) => {
          const ids = Array.from({ length: n }, (_, i) => i);
          const after = ids.filter((i) => i !== removed);
          const idx = indexAfterRemove(current, removed, n);
          if (after.length === 0) return idx === 0;
          if (idx < 0 || idx >= after.length) return false;
          return removed === current ? true : after[idx] === current;
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('incompleteCount and header rules', () => {
  it('counts only pending defects that need completing', () => {
    const g = group([
      draft({ defectId: 'DF-01' }),
      draft({ defectId: 'DF-02', assigneePn: '' }),
      draft({ defectId: 'DF-03', description: ' ' }),
      draft({ defectId: 'DF-04', assigneePn: '', jiraKey: 'BRIMO25-9' }),
    ]);
    expect(incompleteCount(g, TODAY)).toBe(2);
  });

  it('allows header edits only without tickets and with a valid title', () => {
    const g = group([draft()]);
    expect(canEditGroupHeader(g)).toBe(true);
    const next = applyGroupHeader(g, { title: '  Baru ', sitTaskKey: 'brimo25-200', sitTaskTitle: 'SIT Baru' });
    expect(next).toMatchObject({ title: 'Baru', sitTaskKey: 'BRIMO25-200', sitTaskTitle: 'SIT Baru' });
    expect(applyGroupHeader(g, { title: ' ', sitTaskKey: 'X-1', sitTaskTitle: '' })).toBe(g);
    const keyed = group([draft({ jiraKey: 'BRIMO25-1' })]);
    expect(canEditGroupHeader(keyed)).toBe(false);
    expect(applyGroupHeader(keyed, { title: 'Baru', sitTaskKey: 'BRIMO25-200', sitTaskTitle: '' })).toBe(keyed);
    expect(isValidGroupTitle('a'.repeat(120))).toBe(true);
    expect(isValidGroupTitle('a'.repeat(121))).toBe(false);
  });
});
