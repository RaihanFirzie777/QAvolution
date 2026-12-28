// Phase 12 Enhancement Filter task 62.2: Draft_Workspace helpers (Requirement 63, Property 4, 5, 6).
import fc from 'fast-check';
import {
  EMPTY_WORKSPACE_FILTER_DRAFT,
  WORKSPACE_STATUS_OPTIONS,
  WORKSPACE_STATUS_TONE,
  applyWorkspacePatch,
  canApplyDraft,
  draftOf,
  type WorkspaceFilterDraft,
} from '../workspaceFilterDraft';
import { workspaceFilterCount } from '../filterCount';
import { isDateRangeInvalid, type WorkspaceFilter, type WorkspaceStatusFilter } from '../../store/workspaceSummary';

const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD in a small range so equal and reversed pairs are common. */
const isoDateArb: fc.Arbitrary<string> = fc
  .record({ y: fc.integer({ min: 2023, max: 2025 }), m: fc.integer({ min: 1, max: 12 }), d: fc.integer({ min: 1, max: 28 }) })
  .map(({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`);

const dateOrNullArb: fc.Arbitrary<string | null> = fc.option(isoDateArb, { nil: null });

const statusArb: fc.Arbitrary<WorkspaceStatusFilter> = fc.constantFrom<WorkspaceStatusFilter>('all', 'done', 'inProgress', 'draft');

const draftArb: fc.Arbitrary<WorkspaceFilterDraft> = fc.record({
  status: statusArb,
  dateFrom: dateOrNullArb,
  dateTo: dateOrNullArb,
});

/** Random drafts plus drafts where From equals To, so the equal-date edge is always covered. */
const validityDraftArb: fc.Arbitrary<WorkspaceFilterDraft> = fc.oneof(
  draftArb,
  fc.record({ status: statusArb, date: isoDateArb }).map(({ status, date }) => ({ status, dateFrom: date, dateTo: date })),
);

const filterArb: fc.Arbitrary<WorkspaceFilter> = fc.record({
  query: fc.string({ maxLength: 12 }),
  status: statusArb,
  dateFrom: dateOrNullArb,
  dateTo: dateOrNullArb,
});

describe('workspaceFilterDraft: contoh', () => {
  it('EMPTY_WORKSPACE_FILTER_DRAFT is all statuses with no date range', () => {
    expect(EMPTY_WORKSPACE_FILTER_DRAFT).toEqual({ status: 'all', dateFrom: null, dateTo: null });
    expect(workspaceFilterCount(EMPTY_WORKSPACE_FILTER_DRAFT)).toBe(0);
  });

  it('WORKSPACE_STATUS_OPTIONS keeps the chip order all, done, inProgress, draft', () => {
    expect([...WORKSPACE_STATUS_OPTIONS]).toEqual(['all', 'done', 'inProgress', 'draft']);
  });

  it('WORKSPACE_STATUS_TONE maps done to ok, inProgress to brand, draft to neutral', () => {
    expect(WORKSPACE_STATUS_TONE).toEqual({ done: 'ok', inProgress: 'brand', draft: 'neutral' });
  });

  it('canApplyDraft is true when From equals To and false when From is after To', () => {
    expect(canApplyDraft({ status: 'all', dateFrom: '2024-05-10', dateTo: '2024-05-10' })).toBe(true);
    expect(canApplyDraft({ status: 'done', dateFrom: '2024-05-11', dateTo: '2024-05-10' })).toBe(false);
  });
});

describe('workspaceFilterDraft: properti', () => {
  // Feature: phase12-enhancement-filter, Property 4: Penerapan Draft_Workspace (round-trip)
  // **Validates: Requirements 63.6, 63.12, 63.18**
  it('Property 4: applying a draft keeps the query, round-trips through draftOf, and mutates nothing', () => {
    fc.assert(
      fc.property(filterArb, draftArb, (f, d) => {
        const fBefore = { ...f };
        const dBefore = { ...d };
        const r = applyWorkspacePatch(f, d);
        expect(r.query).toBe(f.query);
        expect(draftOf(r)).toEqual(d);
        expect(applyWorkspacePatch(f, draftOf(f))).toEqual(f);
        expect(r).not.toBe(f);
        expect(draftOf(f)).not.toBe(draftOf(f));
        expect(f).toEqual(fBefore);
        expect(d).toEqual(dBefore);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase12-enhancement-filter, Property 5: Reset Draft_Workspace
  // **Validates: Requirements 63.11, 63.19**
  it('Property 5: applying the empty draft keeps the query, counts 0, and is idempotent', () => {
    fc.assert(
      fc.property(filterArb, (f) => {
        const r = applyWorkspacePatch(f, EMPTY_WORKSPACE_FILTER_DRAFT);
        expect(r.query).toBe(f.query);
        expect(workspaceFilterCount(r)).toBe(0);
        expect(applyWorkspacePatch(r, EMPTY_WORKSPACE_FILTER_DRAFT)).toEqual(r);
        expect(EMPTY_WORKSPACE_FILTER_DRAFT).toEqual({ status: 'all', dateFrom: null, dateTo: null });
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase12-enhancement-filter, Property 6: Validitas Draft_Workspace
  // **Validates: Requirements 63.9**
  it('Property 6: canApplyDraft is false exactly when both dates are set and From is after To', () => {
    fc.assert(
      fc.property(validityDraftArb, (d) => {
        const ok = canApplyDraft(d);
        expect(ok).toBe(!isDateRangeInvalid(d.dateFrom, d.dateTo));
        const reversed = d.dateFrom !== null && d.dateTo !== null && d.dateFrom > d.dateTo;
        expect(ok).toBe(!reversed);
      }),
      { numRuns: 100 },
    );
  });
});
