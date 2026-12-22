// src/store/__tests__/tcSendRecord.test.ts
// Phase 9 task 38.1: pengiriman evidence yang berhasil mencatat status TC ke draft project.
// Pengiriman gagal, atau TC yang tidak punya section di halaman SC, tidak dicatat.
import { recordTcSendDraft, addScenarioTestCase, createProject, saveProjectDraft, setProjectStatus } from '../scenario';
import { adoptStoredStatuses } from '../../utils/sharedSyncView';
import { createSeedData } from '../seed';
import type { TcSendItem, TcSendOutcome } from '../../services/confluencePublish';
import { attachmentPlan } from '../../utils/confluenceBody';
import type { EvidenceItem, RunTestCaseResult } from '../../types/scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };

function fixture() {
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
  return { state, projectId, tc1: ids[0], tc2: ids[1] };
}

function evidence(id: string, tcId: string): EvidenceItem {
  return {
    id,
    testCaseId: tcId,
    type: 'image',
    uri: `file:///d/evidence/${id}.jpg`,
    device: 'Pixel',
    capturedAt: '2025-01-01T00:00:00Z',
  };
}

const ok = (items: TcSendItem[]): TcSendOutcome => ({
  ok: true,
  pageId: 'P1',
  items,
});

describe('recordTcSendDraft (task 38.1)', () => {
  it('pengiriman sukses mencatat status dan evidence TC ke draft project, status project tetap Approved', () => {
    const { state, projectId, tc1, tc2 } = fixture();
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: tc1, result: 'Fail', evidence: [evidence('E-1', tc1)] },
      { scenarioTestCaseId: tc2, result: 'Pass', evidence: [] },
    ];
    const next = recordTcSendDraft(state, projectId, results, ok([{ testCaseNo: 1, status: 'sent', failures: [] }]));

    const project = next.projects.find((p) => p.id === projectId)!;
    expect(project.draftResults).toEqual([{ scenarioTestCaseId: tc1, result: 'Fail', evidence: [evidence('E-1', tc1)] }]);
    expect(project.status).toBe('Approved');
  });

  it('pengiriman sebagian (partial) juga dicatat', () => {
    const { state, projectId, tc2 } = fixture();
    const results: RunTestCaseResult[] = [{ scenarioTestCaseId: tc2, result: 'Blocked', evidence: [evidence('E-2', tc2)] }];
    const next = recordTcSendDraft(state, projectId, results, ok([{ testCaseNo: 2, status: 'partial', failures: [] }]));
    expect(next.projects[0].draftResults).toEqual([{ scenarioTestCaseId: tc2, result: 'Blocked', evidence: [evidence('E-2', tc2)] }]);
  });

  it('pengiriman gagal (pageMissing atau searchFailed) tidak mengubah state', () => {
    const { state, projectId, tc1 } = fixture();
    const results: RunTestCaseResult[] = [{ scenarioTestCaseId: tc1, result: 'Pass', evidence: [evidence('E-1', tc1)] }];
    const missing: TcSendOutcome = { ok: false, reason: 'pageMissing', message: 'x' };
    const search: TcSendOutcome = { ok: false, reason: 'searchFailed', message: 'x' };
    expect(recordTcSendDraft(state, projectId, results, missing)).toBe(state);
    expect(recordTcSendDraft(state, projectId, results, search)).toBe(state);
  });

  it('TC yang tidak punya section di halaman (not_found) atau tanpa evidence tidak dicatat', () => {
    const { state, projectId, tc1, tc2 } = fixture();
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: tc1, result: 'Pass', evidence: [evidence('E-1', tc1)] },
      { scenarioTestCaseId: tc2, result: 'Fail', evidence: [] },
    ];
    const next = recordTcSendDraft(
      state,
      projectId,
      results,
      ok([
        { testCaseNo: 1, status: 'not_found', failures: [] },
        { testCaseNo: 2, status: 'no_evidence', failures: [] },
      ]),
    );
    expect(next).toBe(state);
  });

  it('evidence yang terunggah ditandai terkirim di project (sentEvidenceIds), tidak untuk TC yang tidak terkirim', () => {
    const { state, projectId, tc1, tc2 } = fixture();
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: tc1, result: 'Pass', evidence: [evidence('E-1', tc1)] },
      { scenarioTestCaseId: tc2, result: 'Fail', evidence: [evidence('E-2', tc2)] },
    ];
    const next = recordTcSendDraft(
      state,
      projectId,
      results,
      ok([
        { testCaseNo: 1, status: 'sent', failures: [] },
        { testCaseNo: 2, status: 'not_found', failures: [] },
      ]),
    );
    expect(next.projects[0].sentEvidenceIds).toEqual(['E-1']);
  });

  it('pada pengiriman sebagian, lampiran yang gagal tidak ditandai terkirim', () => {
    const { state, projectId, tc1 } = fixture();
    const results: RunTestCaseResult[] = [
      {
        scenarioTestCaseId: tc1,
        result: 'Pass',
        evidence: [evidence('E-1', tc1), { ...evidence('E-3', tc1), uri: 'file:///d/evidence/E-3.png' }],
      },
    ];
    const plan = attachmentPlan({ results });
    const failedName = plan.find((p) => p.evidenceId === 'E-3')!.filename;
    const next = recordTcSendDraft(
      state,
      projectId,
      results,
      ok([
        {
          testCaseNo: 1,
          status: 'partial',
          failures: [{ filename: failedName, kind: 'network', code: 'net' }],
        },
      ]),
    );
    expect(next.projects[0].sentEvidenceIds).toEqual(['E-1']);
  });

  it('dengan PN tester, lampiran gagal (nama bersufiks PN) tetap tidak ditandai terkirim', () => {
    const { state, projectId, tc1 } = fixture();
    const results: RunTestCaseResult[] = [
      {
        scenarioTestCaseId: tc1,
        result: 'Pass',
        evidence: [evidence('E-1', tc1), { ...evidence('E-3', tc1), uri: 'file:///d/evidence/E-3.png' }],
      },
    ];
    const pn = '9018-7245';
    const failedName = attachmentPlan({ results }, pn).find((p) => p.evidenceId === 'E-3')!.filename;
    expect(failedName).toContain('_90187245.');
    const next = recordTcSendDraft(
      state,
      projectId,
      results,
      ok([{ testCaseNo: 1, status: 'partial', failures: [{ filename: failedName, kind: 'network', code: 'net' }] }]),
      pn,
    );
    expect(next.projects[0].sentEvidenceIds).toEqual(['E-1']);
  });

  it('dalam satu pengiriman, hanya TC yang terkirim yang dicatat', () => {
    const { state, projectId, tc1, tc2 } = fixture();
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: tc1, result: 'Pass', evidence: [evidence('E-1', tc1)] },
      { scenarioTestCaseId: tc2, result: 'Fail', evidence: [evidence('E-2', tc2)] },
    ];
    const next = recordTcSendDraft(
      state,
      projectId,
      results,
      ok([
        { testCaseNo: 1, status: 'sent', failures: [] },
        { testCaseNo: 2, status: 'not_found', failures: [] },
      ]),
    );
    expect(next.projects[0].draftResults?.map((r) => r.scenarioTestCaseId)).toEqual([tc1]);
  });

  // Phase 11 task 12.1: layar testing menyalin status dari store ke draft (adoptStoredStatuses). Status yang diubah
  // user selama pengiriman sudah ada di store, jadi pencatatan kirim tidak boleh mengembalikannya ke nilai lama.
  it('status yang diubah user selama pengiriman tidak ditimpa nilai lama; evidence tetap dari hasil kirim', () => {
    const { state, projectId, tc1 } = fixture();
    const sentSnapshot: RunTestCaseResult[] = [{ scenarioTestCaseId: tc1, result: 'Pass', evidence: [evidence('E-1', tc1)] }];
    const duringSend = saveProjectDraft(state, projectId, [{ scenarioTestCaseId: tc1, result: 'Fail', evidence: [evidence('E-1', tc1)] }]);
    const next = recordTcSendDraft(duringSend, projectId, sentSnapshot, ok([{ testCaseNo: 1, status: 'sent', failures: [] }]));
    expect(next.projects[0].draftResults).toEqual([{ scenarioTestCaseId: tc1, result: 'Fail', evidence: [evidence('E-1', tc1)] }]);
    expect(next.projects[0].sentEvidenceIds).toEqual(['E-1']);

    // Draft layar (Fail) dan store sama: efek adoptStoredStatuses tidak menyalin apa pun.
    const local: Record<string, RunTestCaseResult> = { [tc1]: { scenarioTestCaseId: tc1, result: 'Fail', evidence: [evidence('E-1', tc1)] } };
    expect(adoptStoredStatuses(local, next.projects[0].draftResults, [tc1]).adopted).toEqual([]);
  });

  it('adoptStoredStatuses tidak berulang: setelah hasil halaman disalin dan draft disimpan, tidak ada lagi yang disalin', () => {
    const { state, projectId, tc1, tc2 } = fixture();
    const local: Record<string, RunTestCaseResult> = {
      [tc1]: { scenarioTestCaseId: tc1, result: 'Pass', evidence: [evidence('E-1', tc1)] },
      [tc2]: { scenarioTestCaseId: tc2, result: null, evidence: [] },
    };
    // Store sudah menerima hasil dari halaman untuk tc1 (Fail) dan tc2 (Blocked).
    const stored = saveProjectDraft(state, projectId, [
      { scenarioTestCaseId: tc1, result: 'Fail', evidence: [evidence('E-1', tc1)] },
      { scenarioTestCaseId: tc2, result: 'Blocked', evidence: [] },
    ]).projects[0].draftResults;
    const first = adoptStoredStatuses(local, stored, [tc1, tc2]);
    expect(first.adopted).toEqual([tc1, tc2]);
    expect(first.next[tc1]).toEqual({ scenarioTestCaseId: tc1, result: 'Fail', evidence: [evidence('E-1', tc1)] });
    // Layar menyimpan draft hasil salinan itu; efek berjalan lagi karena draft di store berganti, tetapi tidak ada selisih.
    const resaved = saveProjectDraft(state, projectId, Object.values(first.next)).projects[0].draftResults;
    expect(resaved).not.toBe(stored);
    expect(adoptStoredStatuses(first.next, resaved, [tc1, tc2]).adopted).toEqual([]);
  });
});
