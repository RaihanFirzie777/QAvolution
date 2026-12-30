// Phase 11 Part 2 task 21.1 (Requirement 13.2, 13.3, 13.4): fungsi murni daftar collaborator dan pencocokan pengubah versi.
import * as fc from 'fast-check';

import type { Project, ProjectCollaborator } from '../../types/scenario';
import {
  attributeVersions,
  collaboratorRows,
  collaboratorSummary,
  formatCollabTime,
  historyKnown,
  mergeCachedEdits,
  normalizeIdentity,
  sanitizeCollaborators,
  sanitizeLastEditor,
  sanitizeOtherEdits,
  shouldRefreshCollaboratorsOnOpen,
  showCollaborators,
  withCreator,
} from '../collaborators';
import type { MemberLike, VersionLike } from '../collaborators';

const member = (pn: string, name: string, role: MemberLike['role'] = 'collaborator'): MemberLike => ({
  pn,
  name,
  role,
  joinedAt: '2025-03-04T05:06:07.000Z',
});

const version = (number: number, displayName: string | null, username: string | null, when = `2025-03-0${number}T01:00:00.000Z`): VersionLike => ({
  number,
  by: { displayName, username },
  when,
});

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

describe('normalizeIdentity', () => {
  it('mengabaikan huruf besar kecil, spasi, aksen, dan karakter lebar nol', () => {
    expect(normalizeIdentity('  José  Álvarez ')).toBe('josealvarez');
    expect(normalizeIdentity('BUDI\u200b Santoso')).toBe('budisantoso');
  });
  it('nilai bukan string menjadi kosong', () => {
    expect(normalizeIdentity(null)).toBe('');
    expect(normalizeIdentity(42)).toBe('');
  });
});

