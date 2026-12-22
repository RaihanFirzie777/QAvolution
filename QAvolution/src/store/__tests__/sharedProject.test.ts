// src/store/__tests__/sharedProject.test.ts
// Phase 11 task 3.1: fungsi store project bersama (tertaut ke halaman SC) dan penyimpanannya.
// Requirement 1.2, 3.2, 3.3, 4.2.
import * as fc from 'fast-check';

import { createEmptyState, deserialize, serialize, STATE_VERSION } from '../../services/workspaceStorage';
import type {
  EvidenceItem,
  Project,
  ProjectStatus,
  RunResult,
  ScenarioTestCase,
} from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import {
  applyRemoteContent,
  applyRemoteResults,
  linkProjectToExistingSc,
  markSent,
  resolveConflict,
  setSyncMarkers,
} from '../scenario';

const RUNS = { numRuns: 100 };
const AT = '2025-03-10T08:00:00.000Z';
const AT2 = '2025-03-10T08:00:30.000Z';
const JIRA = 'https://jira.bri.co.id/browse/SQABRIMO26-8934';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

function evidence(id: string, testCaseId: string): EvidenceItem {
  return {
    id,
    testCaseId,
    type: 'image',
    uri: `file:///d/evidence/${id}.jpg`,
    device: 'Android',
    capturedAt: '2025-01-01T00:00:00Z',
  };
}

function tc(id: string, projectId: string, order: number): ScenarioTestCase {
  return {
    id,
    projectId,
    jiraKey: JIRA,
    functionName: `Fungsi ${id}`,
    name: `Skenario ${id}`,
    testData: 'data',
    steps: ['Buka', 'Tekan'],
    expectedResult: `Hasil ${id}`,
    order,
    sourceId: `SRC-${id}`,
    scenarioType: 'Normal',
  };
}

function project(id: string, status: ProjectStatus, extra: Partial<Project> = {}): Project {
  return {
    id,
    title: `Project ${id}`,
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status,
    createdAt: AT,
    ...extra,
  };
}

const OWN = ['t1', 't2', 't3'];

/** P1 Approved (t1..t3 dengan draft), P2 lain (o1), P3 Completed (c1). */
function baseState(): AppState {
  return {
    ...createEmptyState(),
    projects: [
      project('P1', 'Approved', {
        draftResults: [
          { scenarioTestCaseId: 't1', result: 'Pass', evidence: [evidence('E1', 't1')] },
          { scenarioTestCaseId: 't3', result: null, evidence: [evidence('E3', 't3')] },
        ],
      }),
      project('P2', 'Approved'),
      project('P3', 'Completed', {
        scShared: true,
        scSync: { baseResults: { c1: 'Pass' } },
        draftResults: [{ scenarioTestCaseId: 'c1', result: 'Pass', evidence: [] }],
      }),
    ],
    scenarioTestCases: [
      tc('t1', 'P1', 1),
      tc('t2', 'P1', 2),
      tc('t3', 'P1', 3),
      tc('o1', 'P2', 1),
      tc('c1', 'P3', 1),
    ],
  };
}

