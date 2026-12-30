// Phase 13 Draft Redesign task 88.1: updateDraftInfo (Requirement 90).
import fc from 'fast-check';

import { createProject, setProjectStatus, SCENARIO_MESSAGES, updateDraftInfo, type DraftInfoInput } from '../scenario';
import { createSeedData } from '../seed';
import { FOLDER_URL_MESSAGES } from '../../utils/confluenceFolderUrl';
import type { ProjectInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=123';
const FOLDER_2 = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=456';

function draftFixture(): { state: AppState; id: string } {
  const input: ProjectInput = {
    title: 'Login',
    productId: 'brimo',
    mode: 'manual',
    frdText: '',
    trdText: '',
    confluenceFolderUrl: FOLDER,
    jiraEpicKey: 'SQABRIMO26-1',
    jiraTaskKey: 'BRIMO25-100',
    jiraTaskTitle: 'Task lama',
  };
  const out = createProject(createSeedData(NOW), input, NOW, SEED);
  if (!out.result.ok) throw new Error('fixture project failed');
  return { state: out.state, id: out.result.value.id };
}

const SAME: DraftInfoInput = {
  title: 'Login',
  confluenceFolderUrl: FOLDER,
  jiraEpicKey: 'SQABRIMO26-1',
  jiraTaskKey: 'BRIMO25-100',
  jiraTaskTitle: 'Task lama',
};

const INFO_FIELDS = ['title', 'confluenceFolderUrl', 'jiraEpicKey', 'jiraTaskKey', 'jiraTaskTitle'] as const;

describe('updateDraftInfo (Requirement 90)', () => {
  it('menyimpan semua field info yang sudah di-trim; key Task huruf besar', () => {
    const { state, id } = draftFixture();
    const out = updateDraftInfo(state, id, {
      title: '  Login baru ',
      confluenceFolderUrl: ` ${FOLDER_2} `,
      jiraEpicKey: ' SQABRIMO26-2 ',
      jiraTaskKey: 'brimo25-200',
      jiraTaskTitle: '  Task baru ',
    });
    expect(out.result.ok).toBe(true);
    const after = out.state.projects.find((p) => p.id === id)!;
    expect(after.title).toBe('Login baru');
    expect(after.confluenceFolderUrl).toBe(FOLDER_2);
    expect(after.jiraEpicKey).toBe('SQABRIMO26-2');
    expect(after.jiraTaskKey).toBe('BRIMO25-200');
    expect(after.jiraTaskTitle).toBe('Task baru');
    expect(after.status).toBe('Draft');
  });

  it('judul Task kosong dibuang dari project', () => {
    const { state, id } = draftFixture();
    const out = updateDraftInfo(state, id, { ...SAME, jiraTaskTitle: null });
    expect(out.result.ok).toBe(true);
    expect('jiraTaskTitle' in out.state.projects.find((p) => p.id === id)!).toBe(false);
  });

  it('tanpa perubahan mengembalikan state yang sama', () => {
    const { state, id } = draftFixture();
    const out = updateDraftInfo(state, id, { ...SAME, title: '  Login ' });
    expect(out.result.ok).toBe(true);
    expect(out.state).toBe(state);
  });

  it.each([
    ['title', { title: '  ' }, SCENARIO_MESSAGES.titleBlank],
    ['confluenceFolderUrl', { confluenceFolderUrl: '' }, FOLDER_URL_MESSAGES.blank],
    ['jiraEpicKey', { jiraEpicKey: '' }, SCENARIO_MESSAGES.jiraInvalid],
    ['jiraEpicKey', { jiraEpicKey: 'bukan key' }, SCENARIO_MESSAGES.jiraInvalid],
    ['jiraTaskKey', { jiraTaskKey: '' }, SCENARIO_MESSAGES.jiraTaskInvalid],
    ['jiraTaskKey', { jiraTaskKey: '123' }, SCENARIO_MESSAGES.jiraTaskInvalid],
  ] as const)('galat %s tanpa mengubah state', (field, patch, message) => {
    const { state, id } = draftFixture();
    const out = updateDraftInfo(state, id, { ...SAME, ...patch });
    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(out.result.errors[field]).toBe(message);
    expect(out.state).toBe(state);
  });

  it('folder yang tidak dikenali ditolak', () => {
    const { state, id } = draftFixture();
    const out = updateDraftInfo(state, id, { ...SAME, confluenceFolderUrl: 'https://contoh.com/x' });
    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(out.result.errors.confluenceFolderUrl).toBeTruthy();
    expect(out.state).toBe(state);
  });

  it('hanya untuk Draft; project tidak ada ditolak', () => {
    const { state, id } = draftFixture();
    const approved = setProjectStatus(state, id, 'Approved').state;
    const out = updateDraftInfo(approved, id, { ...SAME, title: 'Baru' });
    expect(out.result).toEqual({ ok: false, errors: { status: SCENARIO_MESSAGES.titleLocked } });
    expect(out.state).toBe(approved);
    const missing = updateDraftInfo(state, 'PRJ-TIDAK-ADA', SAME);
    expect(missing.result).toEqual({ ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } });
    expect(missing.state).toBe(state);
  });

  // Feature: phase13-draft-redesign, Property 1: updateDraftInfo hanya mengubah field info
  it('Property 1: field selain info, project lain, test case, dan run tidak berubah', () => {
    const { state, id } = draftFixture();
    const before = state.projects.find((p) => p.id === id)!;
    const keyArb = fc.tuple(fc.constantFrom('SQA', 'BRIMO', 'QITA'), fc.integer({ min: 1, max: 99999 }));
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim() !== ''),
        fc.integer({ min: 1, max: 999999 }),
        keyArb,
        keyArb,
        fc.option(fc.string({ maxLength: 30 }), { nil: null }),
        (title, pageId, [ep, en], [tp, tn], taskTitle) => {
          const out = updateDraftInfo(state, id, {
            title,
            confluenceFolderUrl: `https://confluence.bri.co.id/pages/viewpage.action?pageId=${pageId}`,
            jiraEpicKey: `${ep}-${en}`,
            jiraTaskKey: `${tp}-${tn}`,
            jiraTaskTitle: taskTitle,
          });
          if (!out.result.ok) return false;
          const after = out.state.projects.find((p) => p.id === id)!;
          const strip = (p: Record<string, unknown>) => {
            const copy = { ...p };
            for (const f of INFO_FIELDS) delete copy[f];
            return copy;
          };
          expect(strip(after as unknown as Record<string, unknown>)).toEqual(strip(before as unknown as Record<string, unknown>));
          expect(out.state.scenarioTestCases).toBe(state.scenarioTestCases);
          expect(out.state.projectRuns).toBe(state.projectRuns);
          out.state.projects.forEach((p, i) => {
            if (p.id !== id) expect(p).toBe(state.projects[i]);
          });
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });
});
