// src/store/__tests__/scenarioSharedImport.test.ts
// Phase 11 task 11.1: membuat project dari halaman SC yang dibagikan (Requirement 8.5, 8.6, 8.8).
import * as fc from 'fast-check';

import { PRODUCT_APPS } from '../../constants/config';
import { createEmptyState } from '../../services/workspaceStorage';
import type { Project } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import type { ParsedScTc } from '../../utils/confluenceTcParse';
import { canShareAsCreator, shareRoleOf } from '../../utils/shareProject';
import { folderUrlForSharedPage, createProjectFromSharedPage, SHARED_IMPORT_MESSAGES } from '../scenarioSharedImport';

const NOW = new Date('2025-04-02T03:00:00.000Z');
const SEED = { counter: 0, now: NOW.getTime() };
const PRODUCT = PRODUCT_APPS[0].id;
const BASE = 'https://confluence.bri.co.id';
const PAGE = { pageId: '555', pageUrl: `${BASE}/pages/viewpage.action?pageId=555`, parentId: '444', baseUrl: BASE };

function tc(n: number, over: Partial<ParsedScTc> = {}): ParsedScTc {
  return {
    position: n,
    testCaseNo: n,
    jiraKey: null,
    functionName: `Fungsi ${n}`,
    name: `Skenario ${n}`,
    testData: `data ${n}`,
    steps: ['Buka', 'Tekan'],
    expectedResult: `Hasil ${n}`,
    result: null,
    complete: true,
    ...over,
  };
}

