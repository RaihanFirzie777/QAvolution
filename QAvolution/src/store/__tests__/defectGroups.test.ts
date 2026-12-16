import fc from 'fast-check';
import {
  createEmptyState,
  deserialize,
  serialize,
  STATE_VERSION,
} from '../../services/workspaceStorage';
import type { AppState } from '../../types/workspace';
import type { DefectDraft } from '../../utils/defectDraft';
import type { DefectGroup } from '../../utils/defectGroup';
import type { IssueRow } from '../../utils/defectIssueRow';
import {
  applyJiraStatusesToGroups,
  ATTACHMENT_FAILED_NOTE,
  defectGroupById,
  defectGroupsOf,
  deleteDefectGroup,
  dropLegacyDefects,
  markDefectAttachment,
  markDefectCreated,
  normalizeDefectGroups,
  removeDefectByKey,
  saveDefectGroup,
} from '../defectGroups';

const NOW = '2025-03-01T08:00:00.000Z';

const draft = (over: Partial<DefectDraft> = {}): DefectDraft => ({
  defectId: 'DF-01',
  detectedDate: '2025-01-10',
  closedDate: null,
  description: 'Tombol rusak',
  assigneePn: '90187245',
  severity: '2-High',
  screenshotUri: 'file:///a.png',
  jiraKey: null,
  jiraStatus: null,
  createdAt: '2025-01-10T00:00:00.000Z',
  ...over,
});

const group = (over: Partial<DefectGroup> = {}): DefectGroup => ({
  id: 'g1',
  title: 'Defect login',
  sitTaskKey: 'BRIMO25-100',
  sitTaskTitle: 'SIT Login',
  source: 'manual',
  createdAt: '2025-01-10T00:00:00.000Z',
  updatedAt: '2025-01-10T00:00:00.000Z',
  defects: [draft(), draft({ defectId: 'DF-02', screenshotUri: null })],
  ...over,
});

const row = (over: Partial<IssueRow>): IssueRow => ({
  key: 'BRIMO25-1',
  summary: '',
  created: '',
  updated: '',
  assignee: '',
  reporter: '',
  priority: '',
  status: '',
  resolutionDate: null,
  ...over,
});

const withGroups = (...groups: DefectGroup[]): AppState => ({ ...createEmptyState(), defectGroups: groups });

