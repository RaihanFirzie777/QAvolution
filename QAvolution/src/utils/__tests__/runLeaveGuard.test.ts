import fc from 'fast-check';

import type { EvidenceItem, RunResult, RunTestCaseResult } from '../../types/scenario';
import { hasUnsentStatusChanges, revertStatuses, snapshotStatuses } from '../runLeaveGuard';

type Results = Record<string, RunTestCaseResult>;

function ev(id: string, tc: string): EvidenceItem {
  return { id, testCaseId: tc, type: 'image', uri: `file:///${id}.png`, device: 'Android', capturedAt: '2025-01-01T00:00:00Z' };
}
function entry(id: string, result: RunResult | null, evidence: EvidenceItem[] = []): RunTestCaseResult {
  return { scenarioTestCaseId: id, result, evidence };
}

const IDS = ['a', 'b', 'c'];

describe('runLeaveGuard', () => {
  it('returns false without changes', () => {
    const base: Results = { a: entry('a', 'Pass'), b: entry('b', null) };
    expect(hasUnsentStatusChanges(base, snapshotStatuses(base), IDS)).toBe(false);
  });

  it('returns true when a TC changes from null to Pass', () => {
    const base: Results = { a: entry('a', null) };
    const cur: Results = { a: entry('a', 'Pass') };
    expect(hasUnsentStatusChanges(base, cur, IDS)).toBe(true);
  });

  it('returns false after returning to the initial value', () => {
    const base: Results = { a: entry('a', null) };
    const cur: Results = { a: entry('a', null) };
    expect(hasUnsentStatusChanges(base, cur, IDS)).toBe(false);
  });

  it('treats undefined, null and missing as equal', () => {
    const base: Results = { a: { scenarioTestCaseId: 'a', result: undefined as unknown as null, evidence: [] } };
    const cur: Results = { a: entry('a', null) };
    expect(hasUnsentStatusChanges(base, cur, IDS)).toBe(false);
    expect(hasUnsentStatusChanges({}, cur, IDS)).toBe(false);
    expect(hasUnsentStatusChanges(base, {}, IDS)).toBe(false);
  });

  it('ignores ids outside testCaseIds', () => {
    const base: Results = {};
    const cur: Results = { z: entry('z', 'Fail') };
    expect(hasUnsentStatusChanges(base, cur, IDS)).toBe(false);
  });

  it('ignores evidence-only differences', () => {
    const base: Results = { a: entry('a', 'Pass') };
    const cur: Results = { a: entry('a', 'Pass', [ev('e1', 'a')]) };
    expect(hasUnsentStatusChanges(base, cur, IDS)).toBe(false);
  });

  it('revertStatuses restores baseline status but keeps current evidence', () => {
    const base: Results = { a: entry('a', 'Pass'), b: entry('b', null) };
    const cur: Results = {
      a: entry('a', 'Fail', [ev('e1', 'a')]),
      b: entry('b', 'Blocked', [ev('e2', 'b')]),
      c: entry('c', null),
    };
    const out = revertStatuses(base, cur, IDS);
    expect(out.a.result).toBe('Pass');
    expect(out.a.evidence).toEqual([ev('e1', 'a')]);
    expect(out.b.result).toBeNull();
    expect(out.b.evidence).toEqual([ev('e2', 'b')]);
    expect(out.c).toEqual(entry('c', null));
  });

  it('revertStatuses does not create entries when both are null and does not mutate input', () => {
    const base: Results = { a: entry('a', 'Pass') };
    const cur: Results = { a: entry('a', 'Fail', [ev('e1', 'a')]) };
    const baseCopy = JSON.parse(JSON.stringify(base));
    const curCopy = JSON.parse(JSON.stringify(cur));
    const out = revertStatuses(base, cur, IDS);
    expect(Object.keys(out)).toEqual(['a']);
    expect(out).not.toBe(cur);
    expect(base).toEqual(baseCopy);
    expect(cur).toEqual(curCopy);
  });

  it('snapshotStatuses produces an independent copy', () => {
    const src: Results = { a: entry('a', 'Pass', [ev('e1', 'a')]) };
    const snap = snapshotStatuses(src);
    src.a.result = 'Fail';
    src.a.evidence.push(ev('e2', 'a'));
    src.b = entry('b', 'Pass');
    expect(snap.a.result).toBe('Pass');
    expect(snap.a.evidence).toHaveLength(1);
    expect(snap.b).toBeUndefined();
  });

  it('property: after revertStatuses there are no unsent status changes', () => {
    const idArb = fc.constantFrom('a', 'b', 'c', 'd', 'e');
    const resArb = fc.constantFrom<RunResult | null | undefined>('Pass', 'Fail', 'Blocked', null, undefined);
    const resultsArb = fc
      .array(fc.tuple(idArb, resArb, fc.nat(2)), { maxLength: 5 })
      .map((rows) => {
        const out: Results = {};
        for (const [id, result, n] of rows) {
          out[id] = {
            scenarioTestCaseId: id,
            result: result as RunResult | null,
            evidence: Array.from({ length: n }, (_, i) => ev(`${id}${i}`, id)),
          };
        }
        return out;
      });
    fc.assert(
      fc.property(resultsArb, resultsArb, fc.subarray(['a', 'b', 'c', 'd', 'e', 'x']), (baseline, current, ids) => {
        const out = revertStatuses(baseline, current, ids);
        expect(hasUnsentStatusChanges(baseline, out, ids)).toBe(false);
        for (const id of Object.keys(current)) expect(out[id].evidence).toEqual(current[id].evidence);
      }),
    );
  });
});
