// src/store/__tests__/sentFilenames.test.ts
// Phase 11 task 17.1: nama berkas evidence terkirim disimpan (project.sentFilenames) agar penghapusan evidence di
// depan tidak menggeser nama evidence terkirim di belakangnya, dan evidence baru tidak memakai nama yang ada di halaman.
// Validates: Requirements 10.8, 6.3
import * as fc from 'fast-check';

import type { PublishDeps, ScEvidenceDeleteInput } from '../../services/confluencePublish';
import type { TcSendOutcome } from '../../services/confluencePublish';
import { createEmptyState, deserialize, sanitizeProjectSharing, serialize } from '../../services/workspaceStorage';
import type { EvidenceItem, Project, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import {
  attachmentPlan,
  buildConfluenceStorageBody,
  evidenceFilename,
  existingNamesOf,
} from '../../utils/confluenceBody';
import { deleteScEvidenceForProject, evidenceDeletionPlan, removeSentEvidenceIds } from '../evidenceDeletion';
import { recordTcSendDraft } from '../scenario';

const PN = '9018-7245';
const PAGE = { pageId: 'P-9', pageUrl: 'https://confluence.example.com/pages/viewpage.action?pageId=9' };

const name = (n: number, device = 'Android', ext = 'jpg') => evidenceFilename(1, device, n, ext, PN);

function ev(id: string, device = 'Android'): EvidenceItem {
  return {
    id,
    testCaseId: 'tc1',
    type: 'image',
    uri: `file:///d/evidence/${id}.jpg`,
    device,
    capturedAt: '2025-01-01T00:00:00Z',
  };
}

function tc(n: number): ScenarioTestCase {
  return {
    id: `tc${n}`,
    projectId: 'P1',
    functionName: 'Login',
    name: `Skenario ${n}`,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: n,
  };
}

function stateWith(over: Partial<Project> = {}): AppState {
  const project: Project = {
    id: 'P1',
    title: 'Proyek',
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Approved',
    createdAt: '2025-03-04T05:06:07.000Z',
    scPage: PAGE,
    ...over,
  };
  return { ...createEmptyState(), projects: [project], scenarioTestCases: [tc(1), tc(2)] };
}

const projectOf = (s: AppState) => s.projects[0];

function withDraft(s: AppState, evidence: EvidenceItem[]): AppState {
  const draftResults: RunTestCaseResult[] = [{ scenarioTestCaseId: 'tc1', result: 'Pass', evidence }];
  return { ...s, projects: s.projects.map((p) => ({ ...p, draftResults })) };
}

const draftEvidence = (s: AppState): EvidenceItem[] => projectOf(s).draftResults?.[0]?.evidence ?? [];
const resultsOf = (s: AppState): RunTestCaseResult[] => [
  { scenarioTestCaseId: 'tc1', result: 'Pass', evidence: draftEvidence(s) },
];
const sentOk: TcSendOutcome = {
  ok: true,
  pageId: 'P-9',
  items: [{ testCaseNo: 1, status: 'sent', failures: [] }],
};

describe('attachmentPlan dengan existing', () => {
  const results = (ids: string[]): RunTestCaseResult[] => [
    { scenarioTestCaseId: 'tc1', result: null, evidence: ids.map((id) => ev(id)) },
  ];
  const names = (r: RunTestCaseResult[], existing?: Record<string, string>) =>
    attachmentPlan({ results: r }, PN, existing).map((p) => p.filename);

  it('tanpa existing: nama lama persis (indeks = posisi di TC)', () => {
    expect(names(results(['A', 'B', 'C']))).toEqual([name(1), name(2), name(3)]);
  });

  it('nama tersimpan dipakai; evidence baru memakai indeks bebas terkecil yang belum dipakai', () => {
    // E-B terkirim sebagai _2, evidence di depannya sudah dihapus. Evidence baru N1 mengambil _1, N2 mengambil _3.
    const existing = { B: name(2) };
    expect(names(results(['B', 'N1', 'N2']), existing)).toEqual([name(2), name(1), name(3)]);
    expect(names(results(['N1', 'B', 'N2']), existing)).toEqual([name(1), name(2), name(3)]);
  });

  it('indeks dihitung per device dan per TC; nama lain di existing ikut dihitung', () => {
    const existing = { B: name(1, 'iOS'), Z: evidenceFilename(2, 'Android', 1, 'jpg', PN) };
    const r: RunTestCaseResult[] = [
      { scenarioTestCaseId: 'tc1', result: null, evidence: [ev('B', 'iOS'), ev('N1', 'iOS'), ev('N2', 'Android')] },
      { scenarioTestCaseId: 'tc2', result: null, evidence: [ev('N3', 'Android')] },
    ];
    expect(names(r, existing)).toEqual([
      name(1, 'iOS'),
      name(2, 'iOS'),
      name(1, 'Android'),
      evidenceFilename(2, 'Android', 2, 'jpg', PN), // _1 di TC02 dipakai Z (orphan di halaman)
    ]);
  });

  it('indeks dibaca dari nama tanpa PN dan dengan PN numerik', () => {
    const a = attachmentPlan({ results: results(['B', 'N']) }, null, { B: 'TC01_Android_2.jpg' });
    expect(a.map((p) => p.filename)).toEqual(['TC01_Android_2.jpg', 'TC01_Android_1.jpg']);
    const b = attachmentPlan({ results: results(['B', 'N']) }, '12345', { B: 'TC01_Android_1_12345.jpg' });
    expect(b.map((p) => p.filename)).toEqual(['TC01_Android_1_12345.jpg', 'TC01_Android_2_12345.jpg']);
  });

  it('body halaman memakai nama yang sama dengan rencana unggah', () => {
    const r = results(['B', 'N']);
    const existing = { B: name(2) };
    const body = buildConfluenceStorageBody({
      run: { results: r },
      testCases: [tc(1)],
      deviceLabels: ['Android'],
      testerPn: PN,
      existingFilenames: existing,
    });
    for (const p of attachmentPlan({ results: r }, PN, existing)) {
      expect(body).toContain(`ri:filename="${p.filename}"`);
    }
  });
});

describe('existingNamesOf', () => {
  it('project tanpa sentFilenames: undefined (penamaan lama)', () => {
    expect(existingNamesOf(undefined, [], PN)).toBeUndefined();
    expect(existingNamesOf({ sentEvidenceIds: ['A'] }, [{ scenarioTestCaseId: 'tc1', result: null, evidence: [ev('A')] }], PN)).toBeUndefined();
  });

  it('evidence terkirim data lama tanpa nama tersimpan memakai nama turunan; yang tersimpan menang', () => {
    const r = resultsOf(withDraft(stateWith(), [ev('A'), ev('B'), ev('C')]));
    const out = existingNamesOf({ sentEvidenceIds: ['A', 'B'], sentFilenames: { B: name(7) } }, r, PN);
    expect(out).toEqual({ A: name(1), B: name(7) });
  });
});

describe('recordTcSendDraft mencatat sentFilenames', () => {
  it('mencatat nama yang terunggah; yang gagal tidak dicatat', () => {
    const s = withDraft(stateWith(), [ev('A'), ev('B')]);
    const outcome: TcSendOutcome = {
      ok: true,
      pageId: 'P-9',
      items: [
        {
          testCaseNo: 1,
          status: 'partial',
          failures: [{ filename: name(2), kind: 'network', code: 'x' } as never],
        },
      ],
    };
    const next = recordTcSendDraft(s, 'P1', resultsOf(s), outcome, PN);
    expect(projectOf(next).sentEvidenceIds).toEqual(['A']);
    expect(projectOf(next).sentFilenames).toEqual({ A: name(1) });
  });

  it('pengiriman berikutnya: evidence baru tidak memakai nama yang masih ada di halaman', () => {
    let s = withDraft(stateWith(), [ev('A'), ev('B')]);
    s = recordTcSendDraft(s, 'P1', resultsOf(s), sentOk, PN);
    expect(projectOf(s).sentFilenames).toEqual({ A: name(1), B: name(2) });
    // A dihapus (di halaman dan lokal), lalu evidence N ditambah.
    s = removeSentEvidenceIds(s, 'P1', ['A']);
    s = withDraft(s, [ev('B'), ev('N')]);
    const next = recordTcSendDraft(s, 'P1', resultsOf(s), sentOk, PN);
    expect(projectOf(next).sentFilenames).toEqual({ B: name(2), N: name(1) });
    expect(projectOf(next).sentEvidenceIds).toEqual(['B', 'N']);
  });

  it('project lama (sentEvidenceIds tanpa sentFilenames, evidence baru): nama turunan seperti sebelumnya', () => {
    let s = stateWith({ sentEvidenceIds: ['A'] });
    s = withDraft(s, [ev('A'), ev('B')]);
    const next = recordTcSendDraft(s, 'P1', resultsOf(s), sentOk, PN);
    // A (lama) tidak dicatat ulang; B memakai nama posisi seperti dulu.
    expect(projectOf(next).sentFilenames).toEqual({ B: name(2) });
  });
});

describe('deleteScEvidenceForProject dengan nama tersimpan', () => {
  const publishDeps = {} as PublishDeps;

  function fixture() {
    const s = withDraft(
      stateWith({ sentEvidenceIds: ['E-1', 'E-2'], sentFilenames: { 'E-1': name(1), 'E-2': name(2) } }),
      [ev('E-1'), ev('E-2')],
    );
    return s;
  }

  async function del(getState: () => AppState, setState: (s: AppState) => void, id: string, page: Set<string>) {
    const calls: ScEvidenceDeleteInput[] = [];
    const out = await deleteScEvidenceForProject('P1', { tcId: 'tc1', evidenceIds: [id] }, PN, {
      getState,
      publishDeps,
      onDeleted: (ids) => {
        const cleaned = removeSentEvidenceIds(getState(), 'P1', ids);
        setState(withDraft(cleaned, draftEvidence(cleaned).filter((e) => !ids.includes(e.id))));
      },
      remove: async (input) => {
        calls.push(input);
        return {
          ok: true,
          items: input.filenames.map((f) => {
            const found = page.delete(f);
            return { filename: f, status: found ? ('deleted' as const) : ('notFound' as const) };
          }),
        };
      },
    });
    return { out, calls };
  }

  it('hapus evidence di depan lalu yang di belakang: lampiran yang benar, tanpa notFound palsu', async () => {
    let state = fixture();
    const page = new Set([name(1), name(2)]);
    const first = await del(() => state, (s) => (state = s), 'E-1', page);
    expect(first.out).toMatchObject({ ok: true, filenames: [name(1)] });
    expect([...page]).toEqual([name(2)]);

    // Evidence E-2 kini di posisi 1 draft; nama turunan lama akan _1 (notFound). Nama tersimpan: _2.
    const second = await del(() => state, (s) => (state = s), 'E-2', page);
    expect(second.out).toMatchObject({ ok: true, filenames: [name(2)] });
    expect(second.calls[0].filenames).toEqual([name(2)]);
    expect(page.size).toBe(0);
    expect(projectOf(state).sentEvidenceIds).toEqual([]);
    expect(projectOf(state).sentFilenames).toEqual({});
  });

  it('evidence terkirim data lama tanpa nama tersimpan memakai nama turunan', () => {
    const s = withDraft(stateWith({ sentEvidenceIds: ['E-1', 'E-2'] }), [ev('E-1'), ev('E-2')]);
    const plan = evidenceDeletionPlan(s, 'P1', { tcId: 'tc1', evidenceIds: ['E-2'] }, PN);
    expect(plan).toMatchObject({ ok: true, filenames: [name(2)] });
  });

  it('evidence tersimpan memakai nama tersimpan walau posisi di draft bergeser', () => {
    const s = withDraft(fixture(), [ev('E-2')]);
    const plan = evidenceDeletionPlan(s, 'P1', { tcId: 'tc1', evidenceIds: ['E-2'] }, PN);
    expect(plan).toMatchObject({ ok: true, filenames: [name(2)] });
  });
});

describe('removeSentEvidenceIds membersihkan sentFilenames', () => {
  it('hanya id yang dihapus; objek kosong tetap ada; state sama bila tidak ada yang keluar', () => {
    const s = stateWith({ sentEvidenceIds: ['A', 'B'], sentFilenames: { A: name(1), B: name(2) } });
    const next = removeSentEvidenceIds(s, 'P1', ['A']);
    expect(projectOf(next).sentFilenames).toEqual({ B: name(2) });
    expect(projectOf(s).sentFilenames).toEqual({ A: name(1), B: name(2) });
    expect(projectOf(removeSentEvidenceIds(next, 'P1', ['B'])).sentFilenames).toEqual({});
    expect(removeSentEvidenceIds(s, 'P1', ['Z'])).toBe(s);
  });
});

describe('penyimpanan sentFilenames', () => {
  const base = () => stateWith({ sentEvidenceIds: ['A'], sentFilenames: { A: name(1) } });

  it('bertahan serialize lalu deserialize, dan STATE_VERSION tetap 2', () => {
    const s = base();
    expect(deserialize(serialize(s))).toEqual(s);
    expect(s.version).toBe(2);
  });

  it('state lama tanpa sentFilenames tetap dimuat', () => {
    const loaded = deserialize(serialize(stateWith())) as AppState;
    expect(loaded.projects[0].sentFilenames).toBeUndefined();
  });

  it('entri bukan string dibuang tanpa menolak state; bukan record dibuang seluruhnya', () => {
    const raw = JSON.parse(serialize(base()));
    raw.projects[0].sentFilenames = { A: name(1), B: 5, C: '', D: null };
    const loaded = deserialize(JSON.stringify(raw)) as AppState;
    expect(loaded.projects).toHaveLength(1);
    expect(loaded.projects[0].sentFilenames).toEqual({ A: name(1) });

    for (const bad of ['oops', 12, ['x'], null]) {
      raw.projects[0].sentFilenames = bad;
      const again = deserialize(JSON.stringify(raw)) as AppState;
      expect(again.projects).toHaveLength(1);
      expect(again.projects[0].sentFilenames).toBeUndefined();
    }
  });

  it('sanitizeProjectSharing mengembalikan state yang sama bila sentFilenames valid', () => {
    const s = base();
    expect(sanitizeProjectSharing(s)).toBe(s);
  });
});

// ---------- Properti: urutan acak tambah / kirim / hapus ----------

type Op =
  | { k: 'add'; device: 'Android' | 'iOS' }
  | { k: 'send' }
  | { k: 'delSent'; pick: number }
  | { k: 'delUnsent'; pick: number };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ k: fc.constant('add' as const), device: fc.constantFrom('Android', 'iOS') as fc.Arbitrary<'Android' | 'iOS'> }) },
  { weight: 3, arbitrary: fc.constant({ k: 'send' as const }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('delSent' as const), pick: fc.nat(30) }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('delUnsent' as const), pick: fc.nat(30) }) },
);

