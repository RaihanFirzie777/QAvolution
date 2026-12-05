// Phase 6 task 3.6: Riwayat evidence grouping and confirmProjectRun keeping overlay evidence.
// Validates: Requirements 9.1, 9.2, 9.3
import { groupEvidence } from '../historyEvidence';
import { addScenarioTestCase, confirmProjectRun, createProject, setProjectStatus } from '../../../store/scenario';
import { createSeedData } from '../../../store/seed';
import type { EvidenceItem } from '../../../types/scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const LINK = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';

function ev(id: string, type: 'image' | 'video', capturedAt: string, extra: Partial<EvidenceItem> = {}): EvidenceItem {
  return { id, testCaseId: 'TC', type, uri: `file:///d/evidence/${id}`, device: 'Pixel', capturedAt, ...extra };
}

describe('groupEvidence', () => {
  it('orders screenshots by capturedAt and keeps videos as separate items', () => {
    const g = groupEvidence([
      ev('v1', 'video', '2025-01-01T00:00:05Z', { source: 'overlay', partial: true }),
      ev('i2', 'image', '2025-01-01T00:00:03Z', { source: 'overlay' }),
      ev('i1', 'image', '2025-01-01T00:00:01Z', { source: 'overlay' }),
    ]);
    expect(g.screenshots.map((e) => e.id)).toEqual(['i1', 'i2']);
    expect(g.videos.map((e) => e.id)).toEqual(['v1']);
  });

  it('keeps Phase 4 evidence (no source) and the original order on ties', () => {
    const items = [ev('a', 'image', '2025-01-01T00:00:00Z'), ev('b', 'image', '2025-01-01T00:00:00Z')];
    const g = groupEvidence(items);
    expect(g.screenshots).toEqual(items);
    expect(g.videos).toEqual([]);
  });
});

describe('confirmProjectRun with overlay evidence (R9.1)', () => {
  it('stores overlay screenshot and video on the run test case', () => {
    const created = createProject(
      createSeedData(NOW),
      { title: 'Login', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );
    if (!created.result.ok) throw new Error('fixture');
    const added = addScenarioTestCase(
      created.state,
      created.result.value.id,
      { jiraKey: '', functionName: 'Login', name: 'OK', testData: '', steps: ['Buka'], expectedResult: 'Masuk' },
      SEED,
    );
    if (!added.result.ok) throw new Error('fixture tc');
    const approved = setProjectStatus(added.state, created.result.value.id, 'Approved').state;
    const tcId = approved.scenarioTestCases[approved.scenarioTestCases.length - 1].id;
    const evidence = [
      ev('E-1', 'image', '2025-01-01T00:00:01Z', { testCaseId: tcId, source: 'overlay' }),
      ev('E-2', 'video', '2025-01-01T00:00:02Z', { testCaseId: tcId, source: 'overlay', partial: true }),
    ];
    const out = confirmProjectRun(
      approved,
      created.result.value.id,
      [{ scenarioTestCaseId: tcId, result: 'Pass', evidence }],
      NOW,
      NOW,
      { personalNumber: '1', displayName: null },
      LINK,
      SEED,
    );
    expect(out.result.ok).toBe(true);
    const saved = out.state.projectRuns[out.state.projectRuns.length - 1].results[0].evidence;
    expect(saved).toEqual(evidence);
  });
});
