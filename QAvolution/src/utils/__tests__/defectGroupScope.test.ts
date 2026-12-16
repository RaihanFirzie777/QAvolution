import fc from 'fast-check';
import type { DefectDraft } from '../defectDraft';
import type { DefectGroup } from '../defectGroup';
import {
  ALL_GROUPS,
  buildGroupScopeJql,
  groupFilterOptions,
  hasTicketedGroup,
  resolveGroupFilter,
} from '../defectGroupScope';

// Phase 10 Part 3 revisi, task 8.3.

function draft(over: Partial<DefectDraft> = {}): DefectDraft {
  return {
    defectId: 'DF-01',
    detectedDate: '2026-10-20',
    closedDate: null,
    description: 'Tombol tidak responsif',
    assigneePn: '90187245',
    severity: '2-High',
    screenshotUri: null,
    jiraKey: null,
    jiraStatus: null,
    createdAt: '2026-10-20T00:00:00.000Z',
    ...over,
  };
}

function group(over: Partial<DefectGroup> = {}): DefectGroup {
  return {
    id: 'g1',
    title: 'Login gagal',
    sitTaskKey: 'BRIMO25-100',
    sitTaskTitle: 'SIT Login',
    source: 'manual',
    createdAt: '2026-10-20T00:00:00.000Z',
    updatedAt: '2026-10-20T00:00:00.000Z',
    defects: [draft({ jiraKey: 'BRIMO25-101' })],
    ...over,
  };
}

const a = group({ id: 'a', title: 'Login', sitTaskKey: 'BRIMO25-100', createdAt: '2026-10-01T00:00:00.000Z' });
const b = group({ id: 'b', title: 'Transfer', sitTaskKey: 'QRIS-7', createdAt: '2026-10-05T00:00:00.000Z' });
const sameSit = group({ id: 'c', title: 'Login ulang', sitTaskKey: 'BRIMO25-100', createdAt: '2026-10-03T00:00:00.000Z' });
const noTicket = group({ id: 'd', title: 'Draft', sitTaskKey: 'X-1', defects: [draft()] });

describe('groupFilterOptions', () => {
  it('hanya kelompok bertiket, terbaru dahulu, label judul · KEY', () => {
    expect(groupFilterOptions([a, noTicket, b, sameSit])).toEqual([
      { id: 'b', label: 'Transfer · QRIS-7' },
      { id: 'c', label: 'Login ulang · BRIMO25-100' },
      { id: 'a', label: 'Login · BRIMO25-100' },
    ]);
    expect(groupFilterOptions([noTicket, group({ id: 'e', defects: [] })])).toEqual([]);
  });

  it('tidak mengubah urutan masukan', () => {
    const input = [a, b];
    groupFilterOptions(input);
    expect(input).toEqual([a, b]);
  });
});

describe('buildGroupScopeJql', () => {
  it('semua: parent in tanpa duplikat, hanya kelompok bertiket', () => {
    expect(buildGroupScopeJql([a, sameSit, b, noTicket], ALL_GROUPS)).toBe('parent in (BRIMO25-100, QRIS-7)');
  });

  it('satu kelompok: parent = KEY', () => {
    expect(buildGroupScopeJql([a, b], 'b')).toBe('parent = QRIS-7');
  });

  it('null bila tidak ada kelompok bertiket, id tidak dikenal, atau kelompok tanpa tiket', () => {
    expect(buildGroupScopeJql([], ALL_GROUPS)).toBeNull();
    expect(buildGroupScopeJql([noTicket], ALL_GROUPS)).toBeNull();
    expect(buildGroupScopeJql([a], 'zzz')).toBeNull();
    expect(buildGroupScopeJql([a, noTicket], 'd')).toBeNull();
  });

  it('extraJql digabung dengan AND, ORDER BY dipindah ke akhir', () => {
    expect(buildGroupScopeJql([a], 'a', 'status != Done ORDER BY created DESC')).toBe(
      'parent = BRIMO25-100 AND (status != Done) ORDER BY created DESC',
    );
    expect(buildGroupScopeJql([a, b], ALL_GROUPS, '  order by created DESC ')).toBe(
      'parent in (BRIMO25-100, QRIS-7) order by created DESC',
    );
    expect(buildGroupScopeJql([a], 'a', 'labels = sit')).toBe('parent = BRIMO25-100 AND (labels = sit)');
    expect(buildGroupScopeJql([a], 'a', '   ')).toBe('parent = BRIMO25-100');
  });

  it('key SIT dinormalisasi ke huruf besar', () => {
    expect(buildGroupScopeJql([group({ id: 'x', sitTaskKey: ' brimo25-9 ' })], 'x')).toBe('parent = BRIMO25-9');
  });
});

