// Phase 11 task 14.1 (Requirement 10.3, 10.6): membuang referensi lampiran dari baris Screen Capture.
import fc from 'fast-check';
import { buildConfluenceStorageBody, escapeXml, expandBody } from '../confluenceBody';
import type { AttachmentPlanItem } from '../confluenceBody';
import { applyTcUpdates, removeAttachmentRefs } from '../confluenceTcUpdate';
import type { ScenarioTestCase } from '../../types/scenario';

const LABELS = ['Android', 'iOS', 'Huawei'] as const;

function tc(n: number): ScenarioTestCase {
  return {
    id: `tc${n}`,
    projectId: 'P',
    functionName: 'Login',
    name: `Skenario ${n}`,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: n,
  };
}

function skeleton(count = 3): string {
  const tcs = Array.from({ length: count }, (_, i) => tc(i + 1));
  return buildConfluenceStorageBody({
    run: { results: tcs.map((t) => ({ scenarioTestCaseId: t.id, result: null, evidence: [] })) },
    testCases: tcs,
    deviceLabels: LABELS,
  });
}

function item(no: number, device: string, filename: string, kind: 'image' | 'video' = 'image'): AttachmentPlanItem {
  return { testCaseNo: no, evidenceId: filename, uri: 'file:///x', device, kind, filename, contentType: 'image/jpeg' };
}

function add(body: string, position: number, items: AttachmentPlanItem[]): string {
  return applyTcUpdates(body, [{ position, result: null, attachments: items }]);
}

/** Sel Screen Capture (device) pada section TC `position`. */
function captureCell(body: string, position: number, device: string): string {
  const tables = body.split('<table>').slice(1);
  const table = tables[position - 1] ?? '';
  const start = `<tr><td><strong>Screen Capture (${device})</strong></td><td>`;
  const at = table.indexOf(start);
  if (at === -1) return '';
  const from = at + start.length;
  return table.slice(from, table.indexOf('</td></tr>', from));
}

const EMPTY_CELL = expandBody([]);

describe('removeAttachmentRefs', () => {
  it('membuang gambar yang cocok dan mengganti baris kosong dengan placeholder "-"', () => {
    const body = add(skeleton(), 2, [item(2, 'Android', 'TC02_Android_1_111.jpg')]);
    const next = removeAttachmentRefs(body, [{ position: 2, filenames: ['TC02_Android_1_111.jpg'] }]);
    expect(next).not.toContain('TC02_Android_1_111.jpg');
    expect(captureCell(next, 2, 'Android')).toBe(EMPTY_CELL);
  });

  it('membuang tautan video (ac:link) dan makro multimedia', () => {
    const body = add(skeleton(1), 1, [item(1, 'iOS', 'TC01_iOS_1_111.mp4', 'video')]);
    expect(body).toContain('<ac:link>');
    expect(captureCell(removeAttachmentRefs(body, [{ position: 1, filenames: ['TC01_iOS_1_111.mp4'] }]), 1, 'iOS')).toBe(
      EMPTY_CELL,
    );

    const macro =
      '<ac:structured-macro ac:name="multimedia" ac:schema-version="1"><ac:parameter ac:name="name"><ri:attachment ri:filename="TC01_iOS_2_111.mov"/></ac:parameter></ac:structured-macro>';
    const withMacro = body.replace('</p></ac:rich-text-body>', ` ${macro}</p></ac:rich-text-body>`);
    const next = removeAttachmentRefs(withMacro, [{ position: 1, filenames: ['TC01_iOS_2_111.mov'] }]);
    expect(next).toBe(body);
  });

  it('lampiran lain di baris yang sama tetap ada dan bentuknya sama dengan menambah sisanya saja', () => {
    const a = item(1, 'Android', 'TC01_Android_1_111.jpg');
    const b = item(1, 'Android', 'TC01_Android_2_111.jpg');
    const c = item(1, 'Android', 'TC01_Android_1_222.jpg');
    const body = add(skeleton(1), 1, [a, b, c]);
    for (const [gone, kept] of [
      [[b], [a, c]],
      [[a], [b, c]],
      [[c], [a, b]],
      [[a, c], [b]],
    ] as const) {
      const next = removeAttachmentRefs(body, [{ position: 1, filenames: gone.map((g) => g.filename) }]);
      expect(next).toBe(add(skeleton(1), 1, [...kept]));
    }
  });

  it('hanya section di position yang disentuh; nama sama di section lain tidak ikut terhapus', () => {
    const same = 'TC01_Android_1_111.jpg';
    const body = add(add(skeleton(), 1, [item(1, 'Android', same)]), 2, [item(2, 'Android', same)]);
    const next = removeAttachmentRefs(body, [{ position: 1, filenames: [same] }]);
    expect(captureCell(next, 1, 'Android')).toBe(EMPTY_CELL);
    expect(captureCell(next, 2, 'Android')).toBe(captureCell(body, 2, 'Android'));
    expect(next.split('<table>')[3]).toBe(body.split('<table>')[3]);
  });

  it('nama harus cocok persis: awalan, ekstensi lain, atau PN lain tidak terhapus', () => {
    const body = add(skeleton(1), 1, [item(1, 'Android', 'TC01_Android_1_111.jpg'), item(1, 'Android', 'TC01_Android_1_1112.jpg')]);
    const next = removeAttachmentRefs(body, [
      { position: 1, filenames: ['TC01_Android_1_11.jpg', 'TC01_Android_1_111.png', 'TC01_Android_1_111'] },
    ]);
    expect(next).toBe(body);
    const removed = removeAttachmentRefs(body, [{ position: 1, filenames: ['TC01_Android_1_111.jpg'] }]);
    expect(removed).toContain('TC01_Android_1_1112.jpg');
    expect(removed).not.toContain('"TC01_Android_1_111.jpg"');
  });

  it('tahan nama berkas yang di-escape XML', () => {
    const name = 'TC01_A&B"<x>_1.jpg';
    const body = add(skeleton(1), 1, [item(1, 'Android', name), item(1, 'Android', 'TC01_Android_2.jpg')]);
    expect(body).toContain('A&amp;B&quot;&lt;x&gt;');
    const next = removeAttachmentRefs(body, [{ position: 1, filenames: [name] }]);
    expect(next).not.toContain('A&amp;B');
    expect(next).toBe(add(skeleton(1), 1, [item(1, 'Android', 'TC01_Android_2.jpg')]));
  });

  it('tanpa perubahan mengembalikan string yang sama', () => {
    const body = add(skeleton(), 1, [item(1, 'Android', 'TC01_Android_1.jpg')]);
    expect(removeAttachmentRefs(body, [])).toBe(body);
    expect(removeAttachmentRefs(body, [{ position: 1, filenames: [] }])).toBe(body);
    expect(removeAttachmentRefs(body, [{ position: 1, filenames: ['tidak-ada.jpg'] }])).toBe(body);
    expect(removeAttachmentRefs(body, [{ position: 9, filenames: ['TC01_Android_1.jpg'] }])).toBe(body);
    expect(removeAttachmentRefs(skeleton(), [{ position: 1, filenames: ['a.jpg'] }])).toBe(skeleton());
  });

  it('tidak mengubah masukan dan menggabungkan beberapa removal pada position yang sama', () => {
    const body = add(skeleton(1), 1, [item(1, 'Android', 'a.jpg'), item(1, 'Android', 'b.jpg')]);
    const filenames = ['a.jpg'];
    const removals = [{ position: 1, filenames }, { position: 1, filenames: ['b.jpg'] }];
    const snapshot = JSON.stringify(removals);
    const next = removeAttachmentRefs(body, removals);
    expect(JSON.stringify(removals)).toBe(snapshot);
    expect(captureCell(next, 1, 'Android')).toBe(EMPTY_CELL);
  });

  it('teks dan baris lain di section tidak berubah (Result, Steps, device lain)', () => {
    const body = add(add(skeleton(1), 1, [item(1, 'Android', 'a.jpg')]), 1, [item(1, 'iOS', 'i.jpg')]);
    const next = removeAttachmentRefs(body, [{ position: 1, filenames: ['a.jpg'] }]);
    expect(captureCell(next, 1, 'iOS')).toBe(captureCell(body, 1, 'iOS'));
    expect(next.replace(captureCell(next, 1, 'Android'), captureCell(body, 1, 'Android'))).toBe(body);
  });
});