describe('attributeVersions', () => {
  const members = [member('11111111', 'Pembuat Satu', 'creator'), member('22222222', 'Ani Wijaya'), member('33333333', 'Budi')];

  it('mencocokkan nama tampilan dengan nama, dan username dengan PN atau nama', () => {
    const versions = [
      version(5, 'ani wijaya', 'x.ani'),
      version(4, null, '33333333'),
      version(3, 'Orang Asing', 'asing'),
      version(2, 'PEMBUAT  satu', null),
      version(1, null, 'budi'),
    ];
    const out = attributeVersions(members, versions);
    expect(out.members.map((m) => [m.pn, m.editCount, m.lastEditAt])).toEqual([
      ['11111111', 1, versions[3].when],
      ['22222222', 1, versions[0].when],
      ['33333333', 2, versions[1].when],
    ]);
    expect(out.others).toEqual({ editCount: 1, lastEditAt: versions[2].when });
    expect(out.total).toBe(5);
  });

  it('terakhir mengubah ditentukan nomor versi tertinggi, bukan urutan masukan', () => {
    const out = attributeVersions([member('1', 'Ani')], [version(1, 'Ani', null, 'lama'), version(3, 'Ani', null, 'baru'), version(2, 'Ani', null, 'tengah')]);
    expect(out.members[0]).toMatchObject({ editCount: 3, lastEditAt: 'baru' });
  });

  it('anggota tanpa perubahan: editCount 0 dan tanpa lastEditAt', () => {
    const out = attributeVersions(members, [version(1, 'Ani Wijaya', null)]);
    const budi = out.members.find((m) => m.pn === '33333333');
    expect(budi).toEqual({ pn: '33333333', name: 'Budi', role: 'collaborator', joinedAt: members[2].joinedAt, editCount: 0 });
    expect(out.others).toBeNull();
  });

  it('lastEditor: pengubah versi terbaru, dengan PN bila cocok; null bila tidak ada versi atau nama', () => {
    const out = attributeVersions(members, [version(2, 'Ani Wijaya', 'ani'), version(1, 'Lain', 'lain')]);
    expect(out.lastEditor).toMatchObject({ name: 'Ani Wijaya', username: 'ani', pn: '22222222', at: expect.any(String) });
    expect(attributeVersions(members, [version(1, 'Asing', 'asing')]).lastEditor).toMatchObject({ pn: null });
    expect(attributeVersions(members, []).lastEditor).toBeNull();
    expect(attributeVersions(members, [version(1, null, null)]).lastEditor).toBeNull();
  });

  it('PN dibandingkan tanpa nol di depan; nama kosong tidak pernah cocok', () => {
    const out = attributeVersions([member('00012345', ''), member('99', '')], [version(2, null, '12345'), version(1, '', '')]);
    expect(out.members[0].editCount).toBe(1);
    expect(out.members[1].editCount).toBe(0);
    expect(out.others?.editCount).toBe(1);
  });

  it('masukan kosong dan tidak ada anggota: semua pengubah menjadi "lainnya"', () => {
    expect(attributeVersions([], [])).toEqual({ members: [], others: null, lastEditor: null, total: 0 });
    expect(attributeVersions([], [version(1, 'A', null)]).others).toMatchObject({ editCount: 1 });
  });

  it('tidak mengubah masukan', () => {
    const ms = deepFreeze([...members]);
    const vs = deepFreeze([version(2, 'Ani Wijaya', null), version(1, 'Budi', null)]);
    expect(() => attributeVersions(ms, vs)).not.toThrow();
  });

  // **Validates: Requirements 13.3**
  describe('properti', () => {
    const names = ['Ani Wijaya', 'Budi Santoso', 'Citra', 'Dewi Lestari'];
    const memberArb = fc.integer({ min: 1, max: 4 }).chain((n) =>
      fc.constant(Array.from({ length: n }, (_, i) => member(`1000000${i}`, names[i]))),
    );
    const versionsArb = fc.array(
      fc.record({
        who: fc.constantFrom(...names, 'Orang Asing', 'Tamu'),
        asUsername: fc.boolean(),
        when: fc.constantFrom('2025-01-01T00:00:00.000Z', '2025-02-01T00:00:00.000Z', ''),
      }),
      { maxLength: 30 },
    );
    const toVersions = (rows: Array<{ who: string; asUsername: boolean; when: string }>): VersionLike[] =>
      rows.map((r, i) => ({ number: i + 1, by: r.asUsername ? { displayName: null, username: r.who } : { displayName: r.who, username: null }, when: r.when }));

    it('jumlah perubahan total tidak berubah: tiap versi dihitung tepat sekali', () => {
      fc.assert(
        fc.property(memberArb, versionsArb, (ms, rows) => {
          const vs = toVersions(rows);
          const out = attributeVersions(ms, vs);
          const sum = out.members.reduce((acc, m) => acc + (m.editCount ?? 0), 0) + (out.others?.editCount ?? 0);
          expect(sum).toBe(vs.length);
          expect(out.total).toBe(vs.length);
          expect(out.members.map((m) => m.pn)).toEqual(ms.map((m) => m.pn));
        }),
      );
    });

    it('tidak mengubah masukan dan deterministik', () => {
      fc.assert(
        fc.property(memberArb, versionsArb, (ms, rows) => {
          const vs = toVersions(rows);
          const msBefore = JSON.stringify(ms);
          const vsBefore = JSON.stringify(vs);
          const first = attributeVersions(deepFreeze(ms.map((m) => ({ ...m }))), deepFreeze(vs.map((v) => ({ ...v, by: { ...v.by } }))));
          expect(JSON.stringify(ms)).toBe(msBefore);
          expect(JSON.stringify(vs)).toBe(vsBefore);
          expect(attributeVersions(ms, vs)).toEqual(first);
        }),
      );
    });

    it('pencocokan toleran: variasi huruf, spasi, dan aksen pada nama tetap cocok dengan anggota yang sama', () => {
      const vary = (s: string, mode: number): string => {
        if (mode === 0) return s.toUpperCase();
        if (mode === 1) return `  ${s.toLowerCase()}  `;
        if (mode === 2) return s.replace(/ /g, '   ');
        return s.replace(/a/g, 'á').replace(/e/g, 'é');
      };
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }), (idx, mode) => {
          const ms = names.map((n, i) => member(`2000000${i}`, n));
          const out = attributeVersions(ms, [{ number: 1, by: { displayName: vary(names[idx], mode), username: null }, when: 'W' }]);
          expect(out.members[idx].editCount).toBe(1);
          expect(out.others).toBeNull();
        }),
      );
    });
  });
});

describe('mergeCachedEdits dan withCreator', () => {
  it('mempertahankan lastEditAt dan editCount menurut PN, tanpa mengubah masukan', () => {
    const previous = deepFreeze<ProjectCollaborator[]>([
      { pn: '1', name: 'Ani', role: 'collaborator', joinedAt: 'J', lastEditAt: 'T', editCount: 4 },
    ]);
    const out = mergeCachedEdits([member('1', 'Ani Baru'), member('2', 'Budi')], previous);
    expect(out).toEqual([
      { pn: '1', name: 'Ani Baru', role: 'collaborator', joinedAt: member('1', '').joinedAt, lastEditAt: 'T', editCount: 4 },
      { pn: '2', name: 'Budi', role: 'collaborator', joinedAt: member('2', '').joinedAt },
    ]);
  });

  it('withCreator menambahkan pembuat di depan bila belum ada dan memaksa perannya', () => {
    const list = withCreator([member('2', 'Budi')], { pn: '1', name: 'Pembuat' });
    expect(list.map((m) => [m.pn, m.role])).toEqual([['1', 'creator'], ['2', 'collaborator']]);
    const fixed = withCreator([member('1', 'Pembuat')], { pn: '1', name: 'Pembuat' });
    expect(fixed).toEqual([{ ...member('1', 'Pembuat'), role: 'creator' }]);
    expect(withCreator([member('2', 'B')], null)).toEqual([member('2', 'B')]);
  });
});