describe('resolveGroupFilter', () => {
  it('kembali ke all bila pilihan tidak ada', () => {
    const options = groupFilterOptions([a, b]);
    expect(resolveGroupFilter('a', options)).toBe('a');
    expect(resolveGroupFilter('d', options)).toBe(ALL_GROUPS);
    expect(resolveGroupFilter(ALL_GROUPS, options)).toBe(ALL_GROUPS);
    expect(resolveGroupFilter('a', [])).toBe(ALL_GROUPS);
  });
});

describe('hasTicketedGroup', () => {
  it('true hanya bila ada kelompok dengan defect ber-key', () => {
    expect(hasTicketedGroup([])).toBe(false);
    expect(hasTicketedGroup([noTicket])).toBe(false);
    expect(hasTicketedGroup([noTicket, b])).toBe(true);
  });
});

// Property 6: JQL filter hanya memuat SIT yang tepat.
// **Validates: Requirements 13.2, 13.3**
describe('Property 6: JQL filter hanya memuat SIT yang tepat', () => {
  const sitKeyArb = fc
    .tuple(fc.constantFrom('BRIMO25', 'QRIS', 'ABC'), fc.integer({ min: 1, max: 5 }))
    .map(([p, n]) => `${p}-${n}`);
  const groupsArb = fc
    .array(
      fc.record({
        sitTaskKey: sitKeyArb,
        keyed: fc.array(fc.boolean(), { maxLength: 3 }),
        createdAt: fc.integer({ min: 0, max: 1_000_000 }).map((n) => new Date(n * 60000).toISOString()),
      }),
      { maxLength: 6 },
    )
    .map((items) =>
      items.map((it, i) =>
        group({
          id: `g${i}`,
          title: `Kelompok ${i}`,
          sitTaskKey: it.sitTaskKey,
          createdAt: it.createdAt,
          defects: it.keyed.map((k, j) => draft({ defectId: `DF-0${j + 1}`, jiraKey: k ? `${it.sitTaskKey}${j}` : null })),
        }),
      ),
    );

  function parentKeys(jql: string): string[] {
    const head = jql.split(/ order by /i)[0].split(' AND ')[0];
    const single = /^parent = (\S+)$/.exec(head);
    if (single) return [single[1]];
    const many = /^parent in \((.*)\)$/.exec(head);
    if (!many) throw new Error(`JQL tidak dikenal: ${jql}`);
    return many[1].split(', ');
  }

  it('null tepat saat tidak ada kelompok bertiket; key hanya dari kelompok bertiket tanpa duplikat', () => {
    fc.assert(
      fc.property(
        groupsArb,
        fc.option(fc.integer({ min: 0, max: 7 }), { nil: null }),
        fc.constantFrom('', 'status != Done', 'ORDER BY created DESC', 'labels = sit order by created DESC'),
        (groups, pick, extra) => {
          const ticketed = groups.filter((g) => g.defects.some((d) => d.jiraKey !== null));
          const filter = pick === null ? ALL_GROUPS : `g${pick}`;
          const jql = buildGroupScopeJql(groups, filter, extra);
          if (filter === ALL_GROUPS) {
            expect(jql === null).toBe(ticketed.length === 0);
            if (jql !== null) {
              const keys = parentKeys(jql);
              expect(new Set(keys).size).toBe(keys.length);
              expect(new Set(keys)).toEqual(new Set(ticketed.map((g) => g.sitTaskKey)));
            }
          } else {
            const target = ticketed.find((g) => g.id === filter);
            if (target === undefined) {
              expect(jql).toBeNull();
            } else {
              expect(jql).not.toBeNull();
              expect(parentKeys(jql as string)).toEqual([target.sitTaskKey]);
            }
          }
          if (jql !== null && /order by/i.test(extra)) {
            expect(jql.toLowerCase().endsWith('order by created desc')).toBe(true);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