function linkedState(): AppState {
  return linkProjectToExistingSc(baseState(), 'P1', {
    page: { pageId: '123', pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=123' },
    baseResults: { t1: 'Pass', t2: null, t3: 'Fail' },
    at: AT,
  });
}

const proj = (s: AppState, id: string) => s.projects.find((p) => p.id === id)!;
const draftOf = (s: AppState, id: string, tcId: string) =>
  proj(s, id).draftResults?.find((r) => r.scenarioTestCaseId === tcId);

describe('STATE_VERSION dan penyimpanan', () => {
  it('STATE_VERSION tetap 2', () => {
    expect(STATE_VERSION).toBe(2);
  });

  it('state lama tanpa field baru dimuat dan sama setelah serialize lalu deserialize', () => {
    const old = baseState();
    const old2: AppState = { ...old, projects: old.projects.filter((p) => p.id !== 'P3') };
    const loaded = deserialize(serialize(old2));
    expect(loaded).toEqual(old2);
    expect(loaded?.version).toBe(2);
    expect('scShared' in proj(loaded as AppState, 'P1')).toBe(false);
    expect('scSync' in proj(loaded as AppState, 'P1')).toBe(false);
  });

  it('round-trip dengan field baru mempertahankan semuanya', () => {
    let s = linkedState();
    s = applyRemoteResults(s, 'P1', [{ tcId: 't2', value: 'Blocked' }], AT2);
    s = setSyncMarkers(s, 'P1', {
      mismatchedTcIds: ['t1'],
      conflictTcIds: ['t3'],
      missingTcIds: ['t2'],
      lastSyncedAt: AT2,
    });
    const loaded = deserialize(serialize(s));
    expect(loaded).toEqual(s);
    expect(proj(loaded as AppState, 'P1').scSync?.conflictTcIds).toEqual(['t3']);
  });

  it('scShared bukan boolean dibuang, project dan state tetap diterima', () => {
    const s = baseState();
    const raw = JSON.parse(serialize(s));
    raw.projects[0].scShared = 'ya';
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded).not.toBeNull();
    expect(proj(loaded as AppState, 'P1').id).toBe('P1');
    expect('scShared' in proj(loaded as AppState, 'P1')).toBe(false);
    expect(loaded?.projects).toHaveLength(3);
  });

  it('scSync rusak dibuang, sub-field opsional rusak dibuang sendiri-sendiri', () => {
    const raw = JSON.parse(serialize(baseState()));
    raw.projects[0].scSync = { baseResults: { t1: 'Maybe' } }; // nilai Base_Hasil tidak valid
    raw.projects[1].scSync = {
      baseResults: { o1: 'Pass', o2: null },
      lastSyncedAt: 5,
      conflictTcIds: ['o1', 7],
      mismatchedTcIds: ['o1'],
    };
    const loaded = deserialize(JSON.stringify(raw)) as AppState;
    expect(loaded).not.toBeNull();
    expect('scSync' in proj(loaded, 'P1')).toBe(false);
    expect(proj(loaded, 'P2').scSync).toEqual({ baseResults: { o1: 'Pass', o2: null }, mismatchedTcIds: ['o1'] });
  });
});

describe('aksi store project bersama tidak mengubah state masukan', () => {
  it('semua aksi menerima state beku tanpa melempar dan tanpa mengubahnya', () => {
    const s = deepFreeze(linkedState());
    const before = JSON.stringify(s);
    expect(() => {
      linkProjectToExistingSc(s, 'P1', { page: { pageId: '9', pageUrl: 'u' }, baseResults: {}, at: AT });
      applyRemoteResults(s, 'P1', [{ tcId: 't2', value: 'Pass' }], AT2);
      applyRemoteContent(s, 'P1', [{ tcId: 't1', patch: { name: 'Baru' } }]);
      resolveConflict(s, 'P1', 't1', 'remote', 'Fail');
      resolveConflict(s, 'P1', 't1', 'local', 'Fail');
      markSent(s, 'P1', [{ tcId: 't1', value: 'Pass' }]);
      setSyncMarkers(s, 'P1', { conflictTcIds: ['t1'], lastSyncedAt: AT2 });
    }).not.toThrow();
    expect(JSON.stringify(s)).toBe(before);
  });

  it('project tidak ada mengembalikan state yang sama', () => {
    const s = baseState();
    expect(linkProjectToExistingSc(s, 'nope', { page: { pageId: '1', pageUrl: 'u' }, baseResults: {}, at: AT })).toBe(s);
    expect(applyRemoteResults(s, 'nope', [{ tcId: 't1', value: 'Pass' }], AT)).toBe(s);
    expect(applyRemoteContent(s, 'nope', [{ tcId: 't1', patch: { name: 'x' } }])).toBe(s);
    expect(resolveConflict(s, 'nope', 't1', 'remote', 'Pass')).toBe(s);
    expect(markSent(s, 'nope', [{ tcId: 't1', value: 'Pass' }])).toBe(s);
    expect(setSyncMarkers(s, 'nope', { conflictTcIds: [] })).toBe(s);
  });
});

