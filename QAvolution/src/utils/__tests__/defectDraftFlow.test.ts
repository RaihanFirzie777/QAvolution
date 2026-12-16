// Phase 10 (task 35.3): tes murni dan properti untuk utils/defectDraftFlow.
// **Validates: Requirements 36.7, 36.8, 37.2, 37.3, 37.5**
import fc from 'fast-check';
import {
  batchProgressText,
  canAddDraft,
  cancelAction,
  createdToastCount,
  nextDraftsAfterRun,
  taskLocked,
  type DraftRunResult,
} from '../defectDraftFlow';
import { newDraftItem, type TicketDraftItem } from '../ticketDraft';

const RUNS = { numRuns: 100 };
const t = (key: string, vars?: Record<string, string | number>) => `${key}|${vars?.n}|${vars?.total}`;
const draft = (id: string): TicketDraftItem => newDraftItem({ id, priority: 'Medium' });

describe('batchProgressText', () => {
  it('passes n and total to the progress key', () => {
    expect(batchProgressText(2, 5, t)).toBe('defect.draft.progress|2|5');
  });

  it('clamps n into 1..total', () => {
    expect(batchProgressText(0, 3, t)).toBe('defect.draft.progress|1|3');
    expect(batchProgressText(9, 3, t)).toBe('defect.draft.progress|3|3');
    expect(batchProgressText(1, 0, t)).toBe('defect.draft.progress|1|1');
  });

  it('property: n always lies within 1..total', () => {
    fc.assert(
      fc.property(fc.integer({ min: -5, max: 50 }), fc.integer({ min: 1, max: 30 }), (n, total) => {
        const [, rn, rt] = batchProgressText(n, total, t).split('|').map(Number);
        return rn >= 1 && rn <= rt && rt === total;
      }),
      RUNS,
    );
  });
});

describe('nextDraftsAfterRun', () => {
  it('removes only the drafts that succeeded and keeps the order of the rest', () => {
    const drafts = ['a', 'b', 'c', 'd'].map(draft);
    const results: DraftRunResult[] = [
      { id: 'a', ok: true, key: 'X-1' },
      { id: 'b', ok: false },
      { id: 'c', ok: true, key: 'X-2', attachmentFailed: true },
    ];
    expect(nextDraftsAfterRun(drafts, results).map((d) => d.id)).toEqual(['b', 'd']);
    expect(drafts).toHaveLength(4);
  });

  it('property: result ids are exactly the ok ones removed, order preserved', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.string({ minLength: 1, maxLength: 4 }), { maxLength: 12 }),
        fc.array(fc.boolean(), { maxLength: 12 }),
        (ids, flags) => {
          const drafts = ids.map(draft);
          const results: DraftRunResult[] = ids.map((id, i) => ({ id, ok: flags[i] ?? false }));
          const out = nextDraftsAfterRun(drafts, results).map((d) => d.id);
          const expected = ids.filter((_, i) => !(flags[i] ?? false));
          return JSON.stringify(out) === JSON.stringify(expected);
        },
      ),
      RUNS,
    );
  });
});

describe('cancelAction', () => {
  it('ignores while busy and confirms otherwise, even for an empty page', () => {
    expect(cancelAction({ busy: true })).toBe('ignore');
    expect(cancelAction({ busy: false })).toBe('confirm');
  });

  it('property: busy always ignores', () => {
    fc.assert(fc.property(fc.constant(null), () => cancelAction({ busy: true }) === 'ignore'), RUNS);
  });
});

describe('canAddDraft', () => {
  it('needs a verified Jira Task and no busy operation', () => {
    expect(canAddDraft({ taskVerified: true, busy: false })).toBe(true);
    expect(canAddDraft({ taskVerified: false, busy: false })).toBe(false);
    expect(canAddDraft({ taskVerified: true, busy: true })).toBe(false);
  });
});

describe('taskLocked', () => {
  it('locks only when verified and there is a draft or a session ticket', () => {
    expect(taskLocked({ draftCount: 0, createdCount: 0, taskVerified: true })).toBe(false);
    expect(taskLocked({ draftCount: 1, createdCount: 0, taskVerified: true })).toBe(true);
    expect(taskLocked({ draftCount: 0, createdCount: 2, taskVerified: true })).toBe(true);
    expect(taskLocked({ draftCount: 3, createdCount: 2, taskVerified: false })).toBe(false);
  });

  it('property: locked exactly when verified and (drafts > 0 or tickets > 0)', () => {
    fc.assert(
      fc.property(fc.nat(20), fc.nat(20), fc.boolean(), (draftCount, createdCount, taskVerified) => {
        return (
          taskLocked({ draftCount, createdCount, taskVerified }) === (taskVerified && (draftCount > 0 || createdCount > 0))
        );
      }),
      RUNS,
    );
  });
});

describe('createdToastCount', () => {
  it('returns a non-negative integer', () => {
    expect(createdToastCount(3)).toBe(3);
    expect(createdToastCount(-2)).toBe(0);
    expect(createdToastCount(2.9)).toBe(2);
    expect(createdToastCount(Number.NaN)).toBe(0);
  });
});
