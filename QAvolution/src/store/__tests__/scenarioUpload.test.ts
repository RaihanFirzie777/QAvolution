// Phase 8 task 6.2: unit and property tests for src/store/scenarioUpload.ts
import fc from 'fast-check';
import { buildRunResults, prepareUpload, UPLOAD_MESSAGES } from '../scenarioUpload';
import type { RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

describe('prepareUpload', () => {
  describe('validation messages', () => {
    it('rejects empty folder input', () => {
      const result = prepareUpload('');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toBe(UPLOAD_MESSAGES.folderRequired);
      }
    });

    it('rejects whitespace-only folder input', () => {
      const result = prepareUpload('   ');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toBe(UPLOAD_MESSAGES.folderRequired);
      }
    });

    it('rejects folder with tabs and newlines', () => {
      const result = prepareUpload('\t\n  \r\n');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toBe(UPLOAD_MESSAGES.folderRequired);
      }
    });

    it('accepts valid Confluence folder URL', () => {
      const validUrl = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
      const result = prepareUpload(validUrl);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.folderUrl).toBe(validUrl);
      }
    });

    it('trims and accepts URL with leading/trailing whitespace', () => {
      const validUrl = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
      const result = prepareUpload(`  ${validUrl}  \n`);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.folderUrl).toBe(validUrl);
      }
    });

    it('returns parser error message for invalid Confluence URL', () => {
      const result = prepareUpload('https://invalid.com/page');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        // Should contain error message from parseConfluenceFolderUrl
        expect(result.message).toBeTruthy();
        expect(result.message).not.toBe(UPLOAD_MESSAGES.folderRequired);
      }
    });

    it('returns parser error message for malformed URL', () => {
      const result = prepareUpload('not a url at all');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toBeTruthy();
      }
    });
  });

  describe('Property 8: Upload tanpa folder link diblokir', () => {
    it('rejects all empty or whitespace-only strings without calling confirmRun or publishRun', () => {
      fc.assert(
        fc.property(fc.array(fc.constantFrom(' ', '\t', '\n', '\r'), { minLength: 0, maxLength: 20 }).map((a) => a.join('')), (folder) => {
          const result = prepareUpload(folder);
          expect(result.ok).toBe(false);
          if (!result.ok) {
            expect(result.message).toBe(UPLOAD_MESSAGES.folderRequired);
          }
        }),
      );
    });

    it('accepts valid folder URLs', () => {
      const validUrl = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
      const result = prepareUpload(validUrl);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.folderUrl).toBe(validUrl);
      }
    });
  });
});

