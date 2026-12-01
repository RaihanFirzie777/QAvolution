// Unit tests for the pure store mutations (Req 2.2, 7.5, 7.6, 8.3, 8.4).

import {
  VALIDATION_MESSAGES,
  createTestCase,
  recordEvidence,
  setActiveProduct,
} from '../mutations';
import { createSeedData } from '../seed';
import type { AppState, TestCaseInput } from '../../types/workspace';

const NOW = new Date('2026-03-10T09:30:00.000Z');
const SEED = { counter: 1, now: NOW.getTime() };

function freshState(): AppState {
  return createSeedData(new Date('2026-03-10T08:00:00.000Z'));
}

const VALID_INPUT: TestCaseInput = {
  requirementId: 'REQ-BRIMO-003',
  title: '  Bayar QRIS dengan saldo cukup  ',
  steps: ['  Buka menu QRIS ', '   ', 'Pindai kode merchant'],
  expectedResult: ' Pembayaran berhasil ',
};

describe('createTestCase', () => {
  it('adds the Test_Case and a "Test case dibuat" Activity for the active product (Req 7.6)', () => {
    const state = freshState();
    const { state: next, result } = createTestCase(state, 'brimo', VALID_INPUT, NOW, SEED);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const tc = result.value;
    expect(tc.productId).toBe('brimo');
    expect(tc.requirementId).toBe('REQ-BRIMO-003');
    expect(tc.title).toBe('Bayar QRIS dengan saldo cukup');
    expect(tc.steps).toEqual(['Buka menu QRIS', 'Pindai kode merchant']);
    expect(tc.expectedResult).toBe('Pembayaran berhasil');
    expect(tc.createdAt).toBe(NOW.toISOString());

    expect(next.testCases).toHaveLength(state.testCases.length + 1);
    expect(next.testCases).toContainEqual(tc);

    expect(next.activities).toHaveLength(state.activities.length + 1);
    const added = next.activities.filter((a) => !state.activities.some((b) => b.id === a.id));
    expect(added).toHaveLength(1);
    expect(added[0].type).toBe('Test case dibuat');
    expect(added[0].productId).toBe('brimo');
    expect(added[0].archived).toBe(false);
    expect(added[0].createdAt).toBe(NOW.toISOString());
    expect(added[0].id).not.toBe(tc.id);
  });

  it('does not mutate the input state', () => {
    const state = freshState();
    const snapshot = JSON.parse(JSON.stringify(state));
    createTestCase(state, 'brimo', VALID_INPUT, NOW, SEED);
    expect(state).toEqual(snapshot);
  });

  it('returns one Indonesian message per invalid field and the unchanged state (Req 7.5)', () => {
    const state = freshState();
    const { state: next, result } = createTestCase(
      state,
      'brimo',
      { requirementId: '', title: '   ', steps: ['', '  '], expectedResult: '' },
      NOW,
      SEED,
    );

    expect(next).toBe(state);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual({
      requirementId: VALIDATION_MESSAGES.requirementMissing,
      title: VALIDATION_MESSAGES.titleBlank,
      steps: VALIDATION_MESSAGES.stepsBlank,
      expectedResult: VALIDATION_MESSAGES.expectedResultBlank,
    });
  });

  it.each([
    ['title', { title: ' ' }, VALIDATION_MESSAGES.titleBlank],
    ['steps', { steps: [] as string[] }, VALIDATION_MESSAGES.stepsBlank],
    ['expectedResult', { expectedResult: '\t' }, VALIDATION_MESSAGES.expectedResultBlank],
    ['requirementId', { requirementId: '  ' }, VALIDATION_MESSAGES.requirementMissing],
  ])('reports only the invalid field %s', (field, override, message) => {
    const state = freshState();
    const { state: next, result } = createTestCase(
      state,
      'brimo',
      { ...VALID_INPUT, ...override },
      NOW,
      SEED,
    );
    expect(next).toBe(state);
    expect(result).toEqual({ ok: false, errors: { [field]: message } });
  });

  it('rejects a Requirement of another product and an unknown Requirement', () => {
    const state = freshState();
    for (const requirementId of ['REQ-QITA-001', 'REQ-TIDAK-ADA']) {
      const { state: next, result } = createTestCase(
        state,
        'brimo',
        { ...VALID_INPUT, requirementId },
        NOW,
        SEED,
      );
      expect(next).toBe(state);
      expect(result).toEqual({
        ok: false,
        errors: { requirementId: VALIDATION_MESSAGES.requirementNotFound },
      });
    }
  });

  it('uses only Indonesian messages', () => {
    expect(VALIDATION_MESSAGES.titleBlank).toBe('Judul wajib diisi');
    expect(VALIDATION_MESSAGES.stepsBlank).toBe('Isi minimal satu langkah');
    expect(VALIDATION_MESSAGES.expectedResultBlank).toBe('Hasil yang diharapkan wajib diisi');
    expect(VALIDATION_MESSAGES.requirementMissing).toBe('Pilih requirement terlebih dahulu');
  });
});

describe('recordEvidence', () => {
  it('adds Evidence and an "Evidence dicatat" Activity with the Test_Case product (Req 8.4)', () => {
    const state = freshState();
    const { state: next, result } = recordEvidence(
      state,
      'TC-QITA-001',
      { status: 'Fail', note: 'OTP terlambat diterima' },
      NOW,
      SEED,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ev = result.value;
    expect(ev.productId).toBe('qita');
    expect(ev.testCaseId).toBe('TC-QITA-001');
    expect(ev.status).toBe('Fail');
    expect(ev.note).toBe('OTP terlambat diterima');
    expect(ev.createdAt).toBe(NOW.toISOString());
    expect(next.evidence).toHaveLength(state.evidence.length + 1);
    expect(next.evidence).toContainEqual(ev);

    const added = next.activities.filter((a) => !state.activities.some((b) => b.id === a.id));
    expect(added).toHaveLength(1);
    expect(added[0].type).toBe('Evidence dicatat');
    expect(added[0].productId).toBe('qita');
    expect(added[0].archived).toBe(false);
  });

  it('returns "Pilih status hasil" and the unchanged state when the status is null (Req 8.3)', () => {
    const state = freshState();
    const { state: next, result } = recordEvidence(
      state,
      'TC-BRIMO-001',
      { status: null, note: 'catatan' },
      NOW,
      SEED,
    );
    expect(next).toBe(state);
    expect(result).toEqual({ ok: false, errors: { status: 'Pilih status hasil' } });
  });
});

describe('setActiveProduct', () => {
  it('sets the Active_Product to the given id (Req 2.2)', () => {
    const state = freshState();
    const next = setActiveProduct(state, 'qita');
    expect(next.activeProductId).toBe('qita');
    expect(state.activeProductId).toBeNull();
    expect({ ...next, activeProductId: null }).toEqual(state);
  });

  it('clears the Active_Product with null', () => {
    const state = setActiveProduct(freshState(), 'brimo');
    const next = setActiveProduct(state, null);
    expect(next.activeProductId).toBeNull();
    expect(next.testCases).toBe(state.testCases);
  });
});