describe('sanitizeCollaborators', () => {
  it('membuang entri rusak dan PN ganda, mempertahankan yang valid', () => {
    const out = sanitizeCollaborators([
      { pn: ' 1 ', name: 'Ani', role: 'creator', joinedAt: 'J', lastEditAt: 'T', editCount: 2 },
      { pn: '1', name: 'Dobel', role: 'collaborator', joinedAt: 'J' },
      { pn: '', name: 'x', role: 'collaborator', joinedAt: 'J' },
      { pn: '3', name: 5, role: 'collaborator', joinedAt: 'J' },
      { pn: '4', name: 'Budi', role: 'admin', joinedAt: 'J' },
      { pn: '5', name: 'Citra', role: 'collaborator', joinedAt: 7 },
      null,
      'x',
      { pn: '6', name: 'Dewi', role: 'collaborator', joinedAt: '', lastEditAt: 3, editCount: -1 },
    ]);
    expect(out).toEqual([
      { pn: '1', name: 'Ani', role: 'creator', joinedAt: 'J', lastEditAt: 'T', editCount: 2 },
      { pn: '6', name: 'Dewi', role: 'collaborator', joinedAt: '' },
    ]);
  });

  it('bukan array: undefined', () => {
    for (const bad of [null, undefined, 'x', 3, {}]) expect(sanitizeCollaborators(bad)).toBeUndefined();
  });

  it('sanitasi pengubah terakhir dan "lainnya"', () => {
    expect(sanitizeLastEditor({ name: 'Ani', at: 'T' })).toEqual({ name: 'Ani', at: 'T' });
    expect(sanitizeLastEditor({ name: ' ', at: 'T' })).toBeUndefined();
    expect(sanitizeLastEditor({ name: 'Ani' })).toBeUndefined();
    expect(sanitizeOtherEdits({ editCount: 2, lastEditAt: 'T' })).toEqual({ editCount: 2, lastEditAt: 'T' });
    expect(sanitizeOtherEdits({ editCount: 0 })).toBeUndefined();
    expect(sanitizeOtherEdits({ editCount: 1.5 })).toBeUndefined();
    expect(sanitizeOtherEdits('x')).toBeUndefined();
  });

  it('idempoten: hasil sanitasi tidak berubah bila disanitasi lagi', () => {
    fc.assert(
      fc.property(fc.array(fc.anything(), { maxLength: 6 }), (raw) => {
        const once = sanitizeCollaborators(raw) as ProjectCollaborator[];
        expect(sanitizeCollaborators(once)).toEqual(once);
      }),
    );
  });
});