describe('properti: urutan acak tambah/kirim/hapus evidence', () => {
  it('tidak ada dua evidence aktif bernama sama; nama terkirim tidak berubah; tidak ada notFound palsu', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 30 }), (ops) => {
        let state = withDraft(stateWith(), []);
        const page = new Set<string>(); // lampiran yang ada di halaman
        const expected = new Map<string, string>(); // evidenceId terkirim -> nama saat dikirim
        let counter = 0;

        const check = () => {
          const results = resultsOf(state);
          const project = projectOf(state);
          const plan = attachmentPlan({ results }, PN, existingNamesOf(project, results, PN));
          const active = plan.map((p) => p.filename);
          expect(new Set(active).size).toBe(active.length);
          const sentSet = new Set(project.sentEvidenceIds ?? []);
          for (const p of plan) {
            if (sentSet.has(p.evidenceId)) expect(p.filename).toBe(expected.get(p.evidenceId));
            else expect(page.has(p.filename)).toBe(false);
          }
        };

        for (const op of ops) {
          const project = projectOf(state);
          const sent = new Set(project.sentEvidenceIds ?? []);
          const items = draftEvidence(state);
          if (op.k === 'add') {
            state = withDraft(state, [...items, ev(`E-${++counter}`, op.device)]);
          } else if (op.k === 'send') {
            const results = resultsOf(state);
            const unsent = items.filter((e) => !sent.has(e.id));
            if (unsent.length === 0) continue;
            const plan = attachmentPlan({ results }, PN, existingNamesOf(project, results, PN));
            const planned = plan.filter((p) => !sent.has(p.evidenceId));
            for (const p of planned) expect(page.has(p.filename)).toBe(false);
            state = recordTcSendDraft(state, 'P1', results, sentOk, PN);
            for (const p of planned) {
              page.add(p.filename);
              expected.set(p.evidenceId, p.filename);
              expect(projectOf(state).sentFilenames?.[p.evidenceId]).toBe(p.filename);
            }
          } else if (op.k === 'delSent') {
            const ids = items.filter((e) => sent.has(e.id)).map((e) => e.id);
            if (ids.length === 0) continue;
            const id = ids[op.pick % ids.length];
            const plan = evidenceDeletionPlan(state, 'P1', { tcId: 'tc1', evidenceIds: [id] }, PN);
            if (!plan.ok) throw new Error(plan.message);
            expect(plan.filenames).toEqual([expected.get(id)]);
            expect(page.delete(plan.filenames[0])).toBe(true); // lampiran ada: bukan notFound palsu
            const cleaned = removeSentEvidenceIds(state, 'P1', [id]);
            state = withDraft(cleaned, items.filter((e) => e.id !== id));
            expected.delete(id);
          } else {
            const ids = items.filter((e) => !sent.has(e.id));
            if (ids.length === 0) continue;
            const id = ids[op.pick % ids.length].id;
            state = withDraft(state, items.filter((e) => e.id !== id));
          }
          check();
        }
      }),
      { numRuns: 150 },
    );
  });
});
