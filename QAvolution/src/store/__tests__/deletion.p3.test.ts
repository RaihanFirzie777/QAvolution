import fc from 'fast-check';
import { deleteScenarioProject, runsOfProject } from '../deletion';
import { isEvidencePath } from '../../services/evidenceStorage';
import type { AppState } from '../../types/workspace';
import type { EvidenceItem, Project, ProjectRun, RunTestCaseResult } from '../../types/scenario';

// Feature: phase7-workspace-defect-navigation, Property 3: Run ikut terhapus bersama project dan file evidence sesuai
// **Validates: Requirements 13.4, 13.5, 13.6**

const PROJECT_IDS = ['PRJ-A', 'PRJ-B', 'PRJ-C', 'PRJ-D'];
const CREATED_AT = '2025-01-01T00:00:00.000Z';
const FINISHED_AT = '2025-03-05T10:20:30.000Z';

const docDirArb: fc.Arbitrary<string | null> = fc.constantFrom<string | null>(
  'file:///data/user/0/app/files/',
  'file:///data/user/0/app/files',
  null,
);

const nameArb = fc.stringMatching(/^[a-z0-9]{1,8}$/);

function rootOf(docDir: string): string {
  return docDir.endsWith('/') ? docDir : `${docDir}/`;
}

// Uri di dalam `<documentDirectory>/evidence/` dan uri di luar folder itu.
// Uri "di luar" mencakup: folder lain di dalam documentDirectory, awalan "evidence" tanpa
// pemisah, segmen "..", root lain, dan kasus documentDirectory null (tidak ada uri evidence).
function uriArb(docDir: string | null): fc.Arbitrary<string> {
  const root = docDir === null ? 'file:///other/' : rootOf(docDir);
  const inside = nameArb.map((n) => `${root}evidence/${n}.jpg`);
  const outside = fc.oneof(
    nameArb.map((n) => `${root}photos/${n}.jpg`),
    nameArb.map((n) => `${root}evidencex/${n}.jpg`),
    nameArb.map((n) => `${root}evidence/../${n}.jpg`),
    fc.tuple(nameArb, nameArb).map(([a, b]) => `${root}evidence/${a}/../${b}.jpg`),
    nameArb.map((n) => `${root}${n}.jpg`),
    nameArb.map((n) => `file:///elsewhere/evidence/${n}.jpg`),
  );
  return fc.oneof({ weight: 3, arbitrary: inside }, { weight: 2, arbitrary: outside });
}

type RawRun = {
  projectId: string;
  results: { evidence: string[] }[];
};

type Scenario = {
  state: AppState;
  target: string;
  docDir: string | null;
};

// Oracle independen: uri berada di `<documentDirectory>/evidence/` dan tidak memuat segmen "..".
function insideEvidence(uri: string, docDir: string | null): boolean {
  if (docDir === null) return false;
  return uri.startsWith(`${rootOf(docDir)}evidence/`) && !uri.split(/[\\/]/).includes('..');
}

function buildState(projectIds: string[], rawRuns: RawRun[]): AppState {
  const projects: Project[] = projectIds.map((id) => ({
    id,
    title: `Project ${id}`,
    productId: 'product-a',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft',
    createdAt: CREATED_AT,
  }));

  const scenarioTestCases = projectIds.map((id) => ({
    id: `TC-${id}`,
    projectId: id,
    functionName: 'fungsi',
    name: 'nama',
    testData: '',
    steps: ['langkah'],
    expectedResult: 'hasil',
    order: 1,
  }));

  const projectRuns: ProjectRun[] = rawRuns.map((raw, i) => {
    const results: RunTestCaseResult[] = raw.results.map((res, j) => ({
      scenarioTestCaseId: `TC-${raw.projectId}`,
      result: null,
      evidence: res.evidence.map(
        (uri, k): EvidenceItem => ({
          id: `EV-${i}-${j}-${k}`,
          testCaseId: `TC-${raw.projectId}`,
          type: 'image',
          uri,
          device: 'Android',
          capturedAt: CREATED_AT,
        }),
      ),
    }));
    return {
      id: `RUN-${i}`,
      projectId: raw.projectId,
      title: `Run ${i}`,
      productId: 'product-a',
      finishedAt: FINISHED_AT,
      confirmedAt: FINISHED_AT,
      testerPersonalNumber: '12345',
      testerDisplayName: null,
      results,
      pass: 0,
      fail: 0,
      blocked: 0,
      total: 0,
      confluence: { status: 'not_sent' },
    };
  });

  return {
    version: 2,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects,
    scenarioTestCases,
    projectRuns,
    lastFolderUrlByProduct: {},
  } as unknown as AppState;
}

