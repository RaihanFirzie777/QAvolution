import fc from 'fast-check';
import type { DefectGroup } from '../defectGroup';
import { attachTicketToGroup } from '../defectTicketGroup';

const RUNS = { numRuns: 100 };
const NOW = '2025-01-02T03:04:05.000Z';
const TODAY = '2025-01-02';

function counter() {
  let n = 0;
  return () => `g${++n}`;
}

describe('attachTicketToGroup examples', () => {
  it('creates a manual group titled by SIT title and adds DF-01', () => {
    const r = attachTicketToGroup([], { key: 'abc-1', title: 'SIT A' }, { jiraKey: 'ABC-10', summary: 'Sum', assigneePn: '1234567' }, NOW, counter(), TODAY);
    expect(r.groups).toHaveLength(1);
    const g = r.groups[0];
    expect(g.id).toBe(r.groupId);
    expect(g.source).toBe('manual');
    expect(g.title).toBe('SIT A');
    expect(g.sitTaskKey).toBe('ABC-1');
    expect(g.defects).toHaveLength(1);
    expect(g.defects[0]).toMatchObject({
      defectId: 'DF-01',
      jiraKey: 'ABC-10',
      description: 'Sum',
      assigneePn: '1234567',
      detectedDate: TODAY,
    });
  });

  it('uses key as title when SIT title is empty and empty PN when no assignee', () => {
    const r = attachTicketToGroup([], { key: 'ABC-1', title: '' }, { jiraKey: 'ABC-10', summary: 'S', assigneePn: null }, NOW, counter(), TODAY);
    expect(r.groups[0].title).toBe('ABC-1');
    expect(r.groups[0].defects[0].assigneePn).toBe('');
  });

  it('appends to existing group case-insensitively, is idempotent, does not mutate input', () => {
    const first = attachTicketToGroup([], { key: 'ABC-1', title: 'T' }, { jiraKey: 'ABC-10', summary: 'a' }, NOW, counter(), TODAY);
    const snapshot = JSON.stringify(first.groups);
    const second = attachTicketToGroup(first.groups, { key: 'abc-1', title: 'T' }, { jiraKey: 'ABC-11', summary: 'b' }, NOW, counter(), TODAY);
    expect(JSON.stringify(first.groups)).toBe(snapshot);
    expect(second.groups).toHaveLength(1);
    expect(second.groupId).toBe(first.groupId);
    expect(second.groups[0].defects.map((d) => d.defectId)).toEqual(['DF-01', 'DF-02']);
    const again = attachTicketToGroup(second.groups, { key: 'ABC-1', title: 'T' }, { jiraKey: 'abc-11', summary: 'b' }, NOW, counter(), TODAY);
    expect(again.groups).toEqual(second.groups);
  });
});

describe('attachTicketToGroup properties', () => {
  const callArb = fc.record({
    sit: fc.constantFrom('AAA-1', 'aaa-1', 'BBB-2', 'CCC-3'),
    n: fc.integer({ min: 1, max: 6 }),
  });

  function run(calls: { sit: string; n: number }[]): DefectGroup[] {
    const newId = counter();
    let groups: DefectGroup[] = [];
    for (const c of calls) {
      groups = attachTicketToGroup(groups, { key: c.sit, title: `T ${c.sit}` }, { jiraKey: `XX-${c.n}`, summary: `s${c.n}` }, NOW, newId, TODAY).groups;
    }
    return groups;
  }

  // Validates: Requirements 17.12, 17.13
  it('unique Defect IDs, one group per Task SIT, no duplicate jiraKey per group, nothing removed', () => {
    fc.assert(
      fc.property(fc.array(callArb, { maxLength: 25 }), (calls) => {
        const newId = counter();
        let groups: DefectGroup[] = [];
        for (const c of calls) {
          const before = groups;
          const r = attachTicketToGroup(groups, { key: c.sit, title: 'T' }, { jiraKey: `XX-${c.n}`, summary: 's' }, NOW, newId, TODAY);
          groups = r.groups;
          // tidak ada defect yang hilang atau berubah
          for (const g of before) {
            const after = groups.find((x) => x.id === g.id);
            expect(after).toBeDefined();
            expect(after!.defects.slice(0, g.defects.length)).toEqual(g.defects);
          }
        }
        const keys = groups.map((g) => g.sitTaskKey.toUpperCase());
        expect(new Set(keys).size).toBe(keys.length);
        for (const g of groups) {
          const ids = g.defects.map((d) => d.defectId);
          expect(new Set(ids).size).toBe(ids.length);
          const jk = g.defects.map((d) => d.jiraKey);
          expect(new Set(jk).size).toBe(jk.length);
        }
      }),
      RUNS,
    );
  });

  // Validates: Requirements 17.12
  it('is idempotent for the same jiraKey', () => {
    fc.assert(
      fc.property(fc.array(callArb, { maxLength: 15 }), callArb, (calls, extra) => {
        const base = run(calls);
        const sit = { key: extra.sit, title: 'T' };
        const t = { jiraKey: `XX-${extra.n}`, summary: 's' };
        const once = attachTicketToGroup(base, sit, t, NOW, counter(), TODAY);
        const twice = attachTicketToGroup(once.groups, sit, t, NOW, counter(), TODAY);
        expect(twice.groups).toEqual(once.groups);
        expect(twice.groupId).toBe(once.groupId);
      }),
      RUNS,
    );
  });
});
