// Phase 11 task 15.1: keputusan tombol kirim per TC (Requirement 9.2, 9.4, 9.5).
// Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
import * as fc from 'fast-check';

import type { RunResult } from '../../types/scenario';
import { lastSentResultOf, needsSend, sendAllTargets, splitStatusOnlyItems } from '../needsSend';

const RESULTS: Array<RunResult | null> = [null, 'Pass', 'Fail', 'Blocked'];
const ev = (id: string) => ({ id });
const none: ReadonlySet<string> = new Set();

describe('needsSend: contoh', () => {
  it('semua evidence terkirim dan status sama dengan yang terkirim: tidak perlu kirim', () => {
    expect(needsSend({ result: 'Pass', evidence: [ev('a')], sentIds: new Set(['a']), lastSentResult: 'Pass' })).toBe(false);
  });

  it('ada evidence belum terkirim: perlu kirim, apa pun statusnya', () => {
    expect(needsSend({ result: null, evidence: [ev('a'), ev('b')], sentIds: new Set(['a']), lastSentResult: null })).toBe(true);
    expect(needsSend({ result: 'Pass', evidence: [ev('b')], sentIds: none, lastSentResult: 'Pass' })).toBe(true);
  });

  it('hanya status berubah dari yang terkirim (Pass ke Fail): perlu kirim walau semua evidence terkirim', () => {
    expect(needsSend({ result: 'Fail', evidence: [ev('a')], sentIds: new Set(['a']), lastSentResult: 'Pass' })).toBe(true);
  });

  it('status terisi dan belum pernah terkirim (lastSentResult null atau undefined): perlu kirim', () => {
    expect(needsSend({ result: 'Blocked', evidence: [], sentIds: none, lastSentResult: null })).toBe(true);
    expect(needsSend({ result: 'Blocked', evidence: [], sentIds: none, lastSentResult: undefined })).toBe(true);
  });

  it('NOT RUN tidak pernah memicu kirim, juga bila terkirim sebelumnya Pass (Requirement 9.5)', () => {
    expect(needsSend({ result: null, evidence: [], sentIds: none, lastSentResult: 'Pass' })).toBe(false);
    expect(needsSend({ result: null, evidence: [ev('a')], sentIds: new Set(['a']), lastSentResult: 'Fail' })).toBe(false);
  });

  it('project Completed tidak pernah perlu kirim', () => {
    expect(needsSend({ result: 'Fail', evidence: [ev('x')], sentIds: none, lastSentResult: 'Pass', completed: true })).toBe(false);
  });
});

describe('needsSend: properti', () => {
  const resultArb = fc.constantFrom<RunResult | null>(...RESULTS);
  const idsArb = fc.uniqueArray(fc.constantFrom('a', 'b', 'c', 'd', 'e'), { maxLength: 5 });

  it('sama dengan: ada evidence belum terkirim ATAU (status bukan NOT RUN dan berbeda dari yang terkirim)', () => {
    fc.assert(
      fc.property(resultArb, resultArb, idsArb, idsArb, (result, last, evidenceIds, sentList) => {
        const sentIds = new Set(sentList);
        const expected =
          evidenceIds.some((id) => !sentIds.has(id)) || (result !== null && result !== last);
        expect(needsSend({ result, evidence: evidenceIds.map(ev), sentIds, lastSentResult: last })).toBe(expected);
      }),
    );
  });

  it('NOT RUN tanpa evidence belum terkirim tidak pernah perlu kirim; Completed tidak pernah perlu kirim', () => {
    fc.assert(
      fc.property(resultArb, idsArb, (last, ids) => {
        const sentIds = new Set(ids);
        expect(needsSend({ result: null, evidence: ids.map(ev), sentIds, lastSentResult: last })).toBe(false);
      }),
    );
    fc.assert(
      fc.property(resultArb, resultArb, idsArb, (result, last, ids) => {
        expect(needsSend({ result, evidence: ids.map(ev), sentIds: none, lastSentResult: last, completed: true })).toBe(false);
      }),
    );
  });
});

