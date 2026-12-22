// Phase 9 task 134.1 (Requirement 100): patch macro Jira ke sel No. Test Case pada SC Page yang sudah ada.
import type { RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';
import { buildConfluenceStorageBody, jiraMacro } from '../confluenceBody';
import { patchJiraMacrosInScBody } from '../scPageJiraPatch';

const LABELS = ['Android', 'iOS', 'Huawei'] as const;

function tc(n: number): ScenarioTestCase {
  return {
    id: `tc${n}`,
    projectId: 'PRJ1',
    functionName: 'Login',
    name: `Skenario ${n}`,
    testData: 'a',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: n,
  };
}

const TCS = [tc(1), tc(2), tc(3)];
const IDS = TCS.map((t) => t.id);
const KEYS = { tc1: 'SQA-1', tc2: 'SQA-2', tc3: 'SQA-3' };

function results(withEvidence: boolean): RunTestCaseResult[] {
  return TCS.map((t, i) => ({
    scenarioTestCaseId: t.id,
    result: i === 0 ? 'Pass' : i === 1 ? 'Fail' : null,
    evidence: withEvidence
      ? [{ id: `E${i}`, testCaseId: t.id, type: 'image' as const, uri: `file:///e${i}.jpg`, device: 'Android', capturedAt: '2025-01-01T00:00:00.000Z' }]
      : [],
  }));
}

function build(jiraTestKeys?: Record<string, string>, withEvidence = false): string {
  return buildConfluenceStorageBody({
    run: { results: results(withEvidence) },
    testCases: TCS,
    deviceLabels: LABELS,
    jiraTestKeys,
  });
}

describe('patchJiraMacrosInScBody', () => {
  it('hasil patch dari body tanpa key sama dengan body yang dibangun langsung dengan key', () => {
    const out = patchJiraMacrosInScBody(build(), KEYS, IDS);
    expect(out.body).toBe(build(KEYS));
    expect(out.changed).toBe(true);
    expect(out.missing).toEqual([]);
  });

  it('idempotent: patch dua kali sama dengan sekali', () => {
    const once = patchJiraMacrosInScBody(build(), KEYS, IDS);
    const twice = patchJiraMacrosInScBody(once.body, KEYS, IDS);
    expect(twice.body).toBe(once.body);
    expect(twice.changed).toBe(false);
  });

  it('tidak mengubah bagian hasil dan evidence', () => {
    const before = build(undefined, true);
    const out = patchJiraMacrosInScBody(before, KEYS, IDS);
    expect(out.body).toBe(build(KEYS, true));
    // Menghapus macro yang ditambahkan harus mengembalikan body semula.
    let stripped = out.body;
    for (const k of Object.values(KEYS)) stripped = stripped.replace(jiraMacro(k), '');
    expect(stripped).toBe(before);
  });

  it('key berbeda diganti', () => {
    const old = build({ tc1: 'OLD-1', tc2: 'SQA-2', tc3: 'SQA-3' });
    const out = patchJiraMacrosInScBody(old, KEYS, IDS);
    expect(out.body).toBe(build(KEYS));
    expect(out.body).not.toContain('OLD-1');
  });

  it('TC tanpa key dibiarkan dan tidak masuk missing', () => {
    const out = patchJiraMacrosInScBody(build(), { tc2: 'SQA-2' }, IDS);
    expect(out.body).toBe(build({ tc2: 'SQA-2' }));
    expect(out.missing).toEqual([]);
  });

  it('sel tidak ditemukan untuk TC yang punya key masuk missing tanpa error', () => {
    const body = buildConfluenceStorageBody({
      run: { results: results(false).slice(0, 2) },
      testCases: TCS.slice(0, 2),
      deviceLabels: LABELS,
    });
    const out = patchJiraMacrosInScBody(body, KEYS, IDS);
    expect(out.missing).toEqual([3]);
    expect(out.changed).toBe(true);
    expect(patchJiraMacrosInScBody('<p>kosong</p>', KEYS, IDS)).toEqual({
      body: '<p>kosong</p>',
      changed: false,
      missing: [1, 2, 3],
    });
  });

  it('sel yang dibungkus <p> mendapat macro di dalam paragraf', () => {
    const body = '<table><tbody><tr><td><strong>No. Test Case</strong></td><td><p>TC01 : </p></td></tr></tbody></table>';
    const out = patchJiraMacrosInScBody(body, { tc1: 'SQA-1' }, ['tc1']);
    expect(out.body).toContain(`<td><p>TC01 : ${jiraMacro('SQA-1')}</p></td>`);
  });
});