describe('tampilan: collaboratorRows dan collaboratorSummary', () => {
  const base = (over: Partial<Project> = {}): Pick<Project, 'scPage' | 'collaborators' | 'scLastEditor' | 'scOtherEdits'> => ({
    scPage: { pageId: '555', pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=555' },
    ...over,
  });
  const joined = '2025-03-04T05:06:07.000Z';

  it('hanya untuk project yang punya halaman SC', () => {
    expect(showCollaborators(base())).toBe(true);
    expect(showCollaborators({})).toBe(false);
    expect(showCollaborators({ scPage: { pageId: ' ', pageUrl: 'u' } })).toBe(false);
    expect(showCollaborators(null)).toBe(false);
    expect(collaboratorRows({})).toEqual([]);
    expect(collaboratorSummary({}).visible).toBe(false);
  });

  it('daftar kosong: tanpa baris, jumlah 0', () => {
    expect(collaboratorRows(base())).toEqual([]);
    expect(collaboratorSummary(base())).toEqual({ visible: true, count: 0, historyKnown: false, lastEditor: null });
  });

  it('Pembuat lebih dulu, lalu urutan cache; nama kosong memakai PN; waktu bergabung terformat', () => {
    const project = base({
      collaborators: [
        { pn: '2', name: 'Budi', role: 'collaborator', joinedAt: joined },
        { pn: '1', name: '', role: 'creator', joinedAt: '' },
      ],
    });
    const rows = collaboratorRows(project);
    expect(rows.map((r) => [r.pn, r.name, r.role])).toEqual([['1', '1', 'creator'], ['2', 'Budi', 'collaborator']]);
    expect(rows[0].joinedText).toBe('');
    expect(rows[1].joinedText).toBe(formatCollabTime(joined));
    expect(rows[1].joinedText).toMatch(/^\d{2} \w{3} \d{4} \d{2}:\d{2}$/);
    expect(collaboratorSummary(project).count).toBe(2);
  });

  it('keadaan perubahan: unknown tanpa riwayat, none untuk 0, edited dengan waktu dan jumlah', () => {
    const noHistory = collaboratorRows(base({ collaborators: [{ pn: '1', name: 'A', role: 'creator', joinedAt: joined }] }));
    expect(noHistory[0].editState).toBe('unknown');

    const withHistory = collaboratorRows(
      base({
        collaborators: [
          { pn: '1', name: 'A', role: 'creator', joinedAt: joined, editCount: 3, lastEditAt: joined },
          { pn: '2', name: 'B', role: 'collaborator', joinedAt: joined, editCount: 0 },
        ],
      }),
    );
    expect(withHistory[0]).toMatchObject({ editState: 'edited', editCount: 3, lastEditText: formatCollabTime(joined) });
    expect(withHistory[1]).toMatchObject({ editState: 'none', editCount: 0, lastEditText: '' });
  });

  it('entri "Lainnya" ditambahkan di akhir dan tidak dihitung di header', () => {
    const project = base({
      collaborators: [{ pn: '1', name: 'A', role: 'creator', joinedAt: joined, editCount: 1, lastEditAt: joined }],
      scOtherEdits: { editCount: 2, lastEditAt: joined },
    });
    const rows = collaboratorRows(project);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ kind: 'others', key: 'others', role: null, editState: 'edited', editCount: 2 });
    expect(collaboratorSummary(project).count).toBe(1);
    expect(historyKnown(project)).toBe(true);
  });

  it('riwayat tidak terbaca: pengubah terakhir halaman ditampilkan bila ada; tidak bila riwayat dikenal', () => {
    const noHistory = base({
      collaborators: [{ pn: '1', name: 'A', role: 'creator', joinedAt: joined }],
      scLastEditor: { name: 'Ani', at: joined },
    });
    expect(collaboratorSummary(noHistory).lastEditor).toEqual({ name: 'Ani', atText: formatCollabTime(joined) });
    const known = base({
      collaborators: [{ pn: '1', name: 'A', role: 'creator', joinedAt: joined, editCount: 1 }],
      scLastEditor: { name: 'Ani', at: joined },
    });
    expect(collaboratorSummary(known).lastEditor).toBeNull();
  });

  it('formatCollabTime: kosong dan tidak valid menjadi string kosong', () => {
    expect(formatCollabTime('')).toBe('');
    expect(formatCollabTime(null)).toBe('');
    expect(formatCollabTime('bukan tanggal')).toBe('');
  });

  // Phase 13 (Requirement 77.7): kunci tunggal/jamak diganti satu kunci collab.editedLine "({n}x)".
  it('editCountKey dihapus; jumlah perubahan memakai collab.editedLine', () => {
    const mod = jest.requireActual('../collaborators') as Record<string, unknown>;
    expect(mod.editCountKey).toBeUndefined();
  });
});

describe('shouldRefreshCollaboratorsOnOpen', () => {
  const page = { pageId: '5', pageUrl: 'u' };
  it('Pembuat Completed yang sudah membagikan: ya; belum membagikan atau tanpa halaman: tidak', () => {
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Completed', shareCode: '123456' })).toBe(true);
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Completed', collaborators: [] })).toBe(true);
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Completed' })).toBe(false);
    expect(shouldRefreshCollaboratorsOnOpen({ status: 'Completed', shareCode: '123456' })).toBe(false);
  });
  it('Pembuat belum Completed: tidak (dijangkau sinkronisasi berkala)', () => {
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Approved', shareCode: '123456' })).toBe(false);
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Approved', collaborators: [] })).toBe(false);
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Approved' })).toBe(false);
    expect(shouldRefreshCollaboratorsOnOpen({ status: 'Approved', shareCode: '123456' })).toBe(false);
    expect(shouldRefreshCollaboratorsOnOpen(null)).toBe(false);
  });
  it('project tertaut: hanya bila Completed (yang lain dijangkau pembacaan berkala)', () => {
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Approved', scShared: true })).toBe(false);
    expect(shouldRefreshCollaboratorsOnOpen({ scPage: page, status: 'Completed', scShared: true })).toBe(true);
  });
});