describe('lastSentResultOf', () => {
  it('project tertaut memakai Base_Hasil; TC yang tidak ada di base dianggap null', () => {
    const p = { scShared: true, scSync: { baseResults: { t1: 'Pass' as const, t2: null } }, sentResults: { t3: 'Fail' as const } };
    expect(lastSentResultOf(p, 't1')).toBe('Pass');
    expect(lastSentResultOf(p, 't2')).toBeNull();
    expect(lastSentResultOf(p, 't3')).toBeNull();
  });

  it('project lain memakai sentResults; tanpa catatan dianggap null', () => {
    const p = { sentResults: { t1: 'Fail' as const }, scSync: { baseResults: { t1: 'Pass' as const } } };
    expect(lastSentResultOf(p, 't1')).toBe('Fail');
    expect(lastSentResultOf(p, 't9')).toBeNull();
    expect(lastSentResultOf({}, 't1')).toBeNull();
    expect(lastSentResultOf(undefined, 't1')).toBeNull();
  });
});

// Phase 11 task 18.1: "Update and Send All" hanya mengirim TC yang berubah (Requirement 9.4, 9.6).
describe('sendAllTargets: contoh', () => {
  const tcs = [{ id: 't1' }, { id: 't2' }, { id: 't3' }, { id: 't4' }];
  const base = {
    testCases: tcs,
    resultOf: (_id: string): RunResult | null => null,
    evidenceOf: (_id: string): Array<{ id: string }> => [],
    sentIds: none,
    project: { scShared: true, status: 'Approved', scSync: { baseResults: {} as Record<string, RunResult | null> } },
  };

  it('hanya TC dengan status berbeda dari Base_Hasil atau evidence belum terkirim, bernomor mulai 1', () => {
    const results: Record<string, RunResult | null> = { t1: 'Pass', t2: 'Fail', t3: 'Pass', t4: null };
    const evidence: Record<string, Array<{ id: string }>> = { t4: [ev('e1')] };
    const out = sendAllTargets({
      ...base,
      resultOf: (id) => results[id] ?? null,
      evidenceOf: (id) => evidence[id] ?? [],
      project: { scShared: true, status: 'Approved', scSync: { baseResults: { t1: 'Pass', t2: 'Pass', t3: null } } },
    });
    // t1 sama dengan base (tidak ikut), t2 berubah, t3 baru terisi, t4 punya evidence belum terkirim.
    expect(out).toEqual([2, 3, 4]);
  });

  it('project non-tertaut memakai sentResults', () => {
    const out = sendAllTargets({
      ...base,
      resultOf: (id) => (id === 't1' ? 'Pass' : id === 't2' ? 'Fail' : null),
      project: { status: 'Approved', sentResults: { t1: 'Pass', t2: 'Pass' } },
    });
    expect(out).toEqual([2]);
  });

  it('evidence yang sudah terkirim dan status sama: daftar kosong', () => {
    const out = sendAllTargets({
      ...base,
      resultOf: () => 'Pass',
      evidenceOf: (id) => [ev(`${id}-e`)],
      sentIds: new Set(tcs.map((t) => `${t.id}-e`)),
      project: { scShared: true, status: 'Approved', scSync: { baseResults: { t1: 'Pass', t2: 'Pass', t3: 'Pass', t4: 'Pass' } } },
    });
    expect(out).toEqual([]);
  });

  it('TC dikecualikan tidak ikut walau berubah; project Completed menghasilkan daftar kosong', () => {
    const changed = { ...base, resultOf: () => 'Fail' as RunResult };
    expect(sendAllTargets({ ...changed, excludedIds: new Set(['t2', 't4']) })).toEqual([1, 3]);
    expect(sendAllTargets({ ...changed, project: { ...base.project, status: 'Completed' } })).toEqual([]);
  });
});

