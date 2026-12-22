import fc from 'fast-check';
import { diffContent, matchTestCases, mergeResult, planSync } from '../sharedSync';
import type { FieldKey, SyncPlanInput } from '../sharedSync';
import type { ParsedScTc } from '../confluenceTcParse';
import type { RunResult, ScenarioTestCase } from '../../types/scenario';

type R = RunResult | null;
const RESULTS: R[] = [null, 'Pass', 'Fail', 'Blocked'];

function tc(order: number, over: Partial<ScenarioTestCase> = {}): ScenarioTestCase {
  return {
    id: `tc${order}`,
    projectId: 'p1',
    functionName: 'Login',
    name: `Scenario ${order}`,
    testData: 'Username',
    steps: ['Buka aplikasi', 'Klik Login'],
    expectedResult: 'Login sukses',
    order,
    ...over,
  };
}

function page(position: number, over: Partial<ParsedScTc> = {}): ParsedScTc {
  return {
    position,
    testCaseNo: position,
    jiraKey: null,
    functionName: 'Login',
    name: `Scenario ${position}`,
    testData: 'Username',
    steps: ['Buka aplikasi', 'Klik Login'],
    expectedResult: 'Login sukses',
    result: null,
    complete: true,
    ...over,
  };
}

function deepFreeze<T>(o: T): T {
  if (o !== null && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

describe('mergeResult: tiga arah', () => {
  it('local == remote -> none, termasuk semua nilai sama dan base berbeda', () => {
    for (const a of RESULTS) for (const b of RESULTS) {
      expect(mergeResult(a, b, a)).toEqual({ action: 'none', value: a });
    }
  });

  it('local == base, remote berbeda -> apply nilai halaman', () => {
    expect(mergeResult(null, null, 'Pass')).toEqual({ action: 'apply', value: 'Pass' });
    expect(mergeResult('Pass', 'Pass', 'Fail')).toEqual({ action: 'apply', value: 'Fail' });
    expect(mergeResult('Fail', 'Fail', null)).toEqual({ action: 'apply', value: null });
  });

  it('local berbeda dari base, remote == base -> keep nilai lokal', () => {
    expect(mergeResult('Pass', null, null)).toEqual({ action: 'keep', value: 'Pass' });
    expect(mergeResult(null, 'Blocked', 'Blocked')).toEqual({ action: 'keep', value: null });
    expect(mergeResult('Fail', 'Pass', 'Pass')).toEqual({ action: 'keep', value: 'Fail' });
  });

  it('ketiganya berbeda atau local dan remote sama-sama berubah berbeda -> conflict nilai lokal', () => {
    expect(mergeResult('Pass', null, 'Fail')).toEqual({ action: 'conflict', value: 'Pass' });
    expect(mergeResult(null, 'Pass', 'Fail')).toEqual({ action: 'conflict', value: null });
    expect(mergeResult('Blocked', 'Pass', null)).toEqual({ action: 'conflict', value: 'Blocked' });
  });

  it('semua 64 kombinasi menghasilkan tepat satu aksi sesuai aturan', () => {
    for (const l of RESULTS) for (const b of RESULTS) for (const r of RESULTS) {
      const d = mergeResult(l, b, r);
      if (l === r) expect(d.action).toBe('none');
      else if (l === b) expect(d).toEqual({ action: 'apply', value: r });
      else if (r === b) expect(d).toEqual({ action: 'keep', value: l });
      else expect(d).toEqual({ action: 'conflict', value: l });
    }
  });

  const resultArb = fc.constantFrom<R>(...RESULTS);

  it('properti: tidak pernah conflict bila local == base atau local == remote', () => {
    fc.assert(
      fc.property(resultArb, resultArb, (l, other) => {
        expect(mergeResult(l, l, other).action).not.toBe('conflict'); // local == base
        expect(mergeResult(l, other, l).action).not.toBe('conflict'); // local == remote
      }),
    );
  });

  it('properti: menerapkan keputusan lalu menjalankan ulang menghasilkan none', () => {
    fc.assert(
      fc.property(resultArb, resultArb, resultArb, (l, b, r) => {
        const d = mergeResult(l, b, r);
        // apply: lokal mengikuti halaman. keep dan conflict (Kirim punya saya): hasil dikirim, halaman dan base = value.
        // conflict (Pakai Confluence): lokal = halaman, base = halaman.
        const afterSend = mergeResult(d.value, d.value, d.action === 'apply' ? r : d.value);
        expect(afterSend.action).toBe('none');
        if (d.action === 'conflict') expect(mergeResult(r, r, r).action).toBe('none');
        if (d.action === 'apply') expect(mergeResult(d.value, r, r).action).toBe('none');
      }),
    );
  });
});

describe('diffContent', () => {
  it('isi sama setelah normalisasi (trim, CRLF, spasi tepi baris) -> tidak ada perbedaan', () => {
    const local = tc(1, { name: '  Scenario 1 ', testData: 'A \r\nB', steps: [' Buka aplikasi ', 'Klik Login', ' '] });
    const remote = page(1, { testData: 'A\nB' });
    expect(diffContent(local, remote)).toEqual({ changed: [], patch: {}, skipped: false });
  });

  it('patch hanya berisi field yang berbeda', () => {
    const d = diffContent(tc(1), page(1, { name: 'Nama baru', steps: ['Satu', 'Dua', 'Tiga'] }));
    expect(d.skipped).toBe(false);
    expect(d.changed).toEqual(['name', 'steps']);
    expect(d.patch).toEqual({ name: 'Nama baru', steps: ['Satu', 'Dua', 'Tiga'] });
  });

  it('Input Data kosong di halaman yang lengkap boleh menjadi patch (testData boleh kosong)', () => {
    const d = diffContent(tc(1), page(1, { testData: '' }));
    expect(d.changed).toEqual(['testData']);
    expect(d.patch).toEqual({ testData: '' });
  });

  it('TC halaman tidak lengkap -> dilewati, patch kosong', () => {
    const d = diffContent(tc(1), page(1, { complete: false, name: '', steps: [], expectedResult: '' }));
    expect(d).toEqual({ changed: [], patch: {}, skipped: true });
  });

  it('complete true tetapi field wajib kosong -> tetap dilewati', () => {
    expect(diffContent(tc(1), page(1, { expectedResult: '  ' })).skipped).toBe(true);
    expect(diffContent(tc(1), page(1, { steps: [' '] })).skipped).toBe(true);
  });

  it('tidak mengubah masukan', () => {
    const local = deepFreeze(tc(1));
    const remote = deepFreeze(page(1, { name: 'Lain' }));
    expect(() => diffContent(local, remote)).not.toThrow();
  });
});

describe('matchTestCases', () => {
  it('mencocokkan menurut nomor halaman (testCaseNo ?? position)', () => {
    const m = matchTestCases(
      [tc(1), tc(2), tc(3)],
      [page(1, { testCaseNo: 1 }), page(2, { testCaseNo: null }), page(3, { testCaseNo: 3 })],
    );
    expect(m.pairs.map((p) => [p.local.id, p.remote.position, p.nameDiffers])).toEqual([
      ['tc1', 1, false],
      ['tc2', 2, false],
      ['tc3', 3, false],
    ]);
    expect(m.localOnly).toEqual([]);
    expect(m.remoteOnly).toEqual([]);
    expect(m.mismatches).toEqual([]);
  });

  it('nomor sama nama beda -> nameDiffers dan mismatch nameDiffers', () => {
    const m = matchTestCases([tc(1)], [page(1, { name: 'Nama lain sama sekali' })]);
    expect(m.pairs).toHaveLength(1);
    expect(m.pairs[0].nameDiffers).toBe(true);
    expect(m.mismatches).toEqual([
      { type: 'nameDiffers', tcId: 'tc1', localName: 'Scenario 1', remoteName: 'Nama lain sama sekali', remotePosition: 1 },
    ]);
  });

  it('nama dibandingkan setelah normalisasi (besar/kecil, spasi)', () => {
    const m = matchTestCases([tc(1, { name: 'Login  Sukses' })], [page(1, { name: ' login sukses ' })]);
    expect(m.pairs[0].nameDiffers).toBe(false);
  });

  it('nomor tidak ada di halaman -> dicoba dengan nama Scenario', () => {
    const m = matchTestCases([tc(5, { name: 'Transfer' })], [page(1, { name: 'Transfer', testCaseNo: 9 })]);
    expect(m.pairs).toHaveLength(1);
    expect(m.pairs[0]).toMatchObject({ nameDiffers: false, matchedBy: 'name' });
    expect(m.mismatches).toEqual([]);
  });

  it('nomor lebih dulu daripada nama: nama tidak mencuri halaman yang cocok nomor dengan TC lain', () => {
    const m = matchTestCases(
      [tc(1, { name: 'A' }), tc(3, { name: 'B' })],
      [page(1, { name: 'A', testCaseNo: 1 }), page(2, { name: 'B', testCaseNo: 2 })],
    );
    expect(m.pairs.map((p) => [p.local.id, p.remote.position, p.matchedBy])).toEqual([
      ['tc1', 1, 'number'],
      ['tc3', 2, 'name'],
    ]);
  });

  it('lokal tak berpasangan -> localOnly; halaman tak berpasangan -> remoteOnly', () => {
    const m = matchTestCases([tc(1), tc(2, { name: 'Hanya lokal' })], [page(1), page(7, { name: 'Hanya halaman' })]);
    expect(m.pairs.map((p) => p.local.id)).toEqual(['tc1']);
    expect(m.localOnly.map((t) => t.id)).toEqual(['tc2']);
    expect(m.remoteOnly.map((r) => r.position)).toEqual([7]);
    expect(m.mismatches).toEqual([
      { type: 'localOnly', tcId: 'tc2' },
      { type: 'remoteOnly', position: 7, testCaseNo: 7, name: 'Hanya halaman' },
    ]);
  });


  it('nomor ganda di halaman: halaman kedua tidak dipakai dua kali', () => {
    const m = matchTestCases([tc(1, { name: 'X' })], [page(1, { testCaseNo: 1, name: 'X' }), page(2, { testCaseNo: 1, name: 'X' })]);
    expect(m.pairs).toHaveLength(1);
    expect(m.remoteOnly).toHaveLength(1);
  });

  it('masukan kosong atau bukan array tidak throw', () => {
    expect(matchTestCases([], [])).toEqual({ pairs: [], localOnly: [], remoteOnly: [], mismatches: [] });
    expect(() => matchTestCases(undefined as never, null as never)).not.toThrow();
  });
});

describe('planSync: Draft, Approved, Completed', () => {
  function input(status: SyncPlanInput['status']): SyncPlanInput {
    return {
      localTcs: [tc(1), tc(2), tc(3), tc(4, { name: 'Hanya lokal' })],
      localResults: { tc1: 'Pass', tc2: null, tc3: 'Fail', tc4: 'Pass' },
      baseResults: { tc1: null, tc2: null, tc3: 'Blocked' },
      remote: [
        page(1, { result: null, name: 'Scenario 1' }),
        page(2, { result: 'Pass', functionName: 'Logout' }),
        page(3, { result: 'Pass', complete: false, steps: [], expectedResult: '' }),
        page(9, { name: 'Hanya halaman' }),
      ],
      status,
    };
  }

  it('Approved: hasil digabung, isi diterapkan, TC tidak lengkap dilewati', () => {
    const p = planSync(input('Approved'));
    expect(p.resultActions).toEqual([
      { tcId: 'tc1', action: 'keep', value: 'Pass' },
      { tcId: 'tc2', action: 'apply', value: 'Pass' },
      { tcId: 'tc3', action: 'conflict', value: 'Fail' },
    ]);
    expect(p.conflicts).toEqual(['tc3']);
    expect(p.contentPatches).toEqual([{ tcId: 'tc2', patch: { functionName: 'Logout' } }]);
    expect(p.contentDiffs).toEqual([]);
    expect(p.skippedTcIds).toEqual(['tc3']);
    expect(p.mismatches).toEqual([
      { type: 'localOnly', tcId: 'tc4' },
      { type: 'remoteOnly', position: 9, testCaseNo: 9, name: 'Hanya halaman' },
    ]);
  });

  it('Draft: isi hanya ditandai (contentDiffs), tanpa contentPatches', () => {
    const p = planSync(input('Draft'));
    expect(p.contentPatches).toEqual([]);
    expect(p.contentDiffs).toEqual([{ tcId: 'tc2', changed: ['functionName'] }]);
    expect(p.resultActions).toHaveLength(3);
  });

  it('Completed: rencana kosong', () => {
    expect(planSync(input('Completed'))).toEqual({
      resultActions: [],
      contentPatches: [],
      contentDiffs: [],
      conflicts: [],
      skippedTcIds: [],
      mismatches: [],
    });
  });

  it('pasangan nameDiffers tidak diterapkan (hasil maupun isi), hanya masuk mismatches', () => {
    const p = planSync({
      localTcs: [tc(1)],
      localResults: { tc1: null },
      baseResults: {},
      remote: [page(1, { name: 'Nama berbeda', result: 'Pass', functionName: 'Lain' })],
      status: 'Approved',
    });
    expect(p.resultActions).toEqual([]);
    expect(p.contentPatches).toEqual([]);
    expect(p.mismatches).toEqual([
      { type: 'nameDiffers', tcId: 'tc1', localName: 'Scenario 1', remoteName: 'Nama berbeda', remotePosition: 1 },
    ]);
  });

  it('kunci tcId seperti "constructor" tidak dibaca dari prototipe', () => {
    const p = planSync({
      localTcs: [tc(1, { id: 'constructor' })],
      localResults: {},
      baseResults: {},
      remote: [page(1, { result: 'Pass' })],
      status: 'Approved',
    });
    expect(p.resultActions).toEqual([{ tcId: 'constructor', action: 'apply', value: 'Pass' }]);
  });
});

// ------------------------------- properti fast-check -------------------------------

const NAMES = ['Login', 'login ', 'Transfer', 'Bayar', 'Topup', ''];
const nameArb = fc.constantFrom(...NAMES);
const textArb = fc.constantFrom('', 'a', 'a\nb', ' a ', 'a\r\nb', 'Data X', 'Login sukses');
const stepsArb = fc.array(fc.constantFrom('', ' ', 'Buka', 'Klik', 'Isi form'), { maxLength: 4 });
const resultArb = fc.constantFrom<R>(...RESULTS);

const localTcsArb = fc
  .array(
    fc.record({
      name: nameArb,
      functionName: fc.constantFrom('Login', 'Pay', ''),
      testData: textArb,
      steps: stepsArb,
      expectedResult: textArb,
    }),
    { maxLength: 6 },
  )
  .map((rows) => rows.map((r, i) => tc(i + 1, r)));

const remoteArb = fc
  .array(
    fc.record({
      testCaseNo: fc.option(fc.integer({ min: 1, max: 8 }), { nil: null }),
      name: nameArb,
      functionName: fc.constantFrom('Login', 'Pay', ''),
      testData: textArb,
      steps: stepsArb,
      expectedResult: textArb,
      result: resultArb,
      complete: fc.boolean(),
    }),
    { maxLength: 7 },
  )
  .map((rows) => rows.map((r, i) => page(i + 1, r)));

function planInputArb(status: SyncPlanInput['status']): fc.Arbitrary<SyncPlanInput> {
  return fc
    .tuple(localTcsArb, remoteArb, fc.array(resultArb, { minLength: 6, maxLength: 6 }), fc.array(resultArb, { minLength: 6, maxLength: 6 }))
    .map(([localTcs, remote, lr, br]) => ({
      localTcs,
      remote,
      status,
      localResults: Object.fromEntries(localTcs.map((t, i) => [t.id, lr[i]])),
      baseResults: Object.fromEntries(localTcs.map((t, i) => [t.id, br[i]])),
    }));
}

describe('properti sharedSync', () => {
  it('matchTestCases: tiap TC lokal dan tiap halaman dipakai paling banyak sekali', () => {
    fc.assert(
      fc.property(localTcsArb, remoteArb, (locals, remotes) => {
        const m = matchTestCases(locals, remotes);
        const pairedLocal = m.pairs.map((p) => p.local);
        const pairedRemote = m.pairs.map((p) => p.remote);
        expect(new Set(pairedLocal).size).toBe(pairedLocal.length);
        expect(new Set(pairedRemote).size).toBe(pairedRemote.length);
        expect(pairedLocal.length + m.localOnly.length).toBe(locals.length);
        expect(pairedRemote.length + m.remoteOnly.length).toBe(remotes.length);
        for (const l of m.localOnly) expect(pairedLocal).not.toContain(l);
        for (const r of m.remoteOnly) expect(pairedRemote).not.toContain(r);
        expect(m.mismatches.filter((x) => x.type === 'localOnly')).toHaveLength(m.localOnly.length);
        expect(m.mismatches.filter((x) => x.type === 'remoteOnly')).toHaveLength(m.remoteOnly.length);
        expect(m.mismatches.filter((x) => x.type === 'nameDiffers')).toHaveLength(m.pairs.filter((p) => p.nameDiffers).length);
      }),
    );
  });

  it('diffContent: patch tidak pernah berisi nilai kosong dari halaman tidak lengkap, dan field wajib tidak pernah kosong', () => {
    fc.assert(
      fc.property(localTcsArb, remoteArb, (locals, remotes) => {
        for (const l of locals) for (const r of remotes) {
          const d = diffContent(l, r);
          if (!r.complete) {
            expect(d).toEqual({ changed: [], patch: {}, skipped: true });
          }
          expect(Object.keys(d.patch).sort()).toEqual([...d.changed].sort());
          if (d.patch.functionName !== undefined) expect(d.patch.functionName).not.toBe('');
          if (d.patch.name !== undefined) expect(d.patch.name).not.toBe('');
          if (d.patch.expectedResult !== undefined) expect(d.patch.expectedResult).not.toBe('');
          if (d.patch.steps !== undefined) {
            expect(d.patch.steps.length).toBeGreaterThan(0);
            expect(d.patch.steps.every((s) => s !== '')).toBe(true);
          }
          // Menerapkan patch lalu membandingkan ulang tidak menghasilkan perbedaan.
          if (!d.skipped) {
            const again = diffContent({ ...l, ...(d.patch as Partial<ScenarioTestCase>) } as ScenarioTestCase, r);
            expect(again.changed).toEqual([] as FieldKey[]);
          }
        }
      }),
    );
  });

  it('planSync tidak mengubah masukan (masukan dibekukan, tidak throw)', () => {
    for (const status of ['Draft', 'Approved', 'Completed'] as const) {
      fc.assert(
        fc.property(planInputArb(status), (inp) => {
          const before = JSON.stringify(inp);
          deepFreeze(inp);
          expect(() => planSync(inp)).not.toThrow();
          expect(JSON.stringify(inp)).toBe(before);
        }),
        { numRuns: 60 },
      );
    }
  });

  it('planSync Approved idempoten: menerapkan rencana lalu menjalankan ulang tidak menghasilkan aksi', () => {
    fc.assert(
      fc.property(planInputArb('Approved'), (inp) => {
        const plan = planSync(inp);

        // Terapkan hasil: apply -> lokal = halaman. keep dan conflict (Kirim punya saya) -> kirim, halaman = nilai lokal.
        const localResults = { ...inp.localResults };
        const baseResults = { ...inp.baseResults };
        const remote = inp.remote.map((r) => ({ ...r }));
        const { pairs } = matchTestCases(inp.localTcs, inp.remote);
        const remoteFor = new Map(pairs.map((p) => [p.local.id, remote[inp.remote.indexOf(p.remote)]]));
        for (const a of plan.resultActions) {
          const r = remoteFor.get(a.tcId) as ParsedScTc;
          localResults[a.tcId] = a.value;
          r.result = a.value;
          baseResults[a.tcId] = a.value;
        }
        const localTcs = inp.localTcs.map((t) => {
          const p = plan.contentPatches.find((x) => x.tcId === t.id);
          return p ? { ...t, ...p.patch } : t;
        });

        const second = planSync({ ...inp, localTcs, localResults, baseResults, remote });
        expect(second.resultActions.every((a) => a.action === 'none')).toBe(true);
        expect(second.conflicts).toEqual([]);
        expect(second.contentPatches).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  it('planSync: Completed selalu kosong, Draft tidak pernah punya contentPatches', () => {
    fc.assert(
      fc.property(planInputArb('Completed'), planInputArb('Draft'), (c, d) => {
        const pc = planSync(c);
        expect(pc.resultActions).toEqual([]);
        expect(pc.contentPatches).toEqual([]);
        expect(pc.mismatches).toEqual([]);
        expect(planSync(d).contentPatches).toEqual([]);
      }),
    );
  });

  it('planSync: tidak ada conflict bila hasil lokal == base atau == halaman', () => {
    fc.assert(
      fc.property(planInputArb('Approved'), (inp) => {
        const plan = planSync(inp);
        const { pairs } = matchTestCases(inp.localTcs, inp.remote);
        for (const id of plan.conflicts) {
          const pair = pairs.find((p) => p.local.id === id) as (typeof pairs)[number];
          const l = inp.localResults[id];
          expect(l).not.toBe(inp.baseResults[id]);
          expect(l).not.toBe(pair.remote.result);
        }
      }),
    );
  });
});
