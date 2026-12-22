import fc from 'fast-check';
import { DEFECT_SQUAD_DEFAULT, DEFECT_DEMAND_DEFAULT } from '../../constants/defectJira';
import { buildTicketRequest, defaultTicketConfig } from '../defectTicket';
import {
  addDraft,
  afterBatch,
  canCreateAll,
  draftIssues,
  draftPage,
  draftStatus,
  draftStatusKey,
  draftToForm,
  incompleteCount,
  isDraftComplete,
  newDraftItem,
  removeDraft,
  updateDraft,
  type TicketDraftItem,
} from '../ticketDraft';

// Phase 10, task 35.1. **Validates: Requirements 36.4, 36.5, 36.6, 37.1, 37.3**

const complete = (id: string, extra: Partial<TicketDraftItem> = {}): TicketDraftItem =>
  newDraftItem({
    id,
    priority: 'Medium',
    patch: { summary: 'Judul', description: 'Deskripsi', assigneePn: '123', assigneeName: 'A', ...extra },
  });

const itemArb = fc.record({
  id: fc.string({ minLength: 1, maxLength: 6 }),
  summary: fc.string({ maxLength: 20 }),
  description: fc.string({ maxLength: 20 }),
  assigneePn: fc.option(fc.string({ maxLength: 6 }), { nil: null }),
}).map((r) =>
  newDraftItem({ id: r.id, priority: 'Medium', patch: { summary: r.summary, description: r.description, assigneePn: r.assigneePn } }),
);
const listArb = fc
  .array(itemArb, { maxLength: 15 })
  .map((l) => l.filter((x, i) => l.findIndex((y) => y.id === x.id) === i));

const runs = { numRuns: 100 };
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('ticketDraft contoh', () => {
  it('newDraftItem memakai bawaan', () => {
    const d = newDraftItem({ id: 'a', priority: 'Low', today: new Date(2024, 11, 5) });
    expect(d.squad).toBe(DEFECT_SQUAD_DEFAULT);
    expect(d.demand).toBe(DEFECT_DEMAND_DEFAULT);
    expect(d.workingMonths).toBe('12-Dec');
    expect(d.attachments).toEqual([]);
    expect(newDraftItem({ id: 'a', priority: 'Low', patch: { id: 'x', summary: 's' } })).toMatchObject({ id: 'a', summary: 's' });
  });
  it('draftIssues', () => {
    expect(draftIssues(newDraftItem({ id: 'a', priority: 'Low' }))).toEqual(['summary', 'description', 'assignee']);
    expect(draftIssues(complete('a', { summary: 'x'.repeat(256) }))).toEqual(['summary']);
    expect(draftIssues(complete('a', { summary: ' '.repeat(3) + 'x'.repeat(255) }))).toEqual([]);
    expect(isDraftComplete(complete('a'))).toBe(true);
    expect(incompleteCount([complete('a'), complete('b', { assigneePn: ' ' })])).toBe(1);
  });
  it('addDraft menolak id ganda', () => {
    const a = complete('a');
    expect(addDraft([a], complete('a', { summary: 'lain' }))).toEqual([a]);
    expect(addDraft([a], complete('b')).map((d) => d.id)).toEqual(['a', 'b']);
  });
  it('updateDraft tidak mengubah id', () => {
    const r = updateDraft([complete('a'), complete('b')], 'a', { id: 'z', summary: 'baru' });
    expect(r.map((d) => d.id)).toEqual(['a', 'b']);
    expect(r[0].summary).toBe('baru');
  });
  it('draftPage clamp dan kosong', () => {
    expect(draftPage([], 5, 10)).toEqual({ items: [], page: 1, pageCount: 1, from: 0, to: 0, total: 0 });
    const l = ['a', 'b', 'c'].map((i) => complete(i));
    const p = draftPage(l, 99, 2);
    expect(p).toMatchObject({ page: 2, pageCount: 2, from: 3, to: 3, total: 3 });
    expect(p.items.map((d) => d.id)).toEqual(['c']);
    expect(draftPage(l, -1, 2).page).toBe(1);
  });
  it('draftStatus dan kunci i18n', () => {
    expect(draftStatus(complete('a'))).toBe('draft');
    expect(draftStatus(newDraftItem({ id: 'a', priority: 'x' }))).toBe('incomplete');
    expect(draftStatusKey('draft')).toBe('defect.draft.status.draft');
    expect(draftStatusKey('incomplete')).toBe('defect.draft.status.incomplete');
  });
  it('draftToForm: sitInput bawaan key', () => {
    const f = draftToForm(complete('a'), { key: 'SIT-1', title: 'T' });
    expect(f).toMatchObject({ sitInput: 'SIT-1', sitKey: 'SIT-1', sitTitle: 'T' });
    expect(draftToForm(complete('a'), { key: 'SIT-1', title: 'T', input: 'x' }).sitInput).toBe('x');
  });
});

