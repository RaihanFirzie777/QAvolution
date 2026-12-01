// Unit tests for the Seed_Data (Requirement 11.1).
import { PRODUCT_APPS } from '../../constants/config';
import { createSeedData } from '../seed';

const NOW = new Date(2025, 0, 15, 10, 0); // fixed local time

describe('createSeedData', () => {
  const state = createSeedData(NOW);

  it.each(PRODUCT_APPS.map((p) => [p.id]))(
    'contains at least one record of each kind for product %s (Req 11.1)',
    (productId) => {
      expect(state.requirements.filter((r) => r.productId === productId).length).toBeGreaterThan(0);
      expect(state.testCases.filter((t) => t.productId === productId).length).toBeGreaterThan(0);
      expect(state.evidence.filter((e) => e.productId === productId).length).toBeGreaterThan(0);
      expect(state.activities.filter((a) => a.productId === productId).length).toBeGreaterThan(0);
    },
  );

  it('uses unique ids across all records', () => {
    const ids = [
      ...state.requirements.map((r) => r.id),
      ...state.testCases.map((t) => t.id),
      ...state.evidence.map((e) => e.id),
      ...state.activities.map((a) => a.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('links every Test_Case to an existing Requirement of the same product', () => {
    for (const tc of state.testCases) {
      const parent = state.requirements.find((r) => r.id === tc.requirementId);
      expect(parent).toBeDefined();
      expect(parent?.productId).toBe(tc.productId);
    }
  });

  it('links every Evidence to an existing Test_Case of the same product', () => {
    for (const ev of state.evidence) {
      const parent = state.testCases.find((t) => t.id === ev.testCaseId);
      expect(parent).toBeDefined();
      expect(parent?.productId).toBe(ev.productId);
    }
  });
});
