import fc from 'fast-check';
import { createTestCase } from '../mutations';
import { testCasesForProduct } from '../selectors';
import type { AppState, Requirement, TestCase, TestCaseInput } from '../../types/workspace';

// Feature: phase3-workspace-navigation, Property 11: Creating a test case round-trips
// For any valid create-form input, creating a Test_Case and then reading the Test_Cases of the
// Active_Product returns a Test_Case with the submitted title, steps, expected result and linked
// Requirement.
// **Validates: Requirements 7.7**

const PRODUCTS = ['brimo', 'qita'] as const;

const isoArb = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 0, 1) })
  .map((t) => new Date(t).toISOString());

// Text with at least one non-blank character, optionally padded with whitespace.
const padArb = fc.constantFrom('', ' ', '  ', '\t', '\n');
const nonBlankArb = fc
  .tuple(padArb, fc.string({ minLength: 1, maxLength: 20 }), padArb)
  .filter(([, core]) => core.trim().length > 0)
  .map(([l, core, r]) => `${l}${core}${r}`);
const blankArb = fc.constantFrom('', ' ', '   ', '\t');

const requirementArb: fc.Arbitrary<Omit<Requirement, 'id'>> = fc.record({
  productId: fc.constantFrom(...PRODUCTS),
  title: fc.string(),
  description: fc.string(),
  status: fc.constantFrom('Draft' as const, 'Aktif' as const, 'Selesai' as const),
  priority: fc.constantFrom('Tinggi' as const, 'Sedang' as const, 'Rendah' as const),
  createdAt: isoArb,
});

const testCaseArb = (reqIds: string[]): fc.Arbitrary<Omit<TestCase, 'id'>> =>
  fc.record({
    productId: fc.constantFrom(...PRODUCTS),
    requirementId: fc.constantFrom(...reqIds),
    title: fc.string(),
    steps: fc.array(fc.string(), { minLength: 1, maxLength: 3 }),
    expectedResult: fc.string(),
    createdAt: isoArb,
  });

// A state where the active product owns at least one Requirement, plus a valid input for it.
const scenarioArb = fc
  .record({
    activeProductId: fc.constantFrom(...PRODUCTS),
    extraRequirements: fc.array(requirementArb, { maxLength: 6 }),
    ownRequirement: requirementArb,
  })
  .chain(({ activeProductId, extraRequirements, ownRequirement }) => {
    const requirements: Requirement[] = [
      { ...ownRequirement, productId: activeProductId },
      ...extraRequirements,
    ].map((r, i) => ({ ...r, id: `REQ-${i}` }));
    const ownIds = requirements.filter((r) => r.productId === activeProductId).map((r) => r.id);
    return fc.record({
      state: fc.array(testCaseArb(requirements.map((r) => r.id)), { maxLength: 8 }).map(
        (tcs): AppState => ({
          version: 2,
          activeProductId,
          requirements,
          testCases: tcs.map((tc, i) => ({ ...tc, id: `TC-${i}` })),
          evidence: [],
          activities: [],
          projects: [],
          scenarioTestCases: [],
          projectRuns: [],
          lastFolderUrlByProduct: {},
        }),
      ),
      input: fc.record({
        requirementId: fc.constantFrom(...ownIds),
        title: nonBlankArb,
        // At least one non-blank step, mixed with blank entries the form may contain.
        steps: fc
          .tuple(
            fc.array(fc.oneof(nonBlankArb, blankArb), { maxLength: 4 }),
            nonBlankArb,
            fc.array(fc.oneof(nonBlankArb, blankArb), { maxLength: 4 }),
          )
          .map(([before, one, after]) => [...before, one, ...after]),
        expectedResult: nonBlankArb,
      }) as fc.Arbitrary<TestCaseInput>,
      now: fc.integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 0, 1) }),
      counter: fc.nat({ max: 50 }),
    });
  });

describe('Property 11: Creating a test case round-trips', () => {
  it('reading the active product test cases returns the submitted test case', () => {
    fc.assert(
      fc.property(scenarioArb, ({ state, input, now, counter }) => {
        const productId = state.activeProductId as string;
        const before = JSON.stringify(state);

        const { state: next, result } = createTestCase(state, productId, input, new Date(now), {
          counter,
          now,
        });

        expect(result.ok).toBe(true);
        if (!result.ok) return;

        const read = testCasesForProduct(next, productId).filter((tc) => tc.id === result.value.id);
        expect(read).toHaveLength(1);
        const created = read[0];

        // Submitted values, normalized as the form does: trimmed text, blank steps dropped.
        expect(created.title).toBe(input.title.trim());
        expect(created.steps).toEqual(
          input.steps.map((s) => s.trim()).filter((s) => s.length > 0),
        );
        expect(created.expectedResult).toBe(input.expectedResult.trim());
        expect(created.requirementId).toBe(input.requirementId);
        expect(created.productId).toBe(productId);
        expect(created).toEqual(result.value);

        // The new id was not already in use, and the input state was not mutated.
        expect(state.testCases.some((tc) => tc.id === created.id)).toBe(false);
        expect(JSON.stringify(state)).toBe(before);
      }),
      { numRuns: 200 },
    );
  });
});
