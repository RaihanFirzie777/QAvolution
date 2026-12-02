import { latestTestCaseResult } from '../testCaseStatus';
import type { ProjectRun, RunResult } from '../../types/scenario';

function run(finishedAt: string, results: [string, RunResult | null][]): ProjectRun {
  return {
    finishedAt,
    results: results.map(([scenarioTestCaseId, result]) => ({ scenarioTestCaseId, result, evidence: [] })),
  } as unknown as ProjectRun;
}

describe('latestTestCaseResult', () => {
  it('returns null when never run', () => {
    expect(latestTestCaseResult({ projectRuns: [] }, 'a')).toBeNull();
    expect(latestTestCaseResult({ projectRuns: [run('2025-01-01T00:00:00Z', [['b', 'Pass']])] }, 'a')).toBeNull();
  });

  it('picks the result of the run with the latest finishedAt, regardless of array order', () => {
    const projectRuns = [
      run('2025-02-01T00:00:00Z', [['a', 'Fail']]),
      run('2025-03-01T00:00:00Z', [['a', 'Pass']]),
      run('2025-01-01T00:00:00Z', [['a', 'Blocked']]),
    ];
    expect(latestTestCaseResult({ projectRuns }, 'a')).toBe('Pass');
  });

  it('ignores null results', () => {
    const projectRuns = [
      run('2025-01-01T00:00:00Z', [['a', 'Fail']]),
      run('2025-02-01T00:00:00Z', [['a', null]]),
    ];
    expect(latestTestCaseResult({ projectRuns }, 'a')).toBe('Fail');
  });
});