describe('ticketDraft properti', () => {
  it('urutan terjaga setelah add/update/remove', () => {
    fc.assert(
      fc.property(listArb, itemArb, fc.nat(20), (list, item, idx) => {
        const ids = list.map((d) => d.id);
        const added = addDraft(list, item);
        const expectAdd = ids.includes(item.id) ? ids : [...ids, item.id];
        expect(added.map((d) => d.id)).toEqual(expectAdd);
        if (list.length > 0) {
          const target = ids[idx % ids.length];
          expect(updateDraft(list, target, { summary: 'u', id: 'zzz' }).map((d) => d.id)).toEqual(ids);
          expect(removeDraft(list, target).map((d) => d.id)).toEqual(ids.filter((i) => i !== target));
        }
      }),
      runs,
    );
  });
  it('afterBatch hanya mengeluarkan id yang dibuat dan menjaga urutan', () => {
    fc.assert(
      fc.property(listArb, fc.array(fc.string({ maxLength: 6 }), { maxLength: 10 }), (list, created) => {
        const out = afterBatch(list, created);
        expect(out.map((d) => d.id)).toEqual(list.map((d) => d.id).filter((i) => !created.includes(i)));
      }),
      runs,
    );
  });
  it('canCreateAll benar tepat sesuai syarat', () => {
    fc.assert(
      fc.property(listArb, fc.boolean(), fc.boolean(), fc.boolean(), (list, v, c, b) => {
        const expected = list.length >= 1 && list.every(isDraftComplete) && v && c && !b;
        expect(canCreateAll(list, { taskVerified: v, configReady: c, busy: b })).toBe(expected);
      }),
      runs,
    );
  });
  it('fungsi tidak mengubah masukan', () => {
    fc.assert(
      fc.property(listArb, itemArb, fc.array(fc.string({ maxLength: 6 }), { maxLength: 5 }), (list, item, ids) => {
        const before = clone(list);
        const itemBefore = clone(item);
        addDraft(list, item);
        updateDraft(list, item.id, { summary: 'q' });
        removeDraft(list, item.id);
        afterBatch(list, ids);
        draftPage(list, 2, 3);
        canCreateAll(list, { taskVerified: true, configReady: true, busy: false });
        incompleteCount(list);
        draftToForm(item, { key: 'K-1', title: 't' });
        expect(list).toEqual(before);
        expect(item).toEqual(itemBefore);
      }),
      runs,
    );
  });
  it('draftPage menutupi semua item tanpa celah', () => {
    fc.assert(
      fc.property(listArb, fc.constantFrom(1, 2, 3, 10), (list, size) => {
        const first = draftPage(list, 1, size);
        const all: string[] = [];
        for (let p = 1; p <= first.pageCount; p++) {
          const pg = draftPage(list, p, size);
          expect(pg.page).toBe(p);
          all.push(...pg.items.map((d) => d.id));
        }
        expect(all).toEqual(list.map((d) => d.id));
        expect(draftPage(list, first.pageCount + 7, size).page).toBe(first.pageCount);
      }),
      runs,
    );
  });
  it('draftToForm lalu buildTicketRequest memuat assignee dan parentKey', () => {
    const config = { ...defaultTicketConfig(), squadFieldId: 'customfield_1' };
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 10 }).filter((s) => s.trim() !== ''),
        fc.string({ minLength: 1, maxLength: 10 }).filter((s) => s.trim() !== ''),
        fc.string({ minLength: 1, maxLength: 6 }).filter((s) => s.trim() !== ''),
        fc.string({ minLength: 1, maxLength: 8 }).filter((s) => s.trim() !== ''),
        (summary, description, pn, key) => {
          const item = complete('a', { summary, description, assigneePn: pn });
          expect(isDraftComplete(item)).toBe(true);
          const req = buildTicketRequest(draftToForm(item, { key, title: 't' }), config);
          expect(req.parentKey).toBe(key);
          expect(req.assigneePn).toBe(pn.trim());
          expect(req.summary).toBe(summary.trim());
        },
      ),
      runs,
    );
  });
});