describe('linkProjectToExistingSc', () => {
  it('menyimpan scPage, scShared, scSync dasar, dan tidak mengubah status', () => {
    const next = linkedState();
    const p = proj(next, 'P1');
    expect(p.scPage).toEqual({ pageId: '123', pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=123' });
    expect(p.scShared).toBe(true);
    expect(p.scSync).toEqual({ baseResults: { t1: 'Pass', t2: null, t3: 'Fail' }, lastSyncedAt: AT });
    expect(p.status).toBe('Approved');
    expect(p.draftResults).toEqual(proj(baseState(), 'P1').draftResults);
    expect(proj(next, 'P2')).toEqual(proj(baseState(), 'P2'));
  });

  it('menggabungkan key Jira dari halaman tanpa menimpa key milik project', () => {
    const s = baseState();
    s.projects[0] = { ...s.projects[0], jiraTestKeys: { t1: 'SQA-1' } };
    const next = linkProjectToExistingSc(s, 'P1', {
      page: { pageId: '1', pageUrl: 'u' },
      jiraTestKeys: { t1: 'SQA-99', t2: 'SQA-2', t3: '  ' },
      baseResults: {},
      at: AT,
    });
    expect(proj(next, 'P1').jiraTestKeys).toEqual({ t1: 'SQA-1', t2: 'SQA-2' });
  });

  it('tanpa jiraTestKeys dari halaman, key project tidak berubah dan tidak dibuat', () => {
    expect('jiraTestKeys' in proj(linkedState(), 'P1')).toBe(false);
  });

  it('nilai Base_Hasil yang tidak valid dibuang', () => {
    const next = linkProjectToExistingSc(baseState(), 'P1', {
      page: { pageId: '1', pageUrl: 'u' },
      baseResults: { t1: 'Pass', t2: 'PASSED' as unknown as RunResult },
      at: AT,
    });
    expect(proj(next, 'P1').scSync?.baseResults).toEqual({ t1: 'Pass' });
  });
});

describe('applyRemoteResults', () => {
  it('memperbarui hasil tanpa menghapus evidence, membuat entri baru, dan memperbarui Base_Hasil', () => {
    const next = applyRemoteResults(
      linkedState(),
      'P1',
      [
        { tcId: 't1', value: 'Fail' },
        { tcId: 't2', value: 'Blocked' },
        { tcId: 't3', value: 'Pass' },
      ],
      AT2,
    );
    expect(draftOf(next, 'P1', 't1')).toEqual({ scenarioTestCaseId: 't1', result: 'Fail', evidence: [evidence('E1', 't1')] });
    expect(draftOf(next, 'P1', 't2')).toEqual({ scenarioTestCaseId: 't2', result: 'Blocked', evidence: [] });
    expect(draftOf(next, 'P1', 't3')?.evidence).toEqual([evidence('E3', 't3')]);
    expect(proj(next, 'P1').draftResults?.map((r) => r.scenarioTestCaseId)).toEqual(['t1', 't2', 't3']);
    expect(proj(next, 'P1').scSync).toEqual({
      baseResults: { t1: 'Fail', t2: 'Blocked', t3: 'Pass' },
      lastSyncedAt: AT2,
    });
  });

  it('NOT RUN dari halaman menghapus hasil tetapi mempertahankan evidence; entri kosong dibuang', () => {
    const next = applyRemoteResults(linkedState(), 'P1', [{ tcId: 't1', value: null }], AT2);
    expect(draftOf(next, 'P1', 't1')).toEqual({ scenarioTestCaseId: 't1', result: null, evidence: [evidence('E1', 't1')] });
    const none = applyRemoteResults(next, 'P1', [{ tcId: 't2', value: null }], AT2);
    expect(draftOf(none, 'P1', 't2')).toBeUndefined();
    expect(proj(none, 'P1').scSync?.baseResults.t2).toBeNull();
  });

  it('mengabaikan tcId milik project lain atau yang tidak dikenal', () => {
    const s = linkedState();
    const next = applyRemoteResults(s, 'P1', [{ tcId: 'o1', value: 'Pass' }, { tcId: 'zz', value: 'Fail' }], AT2);
    expect(next).toBe(s);
    expect(proj(next, 'P2').draftResults).toBeUndefined();
  });

  it('project Completed tidak berubah', () => {
    const s = baseState();
    expect(applyRemoteResults(s, 'P3', [{ tcId: 'c1', value: 'Fail' }], AT)).toBe(s);
  });

  it('menerapkan hasil yang sama dua kali mengembalikan state yang sama', () => {
    const once = applyRemoteResults(linkedState(), 'P1', [{ tcId: 't2', value: 'Pass' }], AT2);
    expect(applyRemoteResults(once, 'P1', [{ tcId: 't2', value: 'Pass' }], AT2)).toBe(once);
  });
});

describe('applyRemoteContent', () => {
  it('hanya mengubah field isi; id, order, projectId, jiraKey, sourceId, scenarioType tetap', () => {
    const s = linkedState();
    const next = applyRemoteContent(s, 'P1', [
      {
        tcId: 't2',
        patch: {
          functionName: 'F baru',
          name: 'N baru',
          testData: '',
          steps: ['Satu', '  Dua  ', ''],
          expectedResult: 'E baru',
          // Field di luar daftar harus diabaikan.
          ...({ id: 'x', order: 9, projectId: 'P2', jiraKey: 'ZZZ-1', sourceId: 'Z', scenarioType: 'Abnormal' } as object),
        },
      },
    ]);
    const before = s.scenarioTestCases.find((t) => t.id === 't2')!;
    const after = next.scenarioTestCases.find((t) => t.id === 't2')!;
    expect(after).toEqual({
      ...before,
      functionName: 'F baru',
      name: 'N baru',
      testData: '',
      steps: ['Satu', 'Dua'],
      expectedResult: 'E baru',
    });
    expect(next.scenarioTestCases.map((t) => t.id)).toEqual(s.scenarioTestCases.map((t) => t.id));
    expect(next.scenarioTestCases.find((t) => t.id === 't1')).toBe(s.scenarioTestCases.find((t) => t.id === 't1'));
  });

  it('nilai kosong tidak menimpa field wajib', () => {
    const s = baseState();
    const next = applyRemoteContent(s, 'P1', [
      { tcId: 't1', patch: { functionName: ' ', name: '', expectedResult: '', steps: [' ', ''] } },
    ]);
    expect(next).toBe(s);
  });

  it('mengabaikan TC project lain dan project Completed', () => {
    const s = baseState();
    expect(applyRemoteContent(s, 'P1', [{ tcId: 'o1', patch: { name: 'x' } }])).toBe(s);
    expect(applyRemoteContent(s, 'P3', [{ tcId: 'c1', patch: { name: 'x' } }])).toBe(s);
  });

  it('project Draft boleh menerima isi (untuk "Ikuti Confluence")', () => {
    const s = baseState();
    s.projects[0] = { ...s.projects[0], status: 'Draft' as ProjectStatus };
    const next = applyRemoteContent(s, 'P1', [{ tcId: 't1', patch: { name: 'Baru' } }]);
    expect(next.scenarioTestCases.find((t) => t.id === 't1')?.name).toBe('Baru');
  });
});

describe('resolveConflict dan markSent', () => {
  function conflicted(): AppState {
    return setSyncMarkers(linkedState(), 'P1', { conflictTcIds: ['t1', 't3'] });
  }

  it("'remote' menerapkan nilai halaman ke draftResults dan Base_Hasil serta menghapus bentrok", () => {
    const next = resolveConflict(conflicted(), 'P1', 't1', 'remote', 'Blocked');
    expect(draftOf(next, 'P1', 't1')?.result).toBe('Blocked');
    expect(draftOf(next, 'P1', 't1')?.evidence).toEqual([evidence('E1', 't1')]);
    expect(proj(next, 'P1').scSync?.baseResults.t1).toBe('Blocked');
    expect(proj(next, 'P1').scSync?.conflictTcIds).toEqual(['t3']);
  });

  it("'local' mempertahankan hasil lokal dan tidak mengubah Base_Hasil, hanya menghapus bentrok", () => {
    const s = conflicted();
    const next = resolveConflict(s, 'P1', 't1', 'local', 'Blocked');
    expect(proj(next, 'P1').draftResults).toEqual(proj(s, 'P1').draftResults);
    expect(proj(next, 'P1').scSync?.baseResults).toEqual(proj(s, 'P1').scSync?.baseResults);
    expect(proj(next, 'P1').scSync?.conflictTcIds).toEqual(['t3']);
    // Pilihan dicatat bersama hasil halaman saat itu (task 7.1).
    expect(proj(next, 'P1').scSync?.sendLocalTcIds).toEqual(['t1']);
    expect(proj(next, 'P1').scSync?.sendLocalRemote).toEqual({ t1: 'Blocked' });
  });

  it("markSent membersihkan penanda 'Kirim punya saya' TC yang terkirim; setSyncMarkers memangkas hasil tercatat", () => {
    let s = resolveConflict(conflicted(), 'P1', 't1', 'local', 'Blocked');
    s = resolveConflict(s, 'P1', 't3', 'local', null);
    expect(proj(s, 'P1').scSync?.sendLocalTcIds).toEqual(['t1', 't3']);
    expect(proj(s, 'P1').scSync?.sendLocalRemote).toEqual({ t1: 'Blocked', t3: null });
    const sent = markSent(s, 'P1', [{ tcId: 't1', value: 'Pass' }]);
    expect(proj(sent, 'P1').scSync?.sendLocalTcIds).toEqual(['t3']);
    expect(proj(sent, 'P1').scSync?.sendLocalRemote).toEqual({ t3: null });
    const pruned = setSyncMarkers(s, 'P1', { sendLocalTcIds: ['t3', 'o1'] });
    expect(proj(pruned, 'P1').scSync?.sendLocalTcIds).toEqual(['t3']);
    expect(proj(pruned, 'P1').scSync?.sendLocalRemote).toEqual({ t3: null });
  });

  it('TC asing atau project Completed tidak berubah', () => {
    const s = conflicted();
    expect(resolveConflict(s, 'P1', 'o1', 'remote', 'Pass')).toBe(s);
    const base = baseState();
    expect(resolveConflict(base, 'P3', 'c1', 'remote', 'Fail')).toBe(base);
  });

  it('markSent memperbarui Base_Hasil, menghapus bentrok, dan tidak menyentuh draftResults', () => {
    const s = conflicted();
    const next = markSent(s, 'P1', [
      { tcId: 't1', value: 'Pass' },
      { tcId: 't2', value: 'Fail' },
      { tcId: 'o1', value: 'Pass' },
    ]);
    expect(proj(next, 'P1').scSync?.baseResults).toEqual({ t1: 'Pass', t2: 'Fail', t3: 'Fail' });
    expect(proj(next, 'P1').scSync?.conflictTcIds).toEqual(['t3']);
    expect(proj(next, 'P1').draftResults).toEqual(proj(s, 'P1').draftResults);
  });
});

describe('setSyncMarkers', () => {
  it('menyimpan penanda dibatasi pada TC project, tanpa duplikat; field yang tidak diberikan tetap', () => {
    const s = setSyncMarkers(linkedState(), 'P1', {
      mismatchedTcIds: ['t1', 't1', 'o1'],
      conflictTcIds: ['t2'],
      lastSyncedAt: AT2,
    });
    expect(proj(s, 'P1').scSync).toMatchObject({
      mismatchedTcIds: ['t1'],
      conflictTcIds: ['t2'],
      lastSyncedAt: AT2,
      baseResults: { t1: 'Pass', t2: null, t3: 'Fail' },
    });
    const s2 = setSyncMarkers(s, 'P1', { missingTcIds: ['t3'] });
    expect(proj(s2, 'P1').scSync).toMatchObject({ mismatchedTcIds: ['t1'], conflictTcIds: ['t2'], missingTcIds: ['t3'] });
  });

  it('project Completed tidak berubah', () => {
    const s = baseState();
    expect(setSyncMarkers(s, 'P3', { conflictTcIds: ['c1'] })).toBe(s);
  });
});

describe('properti fast-check', () => {
  const tcIdArb = fc.constantFrom(...OWN, 'o1', 'zz', 'constructor', '__proto__');
  const valueArb = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);
  const itemsArb = fc.array(fc.record({ tcId: tcIdArb, value: valueArb }), { maxLength: 8 });

  it('menerapkan hasil yang sama dua kali sama dengan sekali', () => {
    fc.assert(
      fc.property(itemsArb, (items) => {
        const once = applyRemoteResults(linkedState(), 'P1', items, AT2);
        const twice = applyRemoteResults(once, 'P1', items, AT2);
        expect(twice).toEqual(once);
      }),
      RUNS,
    );
  });

  it('baseResults hanya berisi tcId milik project dan evidence tidak pernah hilang', () => {
    fc.assert(
      fc.property(itemsArb, itemsArb, (a, b) => {
        const s = linkedState();
        const next = markSent(applyRemoteResults(s, 'P1', a, AT2), 'P1', b);
        const base = proj(next, 'P1').scSync?.baseResults ?? {};
        for (const key of Object.keys(base)) expect(OWN).toContain(key);
        expect(Object.prototype.hasOwnProperty.call(base, '__proto__')).toBe(false);
        const ev = (st: AppState) =>
          (proj(st, 'P1').draftResults ?? []).flatMap((r) => r.evidence.map((e) => e.id)).sort();
        expect(ev(next)).toEqual(ev(s));
        // Project lain dan TC milik project lain tidak tersentuh.
        expect(proj(next, 'P2')).toEqual(proj(s, 'P2'));
        expect(proj(next, 'P3')).toEqual(proj(s, 'P3'));
      }),
      RUNS,
    );
  });

  it('state hasil aksi tetap lolos serialize lalu deserialize', () => {
    fc.assert(
      fc.property(itemsArb, (items) => {
        const next = applyRemoteResults(linkedState(), 'P1', items, AT2);
        expect(deserialize(serialize(next))).toEqual(next);
      }),
      RUNS,
    );
  });

  it('applyRemoteContent tidak pernah mengubah id, order, projectId, jiraKey', () => {
    const textArb = fc.oneof(fc.string(), fc.constant(undefined));
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            tcId: tcIdArb,
            patch: fc.record(
              {
                functionName: textArb,
                name: textArb,
                testData: textArb,
                expectedResult: textArb,
                steps: fc.oneof(fc.array(fc.string(), { maxLength: 3 }), fc.constant(undefined)),
              },
              { requiredKeys: [] },
            ),
          }),
          { maxLength: 5 },
        ),
        (patches) => {
          const s = baseState();
          const next = applyRemoteContent(s, 'P1', patches as never);
          expect(next.scenarioTestCases).toHaveLength(s.scenarioTestCases.length);
          next.scenarioTestCases.forEach((t, i) => {
            const old = s.scenarioTestCases[i];
            expect([t.id, t.order, t.projectId, t.jiraKey, t.sourceId, t.scenarioType]).toEqual([
              old.id,
              old.order,
              old.projectId,
              old.jiraKey,
              old.sourceId,
              old.scenarioType,
            ]);
            expect(t.functionName.trim()).not.toBe('');
            expect(t.steps.length).toBeGreaterThan(0);
          });
        },
      ),
      RUNS,
    );
  });
});
