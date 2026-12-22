// src/store/__tests__/defectActivity.test.ts
// Phase 10 task 45.1: aktivitas Defect Tracker di Recent History.
// **Validates: Requirements 44.1, 44.2, 44.3, 44.5, 44.6**

import * as fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import { translateMessage } from '../../i18n/messages';
import { createEmptyState, deserialize, serialize, STATE_VERSION } from '../../services/workspaceStorage';
import type { Activity, AppState } from '../../types/workspace';
import {
  bulkCreateActivityDescription,
  createActivityDescription,
  DEFECT_ACTIVITY_TYPES,
  recordDefectActivity,
  ticketActivityDescription,
  type DefectActivityType,
} from '../defectActivity';
import { quickHistory } from '../selectors';

const SEED = { counter: 0, now: Date.UTC(2025, 0, 1) };
const AT = new Date('2025-02-03T04:05:06.000Z');

function stateWith(activities: Activity[] = [], activeProductId: string | null = 'brimo'): AppState {
  return { ...createEmptyState(), activeProductId, activities };
}

const typeArb = fc.constantFrom<DefectActivityType>(...DEFECT_ACTIVITY_TYPES);
const textArb = fc.string({ minLength: 1, maxLength: 40 });
const existingArb: fc.Arbitrary<Activity[]> = fc.array(
  fc.record({
    id: fc.stringMatching(/^ACT-[a-z0-9]{1,8}$/),
    productId: fc.constantFrom('brimo', 'qita'),
    type: fc.constantFrom<Activity['type']>('Create scenario', 'Update status', 'Delete project'),
    description: textArb,
    createdAt: fc
      .integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2030, 0, 1) })
      .map((t) => new Date(t).toISOString()),
    archived: fc.boolean(),
  }),
  { maxLength: 8 },
);

describe('descriptions', () => {
  it('satu tiket memakai <KEY> · <judul>', () => {
    expect(ticketActivityDescription('BRIMO-12', 'Tombol tidak berfungsi')).toBe('BRIMO-12 · Tombol tidak berfungsi');
    expect(ticketActivityDescription('BRIMO-12', '  ')).toBe('BRIMO-12');
    expect(ticketActivityDescription('BRIMO-12', 'a\n b')).toBe('BRIMO-12 · a b');
  });

  it('lebih dari satu tiket memakai <n> tiket · <KEY Jira Task>', () => {
    expect(bulkCreateActivityDescription(3, 'BRIMO-1')).toBe('3 tiket · BRIMO-1');
    expect(bulkCreateActivityDescription(3, '')).toBe('3 tiket');
  });

  it('createActivityDescription memilih bentuk sesuai jumlah tiket dan null bila kosong', () => {
    expect(createActivityDescription([], 'BRIMO-1')).toBeNull();
    expect(createActivityDescription([{ key: 'BRIMO-2', summary: 'Judul' }], 'BRIMO-1')).toBe('BRIMO-2 · Judul');
    const two = [
      { key: 'BRIMO-2', summary: 'A' },
      { key: 'BRIMO-3', summary: 'B' },
    ];
    expect(createActivityDescription(two, 'BRIMO-1')).toBe('2 tiket · BRIMO-1');
  });

  it('deskripsi tampil benar lewat translateMessage (id apa adanya, en untuk bentuk massal)', () => {
    expect(translateMessage('BRIMO-12 · Tombol tidak berfungsi')).toBe('BRIMO-12 · Tombol tidak berfungsi');
    expect(translateMessage('3 tiket · BRIMO-1')).toBe('3 tickets · BRIMO-1');
    expect(translateMessage('1 tiket · BRIMO-1')).toBe('1 ticket · BRIMO-1');
  });

  it('tiga jenis baru punya label id dan en', () => {
    for (const type of DEFECT_ACTIVITY_TYPES) expect(translateMessage(type)).toBe(type);
  });
});