describe('Phase 11 task 14.1: tambah lalu hapus lampiran (properti)', () => {
  const nameArb = fc
    .array(fc.constantFrom(...'abcXYZ019_-& <>"\''.split('')), { minLength: 1, maxLength: 12 })
    .map((chars) => chars.join(''));
  const ref = (filename: string) => `ri:filename="${escapeXml(filename)}"`;
  const itemsArb = fc
    .uniqueArray(nameArb, { minLength: 1, maxLength: 6 })
    .chain((names) =>
      fc.tuple(
        fc.constant(names),
        fc.array(fc.constantFrom('Android', 'iOS', 'Huawei'), { minLength: names.length, maxLength: names.length }),
        fc.array(fc.constantFrom<'image' | 'video'>('image', 'video'), { minLength: names.length, maxLength: names.length }),
      ),
    );

  it('**Validates: Requirements 10.3, 10.6** membuang semua lampiran yang ditambahkan mengembalikan baris Screen Capture ke placeholder', () => {
    fc.assert(
      fc.property(itemsArb, fc.integer({ min: 1, max: 3 }), ([names, devices, kinds], position) => {
        const items = names.map((n, i) => item(position, devices[i], `${n}.jpg`, kinds[i]));
        const added = add(skeleton(), position, items);
        const next = removeAttachmentRefs(added, [{ position, filenames: items.map((i) => i.filename) }]);
        for (const device of new Set(devices)) expect(captureCell(next, position, device)).toBe(EMPTY_CELL);
        for (const i of items) expect(next).not.toContain(ref(i.filename));
        // Section lain tidak berubah.
        const other = (position % 3) + 1;
        expect(next.split('<table>')[other]).toBe(skeleton().split('<table>')[other]);
      }),
      { numRuns: 100 },
    );
  });

  it('**Validates: Requirements 10.3, 10.6** lampiran lain tidak ikut terhapus: hasilnya sama dengan menambah sisanya saja', () => {
    fc.assert(
      fc.property(
        itemsArb,
        fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
        ([names, devices, kinds], flags) => {
          const items = names.map((n, i) => item(2, devices[i], `${n}.jpg`, kinds[i]));
          const removeSet = items.filter((_, i) => flags[i]);
          const keepSet = items.filter((_, i) => !flags[i]);
          const added = add(skeleton(), 2, items);
          const next = removeAttachmentRefs(added, [{ position: 2, filenames: removeSet.map((i) => i.filename) }]);
          for (const k of keepSet) expect(next).toContain(ref(k.filename));
          // Baris device yang masih punya lampiran sama dengan hasil menambah sisanya saja.
          const expected = add(skeleton(), 2, keepSet);
          for (const device of new Set(keepSet.map((k) => k.device))) {
            expect(captureCell(next, 2, device)).toBe(captureCell(expected, 2, device));
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
