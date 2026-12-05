import fc from 'fast-check';
import { createTestCase, VALIDATION_MESSAGES } from '../mutations';
import type { AppState, Requirement, TestCaseInput } from '../../types/workspace';

// Feature: phase3-workspace-navigation, Property 13: Invalid create-form input is rejected
// For any create-form input missing a linked Requirement, with a blank title, no non-blank step,
// or a blank expected result, createTestCase returns a validation failure and leaves the
// Test_Cases unchanged.
// **Validates: Requirements 7.5**

const PRODUCTS = ['brimo', 'qita'] as const;
type ProductId = (typeof PRODUCTS)[number];
type Field = 'requirementId' | 'title' | 'steps' | 'expectedResult';
const FIELDS: readonly Field[] = ['requirementId', 'title', 'steps', 'expectedResult'];

const isoArb = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 0, 1) })
  .map((t) => new Date(t).toISOString());

// Strings that String.prototype.trim() reduces to ''.
const blankArb = fc
  .array(fc.constantFrom(' ', '\t', '\n', '\r', '\u00a0', '\u3000', '\ufeff'), { maxLength: 4 })
  .map((cs) => cs.join(''));
const nonBlankArb = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim().length > 0);

const requirementArb = (productId: ProductId, id: string): fc.Arbitrary<Requirement> =>
  fc.record({
    id: fc.constant(id),
    productId: fc.constant(productId),
    title: fc.string(),
    description: fc.string(),
    status: fc.constantFrom('Draft' as const, 'Aktif' as const, 'Selesai' as const),
    priority: fc.constantFrom('Tinggi' as const, 'Sedang' as const, 'Rendah' as const),
    createdAt: isoArb,
  });

// A state where every product owns at least one Requirement, plus some existing Test_Cases.
const stateArb: fc.Arbitrary<AppState> = fc
  .tuple(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 4 }))
  .chain(([nBrimo, nQita]) =>
    fc.record({
      requirements: fc.tuple(
        ...Array.from({ length: nBrimo }, (_, i) => requirementArb('brimo', `REQ-B${i}`)),
        ...Array.from({ length: nQita }, (_, i) => requirementArb('qita', `REQ-Q${i}`)),
      ),
      testCaseCount: fc.integer({ min: 0, max: 4 }),
      activeProductId: fc.constantFrom<string | null>(null, ...PRODUCTS),
    }),
  )
  .map(({ requirements, testCaseCount, activeProductId }) => ({
    version: 2,
    activeProductId,
    requirements,
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
    testCases: Array.from({ length: testCaseCount }, (_, i) => {
      const req = requirements[i % requirements.length];
      return {
        id: `TC-EXIST-${i}`,
        productId: req.productId,
        requirementId: req.id,
        title: `Existing ${i}`,
        steps: ['Langkah'],
        expectedResult: 'Hasil',
        createdAt: '2025-01-01T00:00:00.000Z',
      };
    }),
    evidence: [],
    activities: [],
  }));

type RequirementChoice =
  | { kind: 'valid'; index: number }
  | { kind: 'blank'; value: string }
  | { kind: 'unknown'; value: string }
  | { kind: 'foreign'; index: number };

const scenarioArb = fc
  .record({
    state: stateArb,
    productId: fc.constantFrom(...PRODUCTS),
    // Non-empty set of fields to invalidate.
    invalid: fc.subarray([...FIELDS], { minLength: 1 }),
    validReqIndex: fc.nat(),
    invalidReq: fc.oneof(
      blankArb.map((value) => ({ kind: 'blank' as const, value })),
      nonBlankArb.map((s) => ({ kind: 'unknown' as const, value: `NOPE-${s}` })),
      fc.nat().map((index) => ({ kind: 'foreign' as const, index })),
    ),
    title: nonBlankArb,
    blankTitle: blankArb,
    steps: fc.array(fc.oneof(nonBlankArb, blankArb), { maxLength: 4 }).chain((rest) =>
      nonBlankArb.map((s) => [...rest, s]),
    ),
    blankSteps: fc.array(blankArb, { maxLength: 4 }),
    expectedResult: nonBlankArb,
    blankExpected: blankArb,
  })
  .map((s) => {
    const own = s.state.requirements.filter((r) => r.productId === s.productId);
    const foreign = s.state.requirements.filter((r) => r.productId !== s.productId);
    const invalid = new Set<Field>(s.invalid);

    let choice: RequirementChoice;
    let requirementId: string;
    if (!invalid.has('requirementId')) {
      choice = { kind: 'valid', index: s.validReqIndex % own.length };
      requirementId = own[choice.index].id;
    } else if (s.invalidReq.kind === 'foreign') {
      choice = { kind: 'foreign', index: s.invalidReq.index % foreign.length };
      requirementId = foreign[choice.index].id;
    } else {
      choice = s.invalidReq;
      requirementId = s.invalidReq.value;
    }

    const input: TestCaseInput = {
      requirementId,
      title: invalid.has('title') ? s.blankTitle : s.title,
      steps: invalid.has('steps') ? s.blankSteps : s.steps,
      expectedResult: invalid.has('expectedResult') ? s.blankExpected : s.expectedResult,
    };
    return { state: s.state, productId: s.productId, invalid, choice, input };
  });

describe('Property 13: Invalid create-form input is rejected', () => {
  it('returns a per-field validation failure and leaves the Test_Cases unchanged', () => {
    fc.assert(
      fc.property(
        scenarioArb,
        fc.integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 0, 1) }),
        fc.nat({ max: 1000 }),
        ({ state, productId, invalid, choice, input }, nowMs, counter) => {
          const before = JSON.stringify(state);
          const inputBefore = JSON.stringify(input);
          const testCasesBefore = state.testCases;

          const out = createTestCase(state, productId, input, new Date(nowMs), {
            counter,
            now: nowMs,
          });

          // Validation failure.
          expect(out.result.ok).toBe(false);
          if (out.result.ok) return;

          // One Indonesian message for each invalid field, and none for valid fields.
          expect(Object.keys(out.result.errors).sort()).toEqual([...invalid].sort());
          for (const field of invalid) {
            expect(typeof out.result.errors[field]).toBe('string');
            expect(out.result.errors[field].trim().length).toBeGreaterThan(0);
          }
          if (invalid.has('requirementId')) {
            expect(out.result.errors.requirementId).toBe(
              choice.kind === 'blank'
                ? VALIDATION_MESSAGES.requirementMissing
                : VALIDATION_MESSAGES.requirementNotFound,
            );
          }
          if (invalid.has('title')) expect(out.result.errors.title).toBe(VALIDATION_MESSAGES.titleBlank);
          if (invalid.has('steps')) expect(out.result.errors.steps).toBe(VALIDATION_MESSAGES.stepsBlank);
          if (invalid.has('expectedResult')) {
            expect(out.result.errors.expectedResult).toBe(VALIDATION_MESSAGES.expectedResultBlank);
          }

          // Test_Cases (and the whole state) unchanged; inputs not mutated.
          expect(out.state.testCases).toBe(testCasesBefore);
          expect(out.state).toBe(state);
          expect(JSON.stringify(out.state)).toBe(before);
          expect(JSON.stringify(input)).toBe(inputBefore);
        },
      ),
      { numRuns: 200 },
    );
  });
});
