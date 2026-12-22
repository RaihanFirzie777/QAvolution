// src/store/__tests__/evidenceDeletion.test.ts
// Phase 11 task 16.1: menghapus evidence terkirim dari halaman SC.
// Validates: Requirements 10.1, 10.2, 10.4, 10.5, 10.7 (asumsi A7)
import * as fc from 'fast-check';

import type {
  PublishDeps,
  ScEvidenceDeleteInput,
  ScEvidenceDeleteOutcome,
} from '../../services/confluencePublish';
import type { EvidenceItem, Project, RunTestCaseResult } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { evidenceFilename } from '../../utils/confluenceBody';
import {
  deleteScEvidenceForProject,
  evidenceDeletionPlan,
  isDeletableSentEvidence,
  lockedSentEvidenceIds,
  removeSentEvidenceIds,
} from '../evidenceDeletion';
import { addScenarioTestCase, createProject, setProjectStatus } from '../scenario';
import { createSeedData } from '../seed';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const PN = '9018-7245';
const PAGE = { pageId: 'P-9', pageUrl: 'https://confluence.example.com/pages/viewpage.action?pageId=9' };

function ev(id: string, tcId: string, device = 'Android', uri?: string): EvidenceItem {
  return {
    id,
    testCaseId: tcId,
    type: 'image',
    uri: uri ?? `file:///d/evidence/${id}.jpg`,
    device,
    capturedAt: '2025-01-01T00:00:00Z',
  };
}

function fixture(patch: Partial<Project> = {}) {
  const created = createProject(
    createSeedData(NOW),
    { title: 'Login', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
    NOW,
    SEED,
  );
  if (!created.result.ok) throw new Error('fixture');
  const projectId = created.result.value.id;
  let state = created.state;
  for (const name of ['TC satu', 'TC dua']) {
    const added = addScenarioTestCase(
      state,
      projectId,
      { jiraKey: '', functionName: 'Login', name, testData: '', steps: ['Buka'], expectedResult: 'Masuk' },
      SEED,
    );
    if (!added.result.ok) throw new Error('fixture tc');
    state = added.state;
  }
  state = setProjectStatus(state, projectId, 'Approved').state;
  const ids = state.scenarioTestCases.filter((t) => t.projectId === projectId).map((t) => t.id);
  const [tc1, tc2] = ids;
  const draftResults: RunTestCaseResult[] = [
    { scenarioTestCaseId: tc1, result: 'Fail', evidence: [ev('E-1', tc1), ev('E-2', tc1, 'iOS'), ev('E-3', tc1)] },
    { scenarioTestCaseId: tc2, result: 'Pass', evidence: [ev('E-4', tc2)] },
  ];
  const withPatch: Partial<Project> = {
    scPage: PAGE,
    draftResults,
    sentEvidenceIds: ['E-1', 'E-2', 'E-4'],
    ...patch,
  };
  state = {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, ...withPatch } : p)),
  };
  return { state, projectId, tc1, tc2 };
}

const projectOf = (state: AppState, id: string) => state.projects.find((p) => p.id === id)!;

describe('isDeletableSentEvidence / lockedSentEvidenceIds', () => {
  it('hanya evidence terkirim pada project ber-scPage yang belum Completed', () => {
    const { state, projectId } = fixture();
    const p = projectOf(state, projectId);
    expect(isDeletableSentEvidence(p, 'E-1')).toBe(true);
    expect(isDeletableSentEvidence(p, 'E-3')).toBe(false); // belum terkirim: dihapus lokal biasa
    expect(isDeletableSentEvidence(undefined, 'E-1')).toBe(false);
    expect(lockedSentEvidenceIds(p).size).toBe(0);
  });

  it('project Completed atau tanpa scPage: terkirim tetap terkunci (perilaku lama)', () => {
    const done = fixture({ status: 'Completed' });
    const pDone = projectOf(done.state, done.projectId);
    expect(isDeletableSentEvidence(pDone, 'E-1')).toBe(false);
    expect([...lockedSentEvidenceIds(pDone)].sort()).toEqual(['E-1', 'E-2', 'E-4']);

    const noPage = fixture({ scPage: undefined });
    const pNo = projectOf(noPage.state, noPage.projectId);
    expect(isDeletableSentEvidence(pNo, 'E-1')).toBe(false);
    expect([...lockedSentEvidenceIds(pNo)].sort()).toEqual(['E-1', 'E-2', 'E-4']);
  });
});

