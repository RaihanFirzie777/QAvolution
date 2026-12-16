// Phase 10 (task 35.2): tes murni draftTable dan draftDeleteDialog.
import fc from 'fast-check';
import { DICT } from '../../i18n/locales';
import { confirmDeleteDraft, draftDeleteAlert, draftDeleteSpec } from '../draftDeleteDialog';
import {
  attachmentCount,
  draftAssigneeLabel,
  draftChanged,
  DRAFT_COLUMNS,
  draftRowCells,
  truncateText,
} from '../draftTable';
import { draftStatus, newDraftItem, type TicketDraftItem } from '../ticketDraft';

const base = (patch: Partial<TicketDraftItem> = {}): TicketDraftItem =>
  newDraftItem({ id: 'TD-1', priority: 'Medium', today: new Date(2025, 0, 5), patch });

const arbAttachments = fc.array(fc.record({ uri: fc.string({ minLength: 1 }) }), { maxLength: 5 });
const arbItem = fc.record({
  summary: fc.string(),
  description: fc.string(),
  assigneePn: fc.option(fc.string(), { nil: null }),
  assigneeName: fc.option(fc.string(), { nil: null }),
  attachments: arbAttachments,
  attachmentUrl: fc.option(fc.string(), { nil: null }),
});

describe('attachmentCount', () => {
  it('counts local images plus one for a sheet URL', () => {
    expect(attachmentCount(base())).toBe(0);
    expect(attachmentCount(base({ attachments: [{ uri: 'a' }, { uri: 'b' }] }))).toBe(2);
    expect(attachmentCount(base({ attachmentUrl: 'https://x/y' }))).toBe(1);
    expect(attachmentCount(base({ attachmentUrl: '   ' }))).toBe(0);
  });

  it('equals attachments.length + (non-empty url ? 1 : 0)', () => {
    fc.assert(
      fc.property(arbItem, (p) => {
        const item = base(p);
        const hasUrl = (p.attachmentUrl ?? '').trim() !== '';
        return attachmentCount(item) === p.attachments.length + (hasUrl ? 1 : 0);
      }),
    );
  });
});

describe('draftRowCells', () => {
  it('uses name, then PN, then dash for the assignee', () => {
    expect(draftAssigneeLabel({ assigneeName: 'Budi', assigneePn: '123' })).toBe('Budi');
    expect(draftAssigneeLabel({ assigneeName: null, assigneePn: '123' })).toBe('123');
    expect(draftAssigneeLabel({ assigneeName: ' ', assigneePn: null })).toBe('-');
  });

  it('maps an item to its row cells', () => {
    const item = base({ summary: 'Crash', description: 'd', assigneePn: '1', assigneeName: 'Ani', attachmentUrl: 'u' });
    const cells = draftRowCells(item);
    expect(cells).toMatchObject({ title: 'Crash', priority: 'Medium', assignee: 'Ani', attachment: 1, status: 'draft' });
    expect(draftRowCells(base()).status).toBe('incomplete');
    expect(draftRowCells(base()).title).toBe('-');
  });

  it('status always agrees with draftStatus and never throws', () => {
    fc.assert(
      fc.property(arbItem, (p) => {
        const item = base(p);
        const cells = draftRowCells(item);
        return cells.status === draftStatus(item) && cells.assignee !== '' && cells.title !== '';
      }),
    );
  });

  it('column labels exist in id and en', () => {
    for (const col of DRAFT_COLUMNS) {
      expect(DICT.id[col.labelKey]).toBeTruthy();
      expect(DICT.en[col.labelKey]).toBeTruthy();
    }
  });
});

describe('draftChanged and truncateText', () => {
  it('ignores id and detects edits', () => {
    const a = base();
    expect(draftChanged(a, { ...a, id: 'other' })).toBe(false);
    expect(draftChanged(a, { ...a, summary: 'x' })).toBe(true);
    expect(draftChanged(a, { ...a, attachmentUrl: 'u' })).toBe(true);
    expect(draftChanged(a, { ...a, attachments: [{ uri: 'a' }] })).toBe(true);
  });

  it('truncates to at most max characters', () => {
    expect(truncateText('abc', 10)).toBe('abc');
    expect(truncateText('abcdefghij', 5)).toBe('abcd…');
    fc.assert(fc.property(fc.string(), fc.integer({ min: 1, max: 60 }), (s, n) => truncateText(s, n).length <= n));
  });
});

describe('draft delete dialog', () => {
  const t = (key: string, vars?: Record<string, string | number>) =>
    DICT.id[key].replace(/\{(\w+)\}/g, (m, k: string) => (vars && k in vars ? String(vars[k]) : m));

  it('builds the spec with the draft title and the no-Jira explanation', () => {
    const spec = draftDeleteSpec('Login gagal', t);
    expect(spec.title).toBe('Hapus draft?');
    expect(spec.message).toContain('Login gagal');
    expect(spec.message).toContain('tidak ada tiket yang dibuat di Jira');
    expect([spec.cancel, spec.confirm]).toEqual(['Batal', 'Hapus']);
  });

  it('calls onConfirm only from the destructive button', () => {
    const onConfirm = jest.fn();
    let buttons: { text: string; onPress?: () => void }[] = [];
    confirmDeleteDraft('X', t, onConfirm, ((_a: string, _b: string, b: typeof buttons) => {
      buttons = b;
    }) as never);
    expect(buttons.map((b) => b.text)).toEqual(['Batal', 'Hapus']);
    buttons[0].onPress?.();
    expect(onConfirm).not.toHaveBeenCalled();
    buttons[1].onPress?.();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(draftDeleteAlert).toBe(confirmDeleteDraft);
  });
});

describe('defectDraft i18n', () => {
  it('has identical key sets in id and en and no SIT term', () => {
    const ids = Object.keys(DICT.id).filter((k) => k.startsWith('defect.draft.')).sort();
    const ens = Object.keys(DICT.en).filter((k) => k.startsWith('defect.draft.')).sort();
    expect(ids.length).toBeGreaterThan(30);
    expect(ids).toEqual(ens);
    for (const k of ids) {
      expect(DICT.id[k]).not.toMatch(/\bSIT\b/i);
      expect(DICT.en[k]).not.toMatch(/\bSIT\b/i);
    }
  });
});