describe('buildRunResults', () => {
  describe('ordering and null handling', () => {
    it('returns empty array for no test cases', () => {
      const draft: Record<string, RunTestCaseResult> = {
        tc1: { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] },
      };
      const result = buildRunResults([], draft);
      expect(result).toEqual([]);
    });

    it('returns single result for single test case with result', () => {
      const testCases: ScenarioTestCase[] = [
        {
          id: 'tc1',
          projectId: 'proj1',
          functionName: 'Login',
          name: 'Login berhasil',
          testData: 'user=admin',
          steps: ['Buka app', 'Ketik username'],
          expectedResult: 'Masuk homepage',
          order: 1,
        },
      ];
      const draft: Record<string, RunTestCaseResult> = {
        tc1: { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] },
      };
      const result = buildRunResults(testCases, draft);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] });
    });

    it('returns null result for test case without draft entry', () => {
      const testCases: ScenarioTestCase[] = [
        {
          id: 'tc1',
          projectId: 'proj1',
          functionName: 'Login',
          name: 'Login berhasil',
          testData: 'user=admin',
          steps: ['Buka app'],
          expectedResult: 'Masuk homepage',
          order: 1,
        },
      ];
      const draft: Record<string, RunTestCaseResult> = {};
      const result = buildRunResults(testCases, draft);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ scenarioTestCaseId: 'tc1', result: null, evidence: [] });
    });

    it('sorts results by test case order ascending', () => {
      const testCases: ScenarioTestCase[] = [
        {
          id: 'tc3',
          projectId: 'proj1',
          functionName: 'Logout',
          name: 'Logout berhasil',
          testData: '',
          steps: ['Klik logout'],
          expectedResult: 'Login screen',
          order: 3,
        },
        {
          id: 'tc1',
          projectId: 'proj1',
          functionName: 'Login',
          name: 'Login berhasil',
          testData: 'user=admin',
          steps: ['Buka app'],
          expectedResult: 'Masuk homepage',
          order: 1,
        },
        {
          id: 'tc2',
          projectId: 'proj1',
          functionName: 'Dashboard',
          name: 'View dashboard',
          testData: '',
          steps: ['Navigasi dashboard'],
          expectedResult: 'Dashboard muncul',
          order: 2,
        },
      ];
      const draft: Record<string, RunTestCaseResult> = {
        tc1: { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] },
        tc2: { scenarioTestCaseId: 'tc2', result: 'Fail', evidence: [] },
        tc3: { scenarioTestCaseId: 'tc3', result: 'Blocked', evidence: [] },
      };
      const result = buildRunResults(testCases, draft);
      expect(result).toHaveLength(3);
      expect(result[0].scenarioTestCaseId).toBe('tc1');
      expect(result[0].result).toBe('Pass');
      expect(result[1].scenarioTestCaseId).toBe('tc2');
      expect(result[1].result).toBe('Fail');
      expect(result[2].scenarioTestCaseId).toBe('tc3');
      expect(result[2].result).toBe('Blocked');
    });

    it('continues order numbering for new test cases after import', () => {
      // Simulate: 2 existing test cases (order 1, 2), 3 new ones imported (order 3, 4, 5)
      const testCases: ScenarioTestCase[] = [
        { id: 'old1', projectId: 'proj1', functionName: 'F1', name: 'N1', testData: '', steps: ['S1'], expectedResult: 'E1', order: 1 },
        { id: 'old2', projectId: 'proj1', functionName: 'F2', name: 'N2', testData: '', steps: ['S2'], expectedResult: 'E2', order: 2 },
        { id: 'new1', projectId: 'proj1', functionName: 'F3', name: 'N3', testData: '', steps: ['S3'], expectedResult: 'E3', order: 3 },
        { id: 'new2', projectId: 'proj1', functionName: 'F4', name: 'N4', testData: '', steps: ['S4'], expectedResult: 'E4', order: 4 },
        { id: 'new3', projectId: 'proj1', functionName: 'F5', name: 'N5', testData: '', steps: ['S5'], expectedResult: 'E5', order: 5 },
      ];
      const draft: Record<string, RunTestCaseResult> = {
        old1: { scenarioTestCaseId: 'old1', result: 'Pass', evidence: [] },
        old2: { scenarioTestCaseId: 'old2', result: 'Pass', evidence: [] },
        new1: { scenarioTestCaseId: 'new1', result: null, evidence: [] },
        new2: { scenarioTestCaseId: 'new2', result: null, evidence: [] },
        new3: { scenarioTestCaseId: 'new3', result: null, evidence: [] },
      };
      const result = buildRunResults(testCases, draft);
      expect(result).toHaveLength(5);
      expect(result.map((r) => r.scenarioTestCaseId)).toEqual(['old1', 'old2', 'new1', 'new2', 'new3']);
      expect(result.map((r) => r.result)).toEqual(['Pass', 'Pass', null, null, null]);
    });

    it('copies evidence array for draft entries', () => {
      const evidenceItem = { id: 'ev1', testCaseId: 'tc1', type: 'image' as const, uri: 'file://path', device: 'Android', capturedAt: '2025-01-01T00:00:00Z' };
      const testCases: ScenarioTestCase[] = [
        {
          id: 'tc1',
          projectId: 'proj1',
          functionName: 'Login',
          name: 'Login berhasil',
          testData: '',
          steps: ['Buka app'],
          expectedResult: 'Homepage',
          order: 1,
        },
      ];
      const draft: Record<string, RunTestCaseResult> = {
        tc1: { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [evidenceItem] },
      };
      const result = buildRunResults(testCases, draft);
      expect(result[0].evidence).toHaveLength(1);
      expect(result[0].evidence[0]).toEqual(evidenceItem);
      // Verify it's a copy, not the same reference
      expect(result[0].evidence).not.toBe(draft.tc1.evidence);
    });

    it('returns empty evidence for test case without draft entry', () => {
      const testCases: ScenarioTestCase[] = [
        {
          id: 'tc1',
          projectId: 'proj1',
          functionName: 'Login',
          name: 'Login berhasil',
          testData: '',
          steps: ['Buka app'],
          expectedResult: 'Homepage',
          order: 1,
        },
      ];
      const draft: Record<string, RunTestCaseResult> = {};
      const result = buildRunResults(testCases, draft);
      expect(result[0].evidence).toEqual([]);
    });

    it('handles mixed results and null results in correct order', () => {
      const testCases: ScenarioTestCase[] = [
        { id: 'tc1', projectId: 'proj1', functionName: 'F1', name: 'N1', testData: '', steps: ['S1'], expectedResult: 'E1', order: 1 },
        { id: 'tc2', projectId: 'proj1', functionName: 'F2', name: 'N2', testData: '', steps: ['S2'], expectedResult: 'E2', order: 2 },
        { id: 'tc3', projectId: 'proj1', functionName: 'F3', name: 'N3', testData: '', steps: ['S3'], expectedResult: 'E3', order: 3 },
        { id: 'tc4', projectId: 'proj1', functionName: 'F4', name: 'N4', testData: '', steps: ['S4'], expectedResult: 'E4', order: 4 },
      ];
      const draft: Record<string, RunTestCaseResult> = {
        tc1: { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] },
        // tc2 has no draft entry -> null result
        tc3: { scenarioTestCaseId: 'tc3', result: 'Fail', evidence: [] },
        // tc4 has no draft entry -> null result
      };
      const result = buildRunResults(testCases, draft);
      expect(result).toHaveLength(4);
      expect(result[0].result).toBe('Pass');
      expect(result[1].result).toBeNull();
      expect(result[2].result).toBe('Fail');
      expect(result[3].result).toBeNull();
    });
  });

  describe('does not mutate input', () => {
    it('does not mutate test cases array', () => {
      const testCases: ScenarioTestCase[] = [
        { id: 'tc2', projectId: 'proj1', functionName: 'F2', name: 'N2', testData: '', steps: ['S2'], expectedResult: 'E2', order: 2 },
        { id: 'tc1', projectId: 'proj1', functionName: 'F1', name: 'N1', testData: '', steps: ['S1'], expectedResult: 'E1', order: 1 },
      ];
      const originalOrder = [testCases[0].id, testCases[1].id];
      const draft: Record<string, RunTestCaseResult> = {
        tc1: { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] },
        tc2: { scenarioTestCaseId: 'tc2', result: 'Pass', evidence: [] },
      };
      buildRunResults(testCases, draft);
      expect([testCases[0].id, testCases[1].id]).toEqual(originalOrder);
    });

    it('does not mutate draft object', () => {
      const testCases: ScenarioTestCase[] = [
        { id: 'tc1', projectId: 'proj1', functionName: 'F1', name: 'N1', testData: '', steps: ['S1'], expectedResult: 'E1', order: 1 },
      ];
      const draft: Record<string, RunTestCaseResult> = {
        tc1: { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] },
      };
      const draftBefore = JSON.stringify(draft);
      buildRunResults(testCases, draft);
      expect(JSON.stringify(draft)).toBe(draftBefore);
    });
  });
});
