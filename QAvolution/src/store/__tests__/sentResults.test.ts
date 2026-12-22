// Phase 11 task 15.1: sentResults (status terkirim terakhir project non-tertaut) dan penyimpanannya.
// Validates: Requirements 9.2, 9.3
import * as fc from 'fast-check';

import { createEmptyState, deserialize, serialize } from '../../services/workspaceStorage';
import type { Project, ProjectStatus, RunResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { recordSentResults } from '../scenario';

function tc(n: number): ScenarioTestCase {
  return {
    id: `tc${n}`,
    projectId: 'P1',
    functionName: 'Login',
    name: `Skenario ${n}`,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: n,
  };
}

function stateWith(status: ProjectStatus = 'Approved', over: Partial<Project> = {}): AppState {
  const project: Project = {
    id: 'P1',
    title: 'Proyek',
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status,
    createdAt: '2025-03-04T05:06:07.000Z',
    scPage: { pageId: 'PG1', pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=PG1' },
    ...over,
  };
  return { ...createEmptyState(), projects: [project], scenarioTestCases: [tc(1), tc(2)] };
}

const sentOf = (s: AppState) => s.projects[0].sentResults;

describe('recordSentResults', () => {
  it('mencatat status terkirim per TC dan menggabungkan dengan catatan sebelumnya', () => {
    let s = recordSentResults(stateWith(), 'P1', [{ tcId: 'tc1', value: 'Pass' }]);
    expect(sentOf(s)).toEqual({ tc1: 'Pass' });
    s = recordSentResults(s, 'P1', [
      { tcId: 'tc1', value: 'Fail' },
      { tcId: 'tc2', value: 'Blocked' },
    ]);
    expect(sentOf(s)).toEqual({ tc1: 'Fail', tc2: 'Blocked' });
  });

  it('tidak mengubah masukan; masukan kosong atau TC asing mengembalikan state yang sama', () => {
    const s = stateWith();
    const before = JSON.stringify(s);
    const next = recordSentResults(s, 'P1', [{ tcId: 'tc1', value: 'Pass' }]);
    expect(JSON.stringify(s)).toBe(before);
    expect(next).not.toBe(s);
    expect(recordSentResults(s, 'P1', [])).toBe(s);
    expect(recordSentResults(s, 'P1', [{ tcId: 'tcX', value: 'Pass' }])).toBe(s);
    expect(recordSentResults(s, 'NOPE', [{ tcId: 'tc1', value: 'Pass' }])).toBe(s);
  });

  it('project Completed tidak berubah', () => {
    const s = stateWith('Completed');
    expect(recordSentResults(s, 'P1', [{ tcId: 'tc1', value: 'Pass' }])).toBe(s);
  });

  it('idempoten (properti)', () => {
    const value = fc.constantFrom<RunResult | null>(null, 'Pass', 'Fail', 'Blocked');
    fc.assert(
      fc.property(fc.array(fc.record({ tcId: fc.constantFrom('tc1', 'tc2'), value }), { maxLength: 6 }), (items) => {
        const once = recordSentResults(stateWith(), 'P1', items);
        expect(recordSentResults(once, 'P1', items)).toEqual(once);
      }),
    );
  });
});

describe('penyimpanan sentResults', () => {
  it('bertahan serialize lalu deserialize', () => {
    const s = recordSentResults(stateWith(), 'P1', [{ tcId: 'tc1', value: 'Pass' }]);
    expect(deserialize(serialize(s))).toEqual(s);
  });

  it('state lama tanpa sentResults tetap dimuat', () => {
    const s = stateWith();
    expect(sentOf(deserialize(serialize(s)) as AppState)).toBeUndefined();
  });

  it('sentResults yang rusak dibuang tanpa menolak state', () => {
    const s = recordSentResults(stateWith(), 'P1', [{ tcId: 'tc1', value: 'Pass' }]);
    const raw = JSON.parse(serialize(s));
    raw.projects[0].sentResults = { tc1: 'Maybe' };
    const loaded = deserialize(JSON.stringify(raw)) as AppState;
    expect(loaded.projects).toHaveLength(1);
    expect(loaded.projects[0].sentResults).toBeUndefined();
  });
});