// Pool uri dipakai ulang di beberapa run dan hasil, sehingga duplikat sering muncul.
const scenarioArb: fc.Arbitrary<Scenario> = fc
  .record({
    docDir: docDirArb,
    projectIds: fc.uniqueArray(fc.constantFrom(...PROJECT_IDS), { minLength: 1, maxLength: 4 }),
  })
  .chain(({ docDir, projectIds }) =>
    fc.array(uriArb(docDir), { minLength: 1, maxLength: 6 }).chain((pool) =>
      fc
        .record({
          target: fc.constantFrom(...projectIds),
          rawRuns: fc.array(
            fc.record({
              projectId: fc.constantFrom(...projectIds),
              results: fc.array(
                fc.record({ evidence: fc.array(fc.constantFrom(...pool), { maxLength: 4 }) }),
                { maxLength: 3 },
              ),
            }),
            { maxLength: 8 },
          ),
        })
        .map(({ target, rawRuns }) => ({
          state: buildState(projectIds, rawRuns),
          target,
          docDir,
        })),
    ),
  );

describe('Property 3: run ikut terhapus bersama project dan file evidence sesuai', () => {
  it('no run of the deleted project remains, and runs of other projects are kept in order', () => {
    fc.assert(
      fc.property(scenarioArb, ({ state, target, docDir }) => {
        const out = deleteScenarioProject(state, target, docDir);
        expect(out.result.ok).toBe(true);

        expect(out.state.projectRuns.some((run) => run.projectId === target)).toBe(false);
        expect(out.state.projectRuns).toEqual(state.projectRuns.filter((run) => run.projectId !== target));
        expect(runsOfProject(out.state, target)).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });

  it('evidenceUris is the set of inside-evidence uris of the removed runs, with no duplicates and no outside uri', () => {
    fc.assert(
      fc.property(scenarioArb, ({ state, target, docDir }) => {
        const out = deleteScenarioProject(state, target, docDir);
        if (!out.result.ok) throw new Error('deleteScenarioProject failed for an existing project');
        const { evidenceUris } = out.result.value;

        // Tidak ada duplikat.
        expect(new Set(evidenceUris).size).toBe(evidenceUris.length);

        // Setiap uri lolos isEvidencePath dan berada di dalam folder evidence (oracle independen).
        for (const uri of evidenceUris) {
          expect(isEvidencePath(uri, docDir)).toBe(true);
          expect(insideEvidence(uri, docDir)).toBe(true);
        }

        // Uri di luar folder evidence tidak pernah muncul.
        const removedUris = runsOfProject(state, target).flatMap((run) =>
          run.results.flatMap((res) => res.evidence.map((item) => item.uri)),
        );
        for (const uri of removedUris) {
          if (!insideEvidence(uri, docDir)) expect(evidenceUris).not.toContain(uri);
        }

        // Himpunan sama dengan uri evidence dalam dari run milik project yang dihapus.
        const expected = [...new Set(removedUris.filter((uri) => insideEvidence(uri, docDir)))].sort();
        expect([...evidenceUris].sort()).toEqual(expected);
      }),
      { numRuns: 100 },
    );
  });
});