function input(tcs: ParsedScTc[], over: Record<string, unknown> = {}) {
  return { productId: PRODUCT, title: 'Transfer', page: PAGE, tcs, ...over };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

function created(state: AppState, tcs: ParsedScTc[], over: Record<string, unknown> = {}) {
  const out = createProjectFromSharedPage(state, input(tcs, over), NOW, SEED);
  if (!out.result.ok) throw new Error(`expected ok, got ${out.result.reason}`);
  const project = out.state.projects.find((p) => p.id === (out.result as { projectId: string }).projectId) as Project;
  return { out, project };
}

describe('createProjectFromSharedPage', () => {
  it('membuat project Approved manual dengan TC berurutan, hasil, key Jira, scPage, scShared, dan Base_Hasil kosong', () => {
    const tcs = [
      tc(1, { result: 'Pass', jiraKey: 'SQABRIMO26-1' }),
      tc(2),
      tc(3, { result: 'Fail', jiraKey: 'SQABRIMO26-3' }),
      tc(4, { result: 'Blocked' }),
    ];
    const { out, project } = created(createEmptyState(), tcs);

    expect(out.result).toMatchObject({ ok: true, existing: false });
    expect(project).toMatchObject({
      title: 'Transfer',
      productId: PRODUCT,
      mode: 'manual',
      status: 'Approved',
      createdAt: NOW.toISOString(),
      scShared: true,
      scPage: { pageId: '555', pageUrl: PAGE.pageUrl },
      scSync: { baseResults: {}, lastSyncedAt: NOW.toISOString() },
    });
    expect(project.source).toBeUndefined();
    expect(project.frdText).toBeNull();
    expect(project.jiraTestSetKey).toBeUndefined();
    expect(project.jiraEpicKey).toBeUndefined();

    const cases = out.state.scenarioTestCases.filter((c) => c.projectId === project.id);
    expect(cases.map((c) => c.order)).toEqual([1, 2, 3, 4]);
    expect(cases.map((c) => c.name)).toEqual(['Skenario 1', 'Skenario 2', 'Skenario 3', 'Skenario 4']);
    expect(cases[0]).toMatchObject({ functionName: 'Fungsi 1', testData: 'data 1', steps: ['Buka', 'Tekan'], expectedResult: 'Hasil 1' });
    expect(new Set(cases.map((c) => c.id)).size).toBe(4);

    expect(project.jiraTestKeys).toEqual({ [cases[0].id]: 'SQABRIMO26-1', [cases[2].id]: 'SQABRIMO26-3' });
    expect(project.draftResults).toEqual([
      { scenarioTestCaseId: cases[0].id, result: 'Pass', evidence: [] },
      { scenarioTestCaseId: cases[2].id, result: 'Fail', evidence: [] },
      { scenarioTestCaseId: cases[3].id, result: 'Blocked', evidence: [] },
    ]);
  });

  it('folder project = halaman induk bila parentId ada, selain itu link halaman', () => {
    const withParent = created(createEmptyState(), [tc(1)]).project;
    expect(withParent.confluenceFolderUrl).toBe(`${BASE}/pages/viewpage.action?pageId=444`);

    const noParent = created(createEmptyState(), [tc(1)], { page: { ...PAGE, parentId: null } }).project;
    expect(noParent.confluenceFolderUrl).toBe(PAGE.pageUrl);

    const noParentKey = created(createEmptyState(), [tc(1)], { page: { pageId: '555', pageUrl: PAGE.pageUrl, baseUrl: BASE } }).project;
    expect(noParentKey.confluenceFolderUrl).toBe(PAGE.pageUrl);

    expect(folderUrlForSharedPage({ ...PAGE, baseUrl: `${BASE}/` })).toBe(`${BASE}/pages/viewpage.action?pageId=444`);
  });

  it('tanpa hasil dan tanpa key Jira tidak menulis draftResults dan jiraTestKeys', () => {
    const { project } = created(createEmptyState(), [tc(1), tc(2)]);
    expect(project.draftResults).toBeUndefined();
    expect(project.jiraTestKeys).toBeUndefined();
  });

  // Phase 11 Part 2 task 20.1 (Requirement 12.5): hasil import adalah project tertaut, tanpa kode bagikan.
  it('hasil import tidak punya shareCode dan bukan Pembuat (tidak dapat membagikan)', () => {
    const { project } = created(createEmptyState(), [tc(1)]);
    expect(project.shareCode).toBeUndefined();
    expect(project.scShared).toBe(true);
    expect(canShareAsCreator(project)).toBe(false);
    expect(shareRoleOf(project)).toBe('linked');
  });

  it('mencatat tepat satu entri Recent History "Create scenario"', () => {
    const { out } = created(createEmptyState(), [tc(1), tc(2)]);
    expect(out.state.activities).toHaveLength(1);
    expect(out.state.activities[0]).toMatchObject({
      type: 'Create scenario',
      description: 'Transfer',
      productId: PRODUCT,
      createdAt: NOW.toISOString(),
      archived: false,
    });
  });

  it('menolak halaman tanpa TC (bukan halaman SC) dan state tidak berubah', () => {
    const state = createEmptyState();
    const out = createProjectFromSharedPage(state, input([]), NOW, SEED);
    expect(out.result).toEqual({ ok: false, reason: 'notSc', message: SHARED_IMPORT_MESSAGES.notSc });
    expect(out.state).toBe(state);
    expect(SHARED_IMPORT_MESSAGES.notSc).toBe('Halaman ini bukan halaman SC QAvolution');
  });

  it('menolak seluruh impor bila ada TC tidak lengkap', () => {
    const state = createEmptyState();
    for (const bad of [tc(2, { complete: false }), tc(2, { name: '  ' }), tc(2, { steps: [] }), tc(2, { expectedResult: '' })]) {
      const out = createProjectFromSharedPage(state, input([tc(1), bad, tc(3)]), NOW, SEED);
      expect(out.result).toEqual({ ok: false, reason: 'incomplete', message: SHARED_IMPORT_MESSAGES.incomplete });
      expect(out.state).toBe(state);
    }
    expect(SHARED_IMPORT_MESSAGES.incomplete).toBe('Isi TC di halaman tidak lengkap, minta pembuat project memeriksa halaman');
  });

  it('menolak produk tidak dikenal dan judul kosong', () => {
    const state = createEmptyState();
    expect(createProjectFromSharedPage(state, input([tc(1)], { productId: 'tidak-ada' }), NOW, SEED).result).toMatchObject({
      ok: false,
      reason: 'product',
    });
    expect(createProjectFromSharedPage(state, input([tc(1)], { title: '   ' }), NOW, SEED).result).toMatchObject({
      ok: false,
      reason: 'title',
    });
  });

  it('tanpa duplikasi: scPage.pageId yang sama mengembalikan project itu tanpa mengubah state', () => {
    const first = created(createEmptyState(), [tc(1, { result: 'Pass' })]);
    const again = createProjectFromSharedPage(first.out.state, input([tc(1), tc(2)]), NOW, { counter: 99, now: 1 });
    expect(again.result).toEqual({ ok: true, projectId: first.project.id, existing: true });
    expect(again.state).toBe(first.out.state);
    expect(again.state.projects).toHaveLength(1);
    expect(again.state.activities).toHaveLength(1);
  });

  it('project lain dengan halaman berbeda tidak dianggap duplikat, dan id tidak bentrok', () => {
    const first = created(createEmptyState(), [tc(1), tc(2)]);
    const other = createProjectFromSharedPage(
      first.out.state,
      input([tc(1)], { title: 'Lain', page: { ...PAGE, pageId: '556', pageUrl: `${BASE}/pages/viewpage.action?pageId=556` } }),
      NOW,
      SEED, // seed sama: freshIds harus menghindari id yang sudah dipakai
    );
    expect(other.result).toMatchObject({ ok: true, existing: false });
    expect(other.state.projects).toHaveLength(2);
    const ids = [
      ...other.state.projects.map((p) => p.id),
      ...other.state.scenarioTestCases.map((c) => c.id),
      ...other.state.activities.map((a) => a.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('tidak mengubah state masukan', () => {
    const state = deepFreeze(createEmptyState());
    const tcs = deepFreeze([tc(1, { result: 'Pass' }), tc(2)]);
    expect(() => createProjectFromSharedPage(state, input(tcs), NOW, SEED)).not.toThrow();
    expect(state.projects).toHaveLength(0);
  });

  it('properti: urutan TC dan hasil mengikuti halaman', () => {
    const resultArb = fc.constantFrom<ParsedScTc['result']>('Pass', 'Fail', 'Blocked', null);
    fc.assert(
      fc.property(fc.array(resultArb, { minLength: 1, maxLength: 12 }), (results) => {
        const tcs = results.map((r, i) => tc(i + 1, { result: r }));
        const { out, project } = created(createEmptyState(), tcs);
        const cases = out.state.scenarioTestCases.filter((c) => c.projectId === project.id);
        expect(cases.map((c) => c.order)).toEqual(tcs.map((_, i) => i + 1));
        expect(cases.map((c) => c.name)).toEqual(tcs.map((t) => t.name));
        const byTc = new Map((project.draftResults ?? []).map((r) => [r.scenarioTestCaseId, r.result]));
        cases.forEach((c, i) => expect(byTc.get(c.id) ?? null).toBe(results[i]));
      }),
      { numRuns: 50 },
    );
  });
});

// Phase 11 Part 3 task 27.2 (Requirement 19.3 - 19.7): project milik pembuat dari import ulang.
describe('createProjectFromSharedPage: asCreator', () => {
  const tcs = [tc(1, { result: 'Pass', jiraKey: 'SQABRIMO26-1' }), tc(2, { result: 'Fail' }), tc(3)];
  it('project milik pembuat: tanpa scShared dan scSync, dengan scPage, TC, hasil, key Jira, Test Set, Approved', () => {
    const { out, project } = created(createEmptyState(), tcs, { asCreator: true, jiraTestSetKey: ' SQABRIMO26-9 ' });
    expect(out.result).toMatchObject({ ok: true, existing: false });
    expect(project.scShared).toBeUndefined();
    expect('scShared' in project).toBe(false);
    expect('scSync' in project).toBe(false);
    expect(project.status).toBe('Approved');
    expect(project.scPage).toEqual({ pageId: '555', pageUrl: PAGE.pageUrl });
    expect(project.jiraTestSetKey).toBe('SQABRIMO26-9');
    expect(project.jiraTestKeys).toBeDefined();
    expect(Object.values(project.jiraTestKeys ?? {})).toEqual(['SQABRIMO26-1']);
    expect(project.draftResults?.map((r) => r.result)).toEqual(['Pass', 'Fail']);
    expect(project.confluenceFolderUrl).toBe(folderUrlForSharedPage(PAGE));
    expect(out.state.scenarioTestCases.filter((s) => s.projectId === project.id)).toHaveLength(3);
    // Bukan Project_Tertaut: dapat dibagikan sebagai pembuat.
    expect(canShareAsCreator(project)).toBe(true);
    expect(shareRoleOf(project)).not.toBe('collaborator');
  });
  it('tanpa Test Set di halaman: jiraTestSetKey tidak ditulis', () => {
    const { project } = created(createEmptyState(), tcs, { asCreator: true, jiraTestSetKey: null });
    expect('jiraTestSetKey' in project).toBe(false);
    const { project: blank } = created(createEmptyState(), tcs, { asCreator: true, jiraTestSetKey: '  ' });
    expect('jiraTestSetKey' in blank).toBe(false);
  });
  it('tanpa asCreator perilaku lama: scShared true dan jiraTestSetKey diabaikan', () => {
    const { project } = created(createEmptyState(), tcs, { jiraTestSetKey: 'SQABRIMO26-9' });
    expect(project.scShared).toBe(true);
    expect(project.scSync).toBeDefined();
    expect('jiraTestSetKey' in project).toBe(false);
  });
  it('project dengan pageId sama: dibuka, bukan duplikat', () => {
    const first = created(createEmptyState(), tcs, { asCreator: true });
    const again = createProjectFromSharedPage(first.out.state, input(tcs, { asCreator: true }), NOW, SEED);
    expect(again.result).toMatchObject({ ok: true, existing: true, projectId: first.project.id });
    expect(again.state).toBe(first.out.state);
    expect(again.state.projects).toHaveLength(1);
  });
  it('mencatat Recent History seperti import biasa dan tidak mengubah masukan', () => {
    const state = deepFreeze(createEmptyState());
    const { out } = created(state, tcs, { asCreator: true });
    expect(out.state.activities?.length ?? 0).toBeGreaterThan(0);
  });
  // Phase 11 Part 4 task 36.3 (Requirement 28.2): project dari hasil SQA Generate.
  it('SQA Generate: key Epic, Test Set, tertaut, halaman ditulis, dan jiraTestKeys per TC dari jiraKey', () => {
    const sqaTcs = [tc(1, { jiraKey: 'SQABRIMO26-11' }), tc(2, { jiraKey: 'SQABRIMO26-12' }), tc(3, { jiraKey: 'SQABRIMO26-13' })];
    const { out, project } = created(createEmptyState(), sqaTcs, {
      asCreator: true,
      jiraEpicKey: ' SQABRIMO26-1 ',
      jiraTestSetKey: 'SQABRIMO26-2',
      jiraTestSetLinked: true,
      jiraScPagePatched: true,
    });
    expect(project).toMatchObject({
      status: 'Approved',
      jiraEpicKey: 'SQABRIMO26-1',
      jiraTestSetKey: 'SQABRIMO26-2',
      jiraTestSetLinked: true,
      jiraScPagePatched: true,
    });
    expect('scShared' in project).toBe(false);
    const cases = out.state.scenarioTestCases.filter((s) => s.projectId === project.id);
    expect(project.jiraTestKeys).toEqual({
      [cases[0].id]: 'SQABRIMO26-11',
      [cases[1].id]: 'SQABRIMO26-12',
      [cases[2].id]: 'SQABRIMO26-13',
    });
    const again = createProjectFromSharedPage(out.state, input(sqaTcs, { asCreator: true, jiraEpicKey: 'X-1' }), NOW, SEED);
    expect(again.result).toEqual({ ok: true, projectId: project.id, existing: true });
    expect(again.state).toBe(out.state);
  });
  it('tanpa key Jira SQA: field Epic, tertaut, dan halaman ditulis tidak ditulis (perilaku sebelumnya)', () => {
    const { project } = created(createEmptyState(), tcs, { asCreator: true, jiraTestSetKey: 'SQABRIMO26-9' });
    for (const k of ['jiraEpicKey', 'jiraTestSetLinked', 'jiraScPagePatched']) expect([k, k in project]).toEqual([k, false]);
    // Tertaut tanpa Test Set diabaikan; key Epic kosong diabaikan.
    const { project: noSet } = created(createEmptyState(), tcs, { asCreator: true, jiraEpicKey: '  ', jiraTestSetLinked: true });
    expect('jiraEpicKey' in noSet).toBe(false);
    expect('jiraTestSetLinked' in noSet).toBe(false);
    // Tanpa asCreator, key Jira SQA diabaikan.
    const { project: linked } = created(createEmptyState(), tcs, { jiraEpicKey: 'SQABRIMO26-1', jiraScPagePatched: true });
    expect('jiraEpicKey' in linked).toBe(false);
    expect('jiraScPagePatched' in linked).toBe(false);
    expect(linked.scShared).toBe(true);
  });
  it('sumber store murni: tanpa panggilan Jira, createPage, atau updatePageBody', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const text = fs.readFileSync(path.resolve(__dirname, '..', 'scenarioSharedImport.ts'), 'utf8');
    expect(text).not.toMatch(/jiraClient|createPage|updatePageBody|putContentProperty|services\//);
  });
});