describe('evidenceDeletionPlan', () => {
  it('memakai nama berkas milik evidence itu saja, lengkap dengan PN', () => {
    const { state, projectId, tc1 } = fixture();
    const plan = evidenceDeletionPlan(state, projectId, { tcId: tc1, evidenceIds: ['E-2'] }, PN);
    expect(plan).toEqual({
      ok: true,
      testCaseNo: 1,
      filenames: [evidenceFilename(1, 'iOS', 2, 'jpg', PN)],
      evidenceIds: ['E-2'],
    });
    if (plan.ok) expect(plan.filenames[0]).toMatch(/_90187245\.jpg$/);
  });

  it('nomor TC mengikuti urutan TC project', () => {
    const { state, projectId, tc2 } = fixture();
    const plan = evidenceDeletionPlan(state, projectId, { tcId: tc2, evidenceIds: ['E-4'] }, PN);
    expect(plan.ok && plan.testCaseNo).toBe(2);
    expect(plan.ok && plan.filenames).toEqual([evidenceFilename(2, 'Android', 1, 'jpg', PN)]);
  });

  it('galat jelas bila id tidak ada di draft TC itu, belum terkirim, atau TC tidak dikenal', () => {
    const { state, projectId, tc1, tc2 } = fixture();
    // E-4 terkirim tetapi milik TC 2, bukan TC 1.
    const wrongTc = evidenceDeletionPlan(state, projectId, { tcId: tc1, evidenceIds: ['E-4'] }, PN);
    expect(wrongTc).toMatchObject({ ok: false, reason: 'evidenceNotFound' });
    const unsent = evidenceDeletionPlan(state, projectId, { tcId: tc1, evidenceIds: ['E-3'] }, PN);
    expect(unsent).toMatchObject({ ok: false, reason: 'notDeletable' });
    const noTc = evidenceDeletionPlan(state, projectId, { tcId: 'X', evidenceIds: ['E-1'] }, PN);
    expect(noTc).toMatchObject({ ok: false, reason: 'tcNotFound' });
    const noProject = evidenceDeletionPlan(state, 'nope', { tcId: tc2, evidenceIds: ['E-4'] }, PN);
    expect(noProject).toMatchObject({ ok: false, reason: 'projectNotFound' });
    const empty = evidenceDeletionPlan(state, projectId, { tcId: tc1, evidenceIds: [] }, PN);
    expect(empty).toMatchObject({ ok: false, reason: 'notDeletable' });
  });
});