describe('recordDefectActivity', () => {
  it('menambah satu entri pada produk dengan jenis, deskripsi, dan waktu', () => {
    const next = recordDefectActivity(stateWith(), 'brimo', 'Create defect ticket', 'BRIMO-1 · Judul', AT, SEED);
    expect(next.activities).toHaveLength(1);
    expect(next.activities[0]).toMatchObject({
      productId: 'brimo',
      type: 'Create defect ticket',
      description: 'BRIMO-1 · Judul',
      createdAt: '2025-02-03T04:05:06.000Z',
      archived: false,
    });
  });

  it('tanpa produk aktif mengembalikan state masukan yang sama', () => {
    const state = stateWith([], null);
    expect(recordDefectActivity(state, null, 'Update defect ticket', 'X-1 · a', AT, SEED)).toBe(state);
    expect(recordDefectActivity(state, '', 'Update defect ticket', 'X-1 · a', AT, SEED)).toBe(state);
  });

  it('entri tampil di quickHistory produk itu, terbaru di atas', () => {
    let state = recordDefectActivity(stateWith(), 'brimo', 'Create defect ticket', 'A-1 · a', new Date('2025-01-01'), SEED);
    state = recordDefectActivity(state, 'brimo', 'Delete defect ticket', 'A-1 · a', new Date('2025-01-02'), SEED);
    expect(quickHistory(state, 'brimo').map((a) => a.type)).toEqual(['Delete defect ticket', 'Create defect ticket']);
    expect(quickHistory(state, 'qita')).toEqual([]);
  });

  it('state tersimpan dengan jenis baru dimuat kembali, STATE_VERSION tetap 2, entri lama tidak berubah', () => {
    expect(STATE_VERSION).toBe(2);
    const old: Activity = {
      id: 'ACT-old',
      productId: 'brimo',
      type: 'Project dibuat',
      description: 'Lama',
      createdAt: '2024-01-01T00:00:00.000Z',
      archived: false,
    };
    let state = stateWith([old]);
    for (const [i, type] of DEFECT_ACTIVITY_TYPES.entries()) {
      state = recordDefectActivity(state, 'brimo', type, `K-${i} · t`, AT, { counter: i, now: SEED.now });
    }
    const loaded = deserialize(serialize(state));
    expect(loaded).not.toBeNull();
    expect(loaded?.version).toBe(2);
    expect(loaded?.activities).toEqual(state.activities);
    expect(loaded?.activities[0]).toEqual(old);
  });

  it('property: entri bertambah satu, id unik, state masukan tidak berubah', () => {
    fc.assert(
      fc.property(existingArb, typeArb, textArb, fc.nat(50), (existing, type, desc, counter) => {
        const state = stateWith(existing);
        const snapshot = JSON.stringify(state);
        const next = recordDefectActivity(state, 'brimo', type, desc, AT, { counter, now: SEED.now });
        expect(JSON.stringify(state)).toBe(snapshot);
        expect(next.activities).toHaveLength(existing.length + 1);
        expect(next.activities.slice(0, existing.length)).toEqual(existing);
        const added = next.activities[existing.length];
        expect(added).toMatchObject({ productId: 'brimo', type, description: desc, archived: false });
        expect(new Set(next.activities.map((a) => a.id)).size).toBe(new Set(existing.map((a) => a.id)).size + 1);
      }),
      { numRuns: 100 },
    );
  });

  it('property: tanpa produk aktif state tidak berubah', () => {
    fc.assert(
      fc.property(existingArb, typeArb, textArb, (existing, type, desc) => {
        const state = stateWith(existing, null);
        expect(recordDefectActivity(state, null, type, desc, AT, SEED)).toBe(state);
      }),
      { numRuns: 50 },
    );
  });

  it('property: state dengan entri baru bisa disimpan dan dimuat kembali', () => {
    fc.assert(
      fc.property(existingArb, typeArb, textArb, (existing, type, desc) => {
        const next = recordDefectActivity(stateWith(existing), 'brimo', type, desc, AT, SEED);
        const loaded = deserialize(serialize(next));
        expect(loaded?.activities).toEqual(next.activities);
      }),
      { numRuns: 50 },
    );
  });
});

describe('StoreProvider.recordDefectActivity', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'StoreProvider.tsx'), 'utf8');

  it('memakai produk aktif, melewati bila null, satu commit', () => {
    const body = src.slice(src.indexOf('const recordDefectActivity = useCallback('));
    const block = body.slice(0, body.indexOf('const createTestCase'));
    expect(block).toContain('stateRef.current.activeProductId');
    expect(block).toContain('if (productId === null) return;');
    expect(block).toContain('if (loadingRef.current) return;');
    expect(block.match(/commit\(/g)).toHaveLength(1);
    expect(src).toContain('recordDefectActivity: (type: DefectActivityType, description: string) => void;');
  });
});
