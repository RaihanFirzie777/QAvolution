import fc from 'fast-check';
import { DEVICE_LABELS } from '../../constants/config';
import { EVIDENCE_DEVICES, appendEvidence, evidenceRowsOf } from '../evidenceDevices';
import type { EvidenceRow } from '../evidenceDevices';
import type { EvidenceItem } from '../../types/scenario';

// Phase 9 task 52.1: Requirement 32.3, 33.2, 33.3, 34.1, 34.2

const NUM_RUNS = 100;
const [ANDROID, IOS, HUAWEI] = DEVICE_LABELS;

function item(id: string, device: string): EvidenceItem {
  return {
    id,
    testCaseId: 'tc1',
    type: 'image',
    uri: `evidence/${id}.jpg`,
    device,
    capturedAt: '2025-01-01T00:00:00.000Z',
  };
}

describe('EVIDENCE_DEVICES', () => {
  it('sama dengan DEVICE_LABELS: tepat tiga device dengan urutan Android, iOS, Huawei', () => {
    expect(EVIDENCE_DEVICES).toEqual(['Android', 'iOS', 'Huawei']);
    expect(EVIDENCE_DEVICES).toEqual(DEVICE_LABELS);
  });
});

describe('appendEvidence', () => {
  it('tiga capture Android berurutan masuk ke satu baris dengan urutan penambahan', () => {
    let rows: EvidenceRow[] = [];
    rows = appendEvidence(rows, ANDROID, item('a1', ANDROID));
    rows = appendEvidence(rows, ANDROID, item('a2', ANDROID));
    rows = appendEvidence(rows, ANDROID, item('a3', ANDROID));

    expect(rows).toHaveLength(1);
    expect(rows[0].device).toBe('Android');
    expect(rows[0].items.map((i) => i.id)).toEqual(['a1', 'a2', 'a3']);
  });

  it('device berbeda membuat baris terpisah', () => {
    let rows: EvidenceRow[] = [];
    rows = appendEvidence(rows, ANDROID, item('a1', ANDROID));
    rows = appendEvidence(rows, IOS, item('i1', IOS));
    rows = appendEvidence(rows, ANDROID, item('a2', ANDROID));

    expect(rows.map((r) => r.device)).toEqual(['Android', 'iOS']);
    expect(rows[0].items.map((i) => i.id)).toEqual(['a1', 'a2']);
    expect(rows[1].items.map((i) => i.id)).toEqual(['i1']);
  });

  it('tidak mengubah baris dan item yang diterima', () => {
    const before: EvidenceRow[] = [{ device: IOS, items: [item('i1', IOS)] }];
    const snapshot = JSON.stringify(before);
    const next = appendEvidence(before, IOS, item('i2', IOS));

    expect(JSON.stringify(before)).toBe(snapshot);
    expect(next).not.toBe(before);
    expect(next[0].items.map((i) => i.id)).toEqual(['i1', 'i2']);
  });
});

describe('evidenceRowsOf', () => {
  it('mengelompokkan per device mengikuti urutan EVIDENCE_DEVICES dan urutan item di dalam baris', () => {
    const list = [
      item('h1', HUAWEI),
      item('a1', ANDROID),
      item('i1', IOS),
      item('a2', ANDROID),
    ];
    const rows = evidenceRowsOf(list);

    expect(rows.map((r) => r.device)).toEqual(['Android', 'iOS', 'Huawei']);
    expect(rows[0].items.map((i) => i.id)).toEqual(['a1', 'a2']);
    expect(rows[1].items.map((i) => i.id)).toEqual(['i1']);
    expect(rows[2].items.map((i) => i.id)).toEqual(['h1']);
  });

  it('label huruf kecil bukan device tetap dan muncul sesudah device tetap', () => {
    const rows = evidenceRowsOf([item('x1', 'android'), item('h1', HUAWEI)]);

    expect(rows.map((r) => r.device)).toEqual(['Huawei', 'android']);
  });

  it('daftar kosong menghasilkan tanpa baris', () => {
    expect(evidenceRowsOf([])).toEqual([]);
  });
});

describe('Property: setiap device paling banyak satu baris', () => {
  // Device dari konstanta dan label di luar konstanta, supaya kasus campuran ikut teruji.
  const deviceArb = fc.oneof(fc.constantFrom(...DEVICE_LABELS), fc.constantFrom('Fold', 'Tablet', 'android'));
  const deviceSeqArb = fc.array(deviceArb, { maxLength: 30 });

  it('appendEvidence berurutan tidak pernah menghasilkan dua baris untuk device sama', () => {
    fc.assert(
      fc.property(deviceSeqArb, (devices) => {
        let rows: EvidenceRow[] = [];
        devices.forEach((device, index) => {
          rows = appendEvidence(rows, device, item(`e${index}`, device));
        });

        const names = rows.map((r) => r.device);
        expect(new Set(names).size).toBe(names.length);
        const total = rows.reduce((sum, r) => sum + r.items.length, 0);
        expect(total).toBe(devices.length);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('evidenceRowsOf tidak pernah menghasilkan dua baris untuk device sama', () => {
    fc.assert(
      fc.property(deviceSeqArb, (devices) => {
        const rows = evidenceRowsOf(devices.map((device, index) => item(`e${index}`, device)));
        const names = rows.map((r) => r.device);
        expect(new Set(names).size).toBe(names.length);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
