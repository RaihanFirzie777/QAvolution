import fc from 'fast-check';
import { SCENARIO_MESSAGES, addScenarioTestCase, updateScenarioTestCase } from '../scenario';
import { STATE_VERSION } from '../seed';
import type { Project, ScenarioTestCase, ScenarioTestCaseInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const isJiraLink = (s: string) => s.startsWith('https://') && s.includes('/browse/');
const SEED = { counter: 1, now: 1_700_000_000_000 };

const chars = (set: string, min: number, max: number) =>
  fc.array(fc.constantFrom(...set.split('')), { minLength: min, maxLength: max }).map((a) => a.join(''));

const ws = chars(' \t\n', 0, 3);
const word = chars('abcXYZ019 .,-_', 1, 12).filter((s) => s.trim().length > 0);
const padded = (core: fc.Arbitrary<string>) =>
  fc.tuple(ws, core, ws).map(([a, b, c]) => `${a}${b}${c}`);
const blank = chars(' \t\n', 0, 4);

// Requirement 88.1: link Jira berawalan https:// dan memuat /browse/.
const validJiraCore = fc
  .tuple(
    fc.constantFrom('https://jira.bri.co.id/browse/', 'https://jira.example.org/x/browse/'),
    chars('ABCabcXYZ', 1, 1),
    chars('ABCabc019_', 1, 6),
    fc.nat({ max: 99999 }),
  )
  .map(([host, a, b, n]) => `${host}${a}${b}-${n}`);
// Kunci polos bentuk lama (SQABRIMO26-7385) tetap diterima agar TC lama bisa disimpan saat Ubah.
const isLegacyJiraKey = (s: string) => /^[A-Z][A-Z0-9_]+-\d+$/.test(s);
const invalidJiraCore = chars('abchtps:/ABC019-_x', 1, 14).filter(
  (s) => s.trim().length > 0 && !isJiraLink(s.trim()) && !isLegacyJiraKey(s.trim()),
);

const stepArb = fc.oneof(padded(word), blank);
const stepsWithOne = fc
  .tuple(fc.array(stepArb, { maxLength: 4 }), padded(word), fc.array(stepArb, { maxLength: 4 }))
  .map(([a, s, b]) => [...a, s, ...b]);

const validInput = fc.record({
  jiraKey: fc.oneof(blank, padded(validJiraCore)),
  functionName: padded(word),
  name: padded(word),
  testData: fc.oneof(blank, padded(word)),
  steps: stepsWithOne,
  expectedResult: padded(word),
});

function plain(input: ScenarioTestCaseInput): ScenarioTestCaseInput {
  return { ...input };
}

function draftProject(): Project {
  return {
    id: 'PRJ-1',
    title: 'P',
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft',
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

function stateWith(extra: Partial<AppState> = {}): AppState {
  return {
    version: STATE_VERSION,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects: [draftProject()],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
    ...extra,
  };
}

function expected(input: ScenarioTestCaseInput) {
  const out: Record<string, unknown> = {
    functionName: input.functionName.trim(),
    name: input.name.trim(),
    testData: input.testData.trim(),
    steps: input.steps.map((s) => s.trim()).filter((s) => s.length > 0),
    expectedResult: input.expectedResult.trim(),
  };
  const jira = input.jiraKey.trim();
  if (jira.length > 0) out.jiraKey = jira;
  return out;
}

function strip(tc: ScenarioTestCase) {
  const { id: _id, projectId: _p, order: _o, ...rest } = tc;
  return { ...rest };
}

describe('Property 4: Test-case normalization and validation', () => {
  // Feature: phase4-scenario-testing, Property 4: Test-case normalization and validation
  // **Validates: Requirements 2.2, 2.4, 2.5, 2.6, 2.7, 2.8, 2.13, 2.14**
  
  it('preserves sourceId and scenarioType on update', () => {
    // Task 3.2: Verify that updateScenarioTestCase preserves sourceId and scenarioType
    // **Validates: Requirements 17.3, 8.7**
    const input: ScenarioTestCaseInput = {
      jiraKey: '',
      functionName: 'Updated Function',
      name: 'Updated Test Case',
      testData: 'Updated Data',
      steps: ['Updated Step'],
      expectedResult: 'Updated Expected',
    };
    const existing: ScenarioTestCase = {
      id: 'STC-1',
      projectId: 'PRJ-1',
      order: 1,
      functionName: 'Original Function',
      name: 'Original Test Case',
      testData: 'Original Data',
      steps: ['Original Step'],
      expectedResult: 'Original Expected',
      sourceId: 'TEST-ID-001',
      scenarioType: 'Normal',
    };
    const state = stateWith({ scenarioTestCases: [existing] });
    const out = updateScenarioTestCase(state, 'STC-1', input);
    
    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    
    const updated = out.result.value;
    // Verify that the basic fields are updated
    expect(updated.functionName).toBe('Updated Function');
    expect(updated.name).toBe('Updated Test Case');
    // Verify that sourceId and scenarioType are preserved
    expect(updated.sourceId).toBe('TEST-ID-001');
    expect(updated.scenarioType).toBe('Normal');
    // Verify that id, projectId, and order are unchanged
    expect(updated.id).toBe('STC-1');
    expect(updated.projectId).toBe('PRJ-1');
    expect(updated.order).toBe(1);
  });

  it('omits sourceId and scenarioType when updating if original does not have them', () => {
    // Verify that optional fields are only written when they exist
    const input: ScenarioTestCaseInput = {
      jiraKey: '',
      functionName: 'Updated Function',
      name: 'Updated Test Case',
      testData: 'Updated Data',
      steps: ['Updated Step'],
      expectedResult: 'Updated Expected',
    };
    const existing: ScenarioTestCase = {
      id: 'STC-1',
      projectId: 'PRJ-1',
      order: 1,
      functionName: 'Original Function',
      name: 'Original Test Case',
      testData: 'Original Data',
      steps: ['Original Step'],
      expectedResult: 'Original Expected',
    };
    const state = stateWith({ scenarioTestCases: [existing] });
    const out = updateScenarioTestCase(state, 'STC-1', input);
    
    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    
    const updated = out.result.value;
    // Verify that optional fields are not present
    expect('sourceId' in updated).toBe(false);
    expect('scenarioType' in updated).toBe(false);
  });

  it('stores trimmed fields, trimmed Jira link, no blank steps (add)', () => {
    fc.assert(
      fc.property(validInput, (raw) => {
        const input = plain(raw);
        const state = stateWith();
        const out = addScenarioTestCase(state, 'PRJ-1', input, SEED);
        expect(out.result.ok).toBe(true);
        if (!out.result.ok) return;
        const stored = out.result.value;
        expect(strip(stored)).toStrictEqual(expected(input));
        expect('jiraKey' in stored).toBe(input.jiraKey.trim().length > 0);
        expect(stored.steps.every((s) => s === s.trim() && s.length > 0)).toBe(true);
        expect(out.state.scenarioTestCases).toHaveLength(1);
      }),
      { numRuns: 100 },
    );
  });

  it('stores the same normalization on update and keeps id, projectId, order', () => {
    fc.assert(
      fc.property(validInput, (raw) => {
        const input = plain(raw);
        const existing: ScenarioTestCase = {
          id: 'STC-1',
          projectId: 'PRJ-1',
          order: 1,
          functionName: 'F',
          name: 'N',
          testData: '',
          steps: ['s'],
          expectedResult: 'E',
          jiraKey: 'OLD-1',
        };
        const state = stateWith({ scenarioTestCases: [existing] });
        const out = updateScenarioTestCase(state, 'STC-1', input);
        expect(out.result.ok).toBe(true);
        if (!out.result.ok) return;
        const stored = out.result.value;
        expect(stored.id).toBe('STC-1');
        expect(stored.projectId).toBe('PRJ-1');
        expect(stored.order).toBe(1);
        expect(strip(stored)).toStrictEqual(expected(input));
        expect('jiraKey' in stored).toBe(input.jiraKey.trim().length > 0);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects an invalid Jira key with the exact message and the unchanged state', () => {
    fc.assert(
      fc.property(validInput, padded(invalidJiraCore), (raw, badKey) => {
        const input = { ...plain(raw), jiraKey: badKey };
        const state = stateWith();
        const out = addScenarioTestCase(state, 'PRJ-1', input, SEED);
        expect(out.result.ok).toBe(false);
        if (out.result.ok) return;
        expect(out.result.errors.jiraKey).toBe(SCENARIO_MESSAGES.jiraInvalid);
        expect(out.state).toBe(state);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects each blank required field with its exact message and the unchanged state', () => {
    const cases: Array<[keyof ScenarioTestCaseInput, string]> = [
      ['functionName', 'Function wajib diisi'],
      ['name', 'Nama test case wajib diisi'],
      ['steps', 'Minimal satu test step wajib diisi'],
      ['expectedResult', 'Expected result wajib diisi'],
    ];
    fc.assert(
      fc.property(
        validInput,
        fc.constantFrom(...cases),
        blank,
        fc.array(blank, { maxLength: 4 }),
        fc.boolean(),
        (raw, [field, message], blankText, blankSteps, useUpdate) => {
          const input: ScenarioTestCaseInput = plain(raw);
          if (field === 'steps') input.steps = blankSteps;
          else (input as Record<string, unknown>)[field] = blankText;

          const existing: ScenarioTestCase = {
            id: 'STC-1',
            projectId: 'PRJ-1',
            order: 1,
            functionName: 'F',
            name: 'N',
            testData: '',
            steps: ['s'],
            expectedResult: 'E',
          };
          const state = stateWith({ scenarioTestCases: [existing] });
          const out = useUpdate
            ? updateScenarioTestCase(state, 'STC-1', input)
            : addScenarioTestCase(state, 'PRJ-1', input, SEED);
          expect(out.result.ok).toBe(false);
          if (out.result.ok) return;
          expect(out.result.errors[field]).toBe(message);
          expect(out.state).toBe(state);
        },
      ),
      { numRuns: 100 },
    );
  });
});