describe('sendAllTargets: properti', () => {
  const resultArb = fc.constantFrom<RunResult | null>(...RESULTS);
  const caseArb = fc.record({
    result: resultArb,
    last: resultArb,
    evidence: fc.uniqueArray(fc.constantFrom('a', 'b', 'c'), { maxLength: 3 }),
    excluded: fc.boolean(),
  });
  const casesArb = fc.array(caseArb, { maxLength: 8 });

  /** Susun masukan sendAllTargets dari kasus acak (id evidence unik per TC). */
  function build(cases: Array<{ result: RunResult | null; last: RunResult | null; evidence: string[]; excluded: boolean }>, sentSome: boolean) {
    const testCases = cases.map((_, i) => ({ id: `t${i}` }));
    const sent = new Set<string>();
    cases.forEach((c, i) => c.evidence.forEach((e, k) => sentSome && k % 2 === 0 && sent.add(`t${i}-${e}`)));
    const baseResults: Record<string, RunResult | null> = {};
    cases.forEach((c, i) => (baseResults[`t${i}`] = c.last));
    const input = {
      testCases,
      resultOf: (id: string) => cases[Number(id.slice(1))].result,
      evidenceOf: (id: string) => cases[Number(id.slice(1))].evidence.map((e) => ev(`${id}-${e}`)),
      sentIds: sent as ReadonlySet<string>,
      project: { scShared: true, status: 'Approved', scSync: { baseResults } },
      excludedIds: new Set(cases.flatMap((c, i) => (c.excluded ? [`t${i}`] : []))) as ReadonlySet<string>,
    };
    return { input, sent };
  }

  it('subset berurutan tanpa duplikat; tidak ada TC tanpa perubahan atau yang dikecualikan', () => {
    fc.assert(
      fc.property(casesArb, fc.boolean(), (cases, sentSome) => {
        const { input, sent } = build(cases, sentSome);
        const out = sendAllTargets(input);
        expect(new Set(out).size).toBe(out.length);
        expect([...out].sort((a, b) => a - b)).toEqual(out);
        out.forEach((no) => expect(no >= 1 && no <= cases.length).toBe(true));
        cases.forEach((c, i) => {
          const changed =
            c.evidence.some((e) => !sent.has(`t${i}-${e}`)) || (c.result !== null && c.result !== c.last);
          expect(out.includes(i + 1)).toBe(changed && !c.excluded);
        });
      }),
    );
  });

  it('kosong bila tidak ada perubahan: status sama dengan terkirim (atau NOT RUN) dan semua evidence terkirim', () => {
    fc.assert(
      fc.property(casesArb, (cases) => {
        const unchanged = cases.map((c) => ({ ...c, result: c.result === null ? null : c.last }));
        const { input } = build(unchanged, true);
        const allSent = { ...input, sentIds: new Set(unchanged.flatMap((c, i) => c.evidence.map((e) => `t${i}-${e}`))) };
        expect(sendAllTargets(allSent)).toEqual([]);
      }),
    );
  });

  it('project Completed selalu kosong', () => {
    fc.assert(
      fc.property(casesArb, (cases) => {
        const { input } = build(cases, false);
        expect(sendAllTargets({ ...input, project: { ...input.project, status: 'Completed' } })).toEqual([]);
      }),
    );
  });
});

describe('splitStatusOnlyItems', () => {
  const items = [
    { testCaseNo: 1, status: 'sent', failures: [] },
    { testCaseNo: 2, status: 'no_evidence', failures: [] },
    { testCaseNo: 3, status: 'no_evidence', failures: [] },
    { testCaseNo: 4, status: 'not_found', failures: [] },
  ];
  const resultOf = (no: number): RunResult | null => (no === 2 ? 'Fail' : null);

  it('no_evidence dengan status terisi menjadi sent dan dicatat sebagai hanya-status; lainnya tetap', () => {
    const out = splitStatusOnlyItems(items, resultOf);
    expect(out.items.map((i) => i.status)).toEqual(['sent', 'sent', 'no_evidence', 'not_found']);
    expect([...out.statusOnlyNos]).toEqual([2]);
  });

  it('tidak mengubah masukan', () => {
    const copy = JSON.parse(JSON.stringify(items));
    splitStatusOnlyItems(items, resultOf);
    expect(items).toEqual(copy);
  });
});