describe('removeSentEvidenceIds', () => {
  it('mengeluarkan hanya id yang dihapus dan tidak mengubah state masukan', () => {
    const { state, projectId } = fixture();
    const before = JSON.stringify(state);
    const next = removeSentEvidenceIds(state, projectId, ['E-2']);
    expect(projectOf(next, projectId).sentEvidenceIds).toEqual(['E-1', 'E-4']);
    expect(JSON.stringify(state)).toBe(before);
    // Draft dan Result tidak berubah.
    expect(projectOf(next, projectId).draftResults).toEqual(projectOf(state, projectId).draftResults);
  });

  it('mengembalikan state yang sama bila tidak ada id yang keluar', () => {
    const { state, projectId } = fixture();
    expect(removeSentEvidenceIds(state, projectId, ['E-3'])).toBe(state);
    expect(removeSentEvidenceIds(state, 'nope', ['E-1'])).toBe(state);
  });

  it('properti: hanya id yang dihapus yang keluar, urutan sisanya sama, masukan tidak berubah', () => {
    const { state, projectId } = fixture();
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.stringMatching(/^E-[0-9]{1,3}$/), { maxLength: 12 }),
        fc.array(fc.stringMatching(/^E-[0-9]{1,3}$/), { maxLength: 8 }),
        (sent, remove) => {
          const s: AppState = {
            ...state,
            projects: state.projects.map((p) => (p.id === projectId ? { ...p, sentEvidenceIds: sent } : p)),
          };
          const snapshot = JSON.stringify(s);
          const next = removeSentEvidenceIds(s, projectId, remove);
          const drop = new Set(remove);
          expect(projectOf(next, projectId).sentEvidenceIds).toEqual(sent.filter((id) => !drop.has(id)));
          expect(JSON.stringify(s)).toBe(snapshot);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('deleteScEvidenceForProject', () => {
  const publishDeps = {} as PublishDeps;

  function run(
    fx: ReturnType<typeof fixture>,
    outcome: ScEvidenceDeleteOutcome | 'throw',
    ids: string[] = ['E-2'],
    tcId: string = fx.tc1,
  ) {
    const calls: ScEvidenceDeleteInput[] = [];
    const deleted: string[][] = [];
    const result = deleteScEvidenceForProject(fx.projectId, { tcId, evidenceIds: ids }, PN, {
      getState: () => fx.state,
      publishDeps,
      onDeleted: (d) => deleted.push(d),
      remove: async (input) => {
        calls.push(input);
        if (outcome === 'throw') throw new Error('boom');
        return outcome;
      },
    });
    return { result, calls, deleted };
  }

  it('sukses: memanggil layanan dengan halaman, TC, dan nama berkas yang benar (termasuk PN), lalu onDeleted', async () => {
    const fx = fixture();
    const filename = evidenceFilename(1, 'iOS', 2, 'jpg', PN);
    const { result, calls, deleted } = run(fx, { ok: true, items: [{ filename, status: 'deleted' }] });
    await expect(result).resolves.toEqual({ ok: true, testCaseNo: 1, filenames: [filename] });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ pageId: 'P-9', folderUrl: PAGE.pageUrl, testCaseNo: 1, filenames: [filename] });
    expect(deleted).toEqual([['E-2']]);
  });

  it('lampiran sudah tidak ada (notFound) dan section TC tidak ada dianggap sukses', async () => {
    const fx = fixture();
    const filename = evidenceFilename(1, 'Android', 1, 'jpg', PN);
    const { result, deleted } = run(
      fx,
      { ok: true, items: [{ filename, status: 'notFound' }], sectionNotFound: true },
      ['E-1'],
    );
    await expect(result).resolves.toMatchObject({ ok: true });
    expect(deleted).toEqual([['E-1']]);
  });

  it.each([
    ['jaringan', { ok: false, reason: 'searchFailed', message: 'Jaringan bermasalah' }],
    ['izin', { ok: false, reason: 'failed', message: 'Tidak punya izin', items: [] }],
    ['config', { ok: false, reason: 'config', message: 'PAT ditolak' }],
    ['pageMissing', { ok: false, reason: 'pageMissing', message: 'Halaman SC tidak ada' }],
  ] as [string, ScEvidenceDeleteOutcome][])('gagal (%s): ok:false, tidak ada perubahan state', async (_n, outcome) => {
    const fx = fixture();
    const before = JSON.stringify(fx.state);
    const { result, deleted } = run(fx, outcome);
    const out = await result;
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.message).toBe((outcome as { message: string }).message);
    expect(deleted).toEqual([]);
    expect(JSON.stringify(fx.state)).toBe(before);
  });

  it('ok:true dengan pageError dianggap gagal dan tidak memanggil onDeleted', async () => {
    const fx = fixture();
    const filename = evidenceFilename(1, 'iOS', 2, 'jpg', PN);
    const { result, deleted } = run(fx, {
      ok: true,
      items: [{ filename, status: 'deleted' }],
      pageError: 'Halaman tidak bisa disimpan',
    });
    await expect(result).resolves.toEqual({ ok: false, reason: 'pageError', message: 'Halaman tidak bisa disimpan' });
    expect(deleted).toEqual([]);
  });

  it('galat tak terduga dari layanan menjadi ok:false tanpa melempar', async () => {
    const fx = fixture();
    const { result, deleted } = run(fx, 'throw');
    await expect(result).resolves.toMatchObject({ ok: false, reason: 'failed' });
    expect(deleted).toEqual([]);
  });

  it('evidence belum terkirim, Completed, atau tanpa scPage: layanan tidak dipanggil', async () => {
    const fx = fixture();
    const unsent = run(fx, { ok: true, items: [] }, ['E-3']);
    await expect(unsent.result).resolves.toMatchObject({ ok: false, reason: 'notDeletable' });
    expect(unsent.calls).toHaveLength(0);

    const done = fixture({ status: 'Completed' });
    const completed = run(done, { ok: true, items: [] });
    await expect(completed.result).resolves.toMatchObject({ ok: false, reason: 'notDeletable' });
    expect(completed.calls).toHaveLength(0);

    const noPage = fixture({ scPage: undefined });
    const none = run(noPage, { ok: true, items: [] });
    await expect(none.result).resolves.toMatchObject({ ok: false, reason: 'notDeletable' });
    expect(none.calls).toHaveLength(0);
  });
});
