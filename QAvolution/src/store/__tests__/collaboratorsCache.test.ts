// Phase 11 Part 2 task 21.1 (Requirement 13.4): cache Project.collaborators. Fungsi store murni setProjectCollaborators
// dan sanitasi di workspaceStorage (isi rusak dibuang, state tidak ditolak, STATE_VERSION tetap 2).
import * as fc from 'fast-check';

import { PRODUCT_APPS } from '../../constants/config';
import { createEmptyState, deserialize, sanitizeProjectSharing, serialize, STATE_VERSION } from '../../services/workspaceStorage';
import type { Project, ProjectCollaborator } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { setProjectCollaborators } from '../scenario';

const AT = '2025-03-04T05:06:07.000Z';
const AT2 = '2025-03-04T06:00:00.000Z';

function project(over: Partial<Project> = {}): Project {
  return {
    id: 'P1',
    title: 'Transfer',
    productId: PRODUCT_APPS[0].id,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Approved',
    createdAt: AT,
    scPage: { pageId: '555', pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=555' },
    ...over,
  };
}

const stateWith = (...projects: Project[]): AppState => ({ ...createEmptyState(), projects });

const creator: ProjectCollaborator = { pn: '1', name: 'Pembuat', role: 'creator', joinedAt: AT, editCount: 2, lastEditAt: AT };
const budi: ProjectCollaborator = { pn: '2', name: 'Budi', role: 'collaborator', joinedAt: AT, editCount: 0 };

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

describe('setProjectCollaborators', () => {
  it('menyimpan daftar dan waktu di project yang dituju saja, tanpa mengubah state masukan', () => {
    const state = deepFreeze(stateWith(project(), project({ id: 'P2' })));
    const next = setProjectCollaborators(state, 'P1', [creator, budi], AT);
    expect(next).not.toBe(state);
    expect(next.projects[0].collaborators).toEqual([creator, budi]);
    expect(next.projects[0].scCollabSyncedAt).toBe(AT);
    expect(next.projects[1]).toBe(state.projects[1]);
    expect(state.projects[0].collaborators).toBeUndefined();
    expect(next.version).toBe(STATE_VERSION);
  });

  it('isi sama: state yang sama dikembalikan walau waktu berbeda (tidak menulis tiap putaran)', () => {
    const first = setProjectCollaborators(stateWith(project()), 'P1', [creator, budi], AT);
    const again = setProjectCollaborators(first, 'P1', [{ ...creator }, { ...budi }], AT2);
    expect(again).toBe(first);
    expect(again.projects[0].scCollabSyncedAt).toBe(AT);
  });

  it('isi berubah: disimpan dengan waktu baru', () => {
    const first = setProjectCollaborators(stateWith(project()), 'P1', [creator], AT);
    const changed = setProjectCollaborators(first, 'P1', [{ ...creator, editCount: 3 }], AT2);
    expect(changed).not.toBe(first);
    expect(changed.projects[0].collaborators?.[0].editCount).toBe(3);
    expect(changed.projects[0].scCollabSyncedAt).toBe(AT2);
  });

  it('daftar kosong tanpa cache sebelumnya tidak membuat field; daftar kosong menggantikan cache lama', () => {
    const empty = stateWith(project());
    expect(setProjectCollaborators(empty, 'P1', [], AT)).toBe(empty);
    const cleared = setProjectCollaborators(setProjectCollaborators(empty, 'P1', [creator], AT), 'P1', [], AT2);
    expect(cleared.projects[0].collaborators).toEqual([]);
  });

  it('project tidak ada: state yang sama', () => {
    const state = stateWith(project());
    expect(setProjectCollaborators(state, 'NOPE', [creator], AT)).toBe(state);
  });

  it('membuang entri rusak dan PN ganda dari masukan', () => {
    const next = setProjectCollaborators(
      stateWith(project()),
      'P1',
      [creator, { ...creator, name: 'Dobel' }, { pn: '', name: 'x', role: 'collaborator', joinedAt: '' }] as ProjectCollaborator[],
      AT,
    );
    expect(next.projects[0].collaborators).toEqual([creator]);
  });

  it('pengubah terakhir dan "lainnya": undefined = dibiarkan, null = dibuang, nilai = diganti', () => {
    let state = setProjectCollaborators(stateWith(project()), 'P1', [creator], AT, {
      lastEditor: { name: 'Ani', at: AT },
      otherEdits: { editCount: 2, lastEditAt: AT },
    });
    expect(state.projects[0].scLastEditor).toEqual({ name: 'Ani', at: AT });
    expect(state.projects[0].scOtherEdits).toEqual({ editCount: 2, lastEditAt: AT });

    const same = setProjectCollaborators(state, 'P1', [creator], AT2);
    expect(same).toBe(state);
    expect(same.projects[0].scLastEditor).toBeDefined();

    state = setProjectCollaborators(state, 'P1', [creator], AT2, { otherEdits: null });
    expect(state.projects[0].scOtherEdits).toBeUndefined();
    expect(state.projects[0].scLastEditor).toEqual({ name: 'Ani', at: AT });

    state = setProjectCollaborators(state, 'P1', [creator], AT2, { lastEditor: null });
    expect('scLastEditor' in state.projects[0]).toBe(false);
  });

  /** **Validates: Requirements 13.4** */
  it('properti: idempoten dan menyimpan persis daftar yang valid tanpa mengubah masukan', () => {
    const collabArb = fc.array(
      fc.record({
        pn: fc.constantFrom('1', '2', '3', '4'),
        name: fc.constantFrom('Ani', 'Budi', ''),
        role: fc.constantFrom<'creator' | 'collaborator'>('creator', 'collaborator'),
        joinedAt: fc.constantFrom(AT, ''),
        editCount: fc.option(fc.integer({ min: 0, max: 9 }), { nil: undefined }),
      }),
      { maxLength: 6 },
    );
    fc.assert(
      fc.property(collabArb, (list) => {
        const typed = list.map((c) => ({ ...c, ...(c.editCount === undefined && { editCount: undefined }) })) as unknown as ProjectCollaborator[];
        const state = deepFreeze(stateWith(project()));
        const once = setProjectCollaborators(state, 'P1', typed, AT);
        expect(setProjectCollaborators(once, 'P1', typed, AT2)).toBe(once);
        const stored = once.projects[0].collaborators ?? [];
        expect(new Set(stored.map((c) => c.pn)).size).toBe(stored.length);
        expect(state.projects[0].collaborators).toBeUndefined();
      }),
    );
  });
});

describe('sanitasi cache collaborator di workspaceStorage', () => {
  const withRaw = (raw: Record<string, unknown>): AppState => stateWith({ ...project(), ...raw } as unknown as Project);

  it('cache valid dipertahankan dan objek yang sama dikembalikan', () => {
    const state = stateWith(
      project({
        collaborators: [creator, budi],
        scCollabSyncedAt: AT,
        scLastEditor: { name: 'Ani', at: AT },
        scOtherEdits: { editCount: 1, lastEditAt: AT },
      }),
    );
    expect(sanitizeProjectSharing(state)).toBe(state);
  });

  it('entri rusak dibuang satu per satu, field yang tidak bisa dipakai dibuang, state tidak ditolak', () => {
    const state = withRaw({
      collaborators: [creator, { pn: 5 }, 'x', null, { ...budi, editCount: 'banyak' }],
      scCollabSyncedAt: 123,
      scLastEditor: { name: '', at: AT },
      scOtherEdits: { editCount: 0 },
    });
    const clean = sanitizeProjectSharing(state).projects[0];
    expect(clean.collaborators).toEqual([creator, { pn: '2', name: 'Budi', role: 'collaborator', joinedAt: AT }]);
    expect('scCollabSyncedAt' in clean).toBe(false);
    expect('scLastEditor' in clean).toBe(false);
    expect('scOtherEdits' in clean).toBe(false);
    expect(clean.id).toBe('P1');
  });

  it('collaborators bukan array: dibuang', () => {
    for (const bad of ['x', 4, {}, null]) {
      expect('collaborators' in sanitizeProjectSharing(withRaw({ collaborators: bad })).projects[0]).toBe(false);
    }
  });

  it('project lain tidak terpengaruh', () => {
    const other = project({ id: 'P2' });
    const state = stateWith({ ...project(), collaborators: 'rusak' } as unknown as Project, other);
    const clean = sanitizeProjectSharing(state);
    expect(clean.projects[1]).toBe(other);
  });

  it('deserialize: STATE_VERSION tetap 2, cache valid termuat, cache rusak dibuang dan state diterima', () => {
    expect(STATE_VERSION).toBe(2);
    const ok = deserialize(serialize(stateWith(project({ collaborators: [creator], scCollabSyncedAt: AT }))));
    expect(ok?.version).toBe(2);
    expect(ok?.projects[0].collaborators).toEqual([creator]);
    const bad = deserialize(JSON.stringify(withRaw({ collaborators: [{ pn: 1 }], scLastEditor: 7 })));
    expect(bad).not.toBeNull();
    expect(bad?.projects[0].collaborators).toEqual([]);
    expect(bad?.projects[0].scLastEditor).toBeUndefined();
  });

  it('state lama tanpa field cache tetap valid dan tidak berubah', () => {
    const state = stateWith(project());
    expect(sanitizeProjectSharing(state)).toBe(state);
    expect(deserialize(serialize(state))?.projects[0].collaborators).toBeUndefined();
  });
});