describe('defectGroups store', () => {
  it('keeps STATE_VERSION at 2 and does not add defectGroups to a new state', () => {
    expect(STATE_VERSION).toBe(2);
    expect('defectGroups' in createEmptyState()).toBe(false);
    expect(defectGroupsOf(createEmptyState())).toEqual([]);
  });

  it('reads an old state without defectGroups as [] and the round trip is unchanged', () => {
    const old = createEmptyState();
    const loaded = deserialize(serialize(old));
    expect(loaded).toEqual(old);
    expect(loaded && 'defectGroups' in loaded).toBe(false);
    expect(loaded && defectGroupsOf(loaded)).toEqual([]);
  });

  it('round-trips saved groups', () => {
    const s = saveDefectGroup(createEmptyState(), group(), NOW);
    const loaded = deserialize(serialize(s));
    expect(loaded?.version).toBe(2);
    expect(loaded && defectGroupsOf(loaded)).toEqual([{ ...group(), updatedAt: NOW }]);
  });

  // **Validates: Requirements 10.5**
  it('reads a state from an earlier build with legacy `defects` without error and drops the key', () => {
    const legacyDraft = { ...draft({ jiraKey: 'BRIMO25-9' }), projectId: 'p1', sitTaskKey: 'BRIMO25-100' };
    const base = withGroups(group());
    for (const legacy of [[legacyDraft], [], 'rusak', null, [{ defectId: 1 }]]) {
      const raw = JSON.stringify({ ...base, defects: legacy });
      const loaded = deserialize(raw);
      expect(loaded).not.toBeNull();
      expect(loaded && 'defects' in loaded).toBe(false);
      expect(loaded).toEqual(base);
    }
    const plain = createEmptyState();
    expect(dropLegacyDefects(plain)).toBe(plain);
    const dropped = dropLegacyDefects({ ...plain, defects: [legacyDraft] } as unknown as AppState);
    expect(dropped).toEqual(plain);
  });

  it('normalizes stored groups: non-array removed, broken groups and defects dropped', () => {
    const s = withGroups(group());
    expect(normalizeDefectGroups(s)).toBe(s);
    const notArray = normalizeDefectGroups({ ...s, defectGroups: 'x' } as unknown as AppState);
    expect('defectGroups' in notArray).toBe(false);
    const dirty = {
      ...s,
      defectGroups: [group(), 5, { id: 'g2' }, group({ id: 'g3', defects: [draft(), { defectId: 'x' }] as never })],
    } as unknown as AppState;
    expect(defectGroupsOf(normalizeDefectGroups(dirty))).toEqual([group(), group({ id: 'g3', defects: [draft()] })]);
    const raw = JSON.stringify({ ...createEmptyState(), defectGroups: [group(), null] });
    expect(defectGroupsOf(deserialize(raw) as AppState)).toEqual([group()]);
  });

  it('saveDefectGroup upserts by id and sets updatedAt', () => {
    const s = saveDefectGroup(createEmptyState(), group(), NOW);
    const s2 = saveDefectGroup(s, group({ id: 'g2' }), NOW);
    const later = '2025-03-02T00:00:00.000Z';
    const s3 = saveDefectGroup(s2, group({ title: 'Baru' }), later);
    expect(defectGroupsOf(s3).map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(defectGroupById(s3, 'g1')).toMatchObject({ title: 'Baru', updatedAt: later });
    expect(defectGroupById(s, 'g1')?.title).toBe('Defect login');
  });

  it('deleteDefectGroup removes a draft group and refuses one with a Jira key', () => {
    const s = withGroups(group(), group({ id: 'g2', defects: [draft({ jiraKey: 'BRIMO25-1' })] }));
    expect(defectGroupsOf(deleteDefectGroup(s, 'g1')).map((g) => g.id)).toEqual(['g2']);
    expect(deleteDefectGroup(s, 'g2')).toBe(s);
    expect(deleteDefectGroup(s, 'none')).toBe(s);
  });

  it('markDefectCreated stores the key once and never overwrites another key', () => {
    const s = withGroups(group());
    const next = markDefectCreated(s, 'g1', 'DF-01', 'BRIMO25-200', NOW);
    expect(defectGroupById(next, 'g1')?.defects[0].jiraKey).toBe('BRIMO25-200');
    expect(defectGroupById(next, 'g1')?.updatedAt).toBe(NOW);
    expect(defectGroupById(next, 'g1')?.defects[1]).toBe(defectGroupById(s, 'g1')?.defects[1]);
    expect(markDefectCreated(next, 'g1', 'DF-01', 'BRIMO25-999')).toBe(next);
    expect(markDefectCreated(s, 'g1', 'DF-99', 'X-1')).toBe(s);
    expect(markDefectCreated(s, 'nope', 'DF-01', 'X-1')).toBe(s);
    expect(markDefectCreated(s, 'g1', 'DF-01', '  ')).toBe(s);
  });

  it('markDefectAttachment clears the local path on success and records a note on failure', () => {
    const s = withGroups(group());
    const failed = markDefectAttachment(s, 'g1', 'DF-01', false, 'Gagal unggah');
    expect(defectGroupById(failed, 'g1')?.defects[0]).toMatchObject({
      attachmentNote: 'Gagal unggah',
      screenshotUri: 'file:///a.png',
    });
    expect(defectGroupById(markDefectAttachment(s, 'g1', 'DF-01', false), 'g1')?.defects[0].attachmentNote).toBe(
      ATTACHMENT_FAILED_NOTE,
    );
    const ok = markDefectAttachment(failed, 'g1', 'DF-01', true);
    const d = defectGroupById(ok, 'g1')?.defects[0];
    expect(d?.screenshotUri).toBeNull();
    expect(d && 'attachmentNote' in d).toBe(false);
    expect(markDefectAttachment(ok, 'g1', 'DF-01', true)).toBe(ok);
    expect(markDefectAttachment(s, 'g1', 'DF-99', true)).toBe(s);
  });

  it('applyJiraStatusesToGroups updates keyed defects across groups only', () => {
    const s = withGroups(
      group({ defects: [draft({ jiraKey: 'BRIMO25-1' }), draft({ defectId: 'DF-02' })] }),
      group({ id: 'g2', defects: [draft({ jiraKey: 'BRIMO25-2', closedDate: '2025-01-20' })] }),
      group({ id: 'g3', defects: [draft({ jiraKey: 'BRIMO25-3', jiraStatus: 'Open' })] }),
    );
    const issues = [
      row({ key: 'BRIMO25-1', status: 'Done', resolutionDate: '2025-02-03T10:00:00.000+0700' }),
      row({ key: 'BRIMO25-2', status: 'In Progress' }),
    ];
    const next = applyJiraStatusesToGroups(s, issues);
    const [g1, g2, g3] = defectGroupsOf(next);
    expect(g1.defects[0]).toMatchObject({ jiraStatus: 'Done', closedDate: '2025-02-03' });
    expect(g1.defects[1]).toBe(defectGroupsOf(s)[0].defects[1]);
    expect(g2.defects[0]).toMatchObject({ jiraStatus: 'In Progress', closedDate: '2025-01-20' });
    expect(g3).toBe(defectGroupsOf(s)[2]);
    expect(g1.updatedAt).toBe(defectGroupsOf(s)[0].updatedAt);
    expect(applyJiraStatusesToGroups(next, issues)).toBe(next);
    expect(applyJiraStatusesToGroups(s, [])).toBe(s);
    expect(applyJiraStatusesToGroups(createEmptyState(), issues)).toEqual(createEmptyState());
  });
});

describe('removeDefectByKey', () => {
  it('removes the one defect with that key (case-insensitive) and keeps the others', () => {
    const s = withGroups(
      group({ defects: [draft({ jiraKey: 'BRIMO25-1' }), draft({ defectId: 'DF-02', jiraKey: 'BRIMO25-2' })] }),
      group({ id: 'g2', defects: [draft({ jiraKey: 'BRIMO25-3' })] }),
    );
    const next = removeDefectByKey(s, 'brimo25-1');
    const [g1, g2] = defectGroupsOf(next);
    expect(g1.defects.map((d) => d.jiraKey)).toEqual(['BRIMO25-2']);
    expect(g2).toBe(defectGroupsOf(s)[1]);
  });

  it('returns the same object when nothing matches', () => {
    const s = withGroups(group({ defects: [draft({ jiraKey: 'BRIMO25-1' }), draft({ defectId: 'DF-02' })] }));
    expect(removeDefectByKey(s, 'BRIMO25-9')).toBe(s);
    expect(removeDefectByKey(s, '  ')).toBe(s);
    const empty = createEmptyState();
    expect(removeDefectByKey(empty, 'BRIMO25-1')).toBe(empty);
  });

  it('drops a group that becomes empty', () => {
    const s = withGroups(
      group({ defects: [draft({ jiraKey: 'BRIMO25-1' })] }),
      group({ id: 'g2', defects: [draft({ jiraKey: 'BRIMO25-3' })] }),
    );
    const next = removeDefectByKey(s, 'BRIMO25-1');
    expect(defectGroupsOf(next).map((g) => g.id)).toEqual(['g2']);
  });

  it('property: no defect with the key remains and other defects are kept', () => {
    const keyArb = fc.constantFrom('BRIMO25-1', 'BRIMO25-2', 'brimo25-1', null);
    fc.assert(
      fc.property(fc.array(fc.array(keyArb, { minLength: 1, maxLength: 4 }), { maxLength: 4 }), (groupKeys) => {
        const s = withGroups(
          ...groupKeys.map((keys, gi) =>
            group({ id: `g${gi}`, defects: keys.map((k, di) => draft({ defectId: `D${gi}-${di}`, jiraKey: k })) }),
          ),
        );
        const next = removeDefectByKey(s, 'BRIMO25-1');
        const all = defectGroupsOf(next).flatMap((g) => g.defects);
        expect(all.every((d) => d.jiraKey?.toLowerCase() !== 'brimo25-1')).toBe(true);
        expect(defectGroupsOf(next).every((g) => g.defects.length > 0)).toBe(true);
        const expected = groupKeys.flat().filter((k) => k?.toLowerCase() !== 'brimo25-1').length;
        expect(all.length).toBe(expected);
      }),
    );
  });
});
