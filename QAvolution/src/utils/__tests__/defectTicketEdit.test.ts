// Phase 10 Part 3 task 22.3: tes murni dan properti aturan form Update tiket (Requirement 19.5, 19.8, 21.5).
import * as fc from 'fast-check';
import { DEFECT_DEMAND_OPTIONS, DEFECT_SQUADS, DEFECT_WORKING_MONTHS } from '../../constants/defectJira';
import type { JiraIssueDetail } from '../../services/jiraClient';
import { defaultTicketConfig, type TicketConfig, type TicketEditable } from '../defectTicket';
import {
  analyzeDetail,
  canRetryUploads,
  canSaveEdit,
  detailAssigneeName,
  detailToEditable,
  editFailureMessageKey,
  EDIT_FORBIDDEN_KEY,
  planSave,
  remainingNewAttachments,
  saveOutcome,
} from '../defectTicketEdit';

const config: TicketConfig = {
  ...defaultTicketConfig(),
  squadFieldId: 'customfield_1',
  demandFieldId: 'customfield_2',
  workingMonthsFieldId: 'customfield_3',
  priorityNames: ['Highest', 'Medium Effort - Medium Value'],
};

function detail(over: Partial<JiraIssueDetail> = {}): JiraIssueDetail {
  return {
    key: 'ABC-1',
    summary: 'Judul',
    description: 'Isi',
    status: 'Open',
    priority: 'Medium Effort - Medium Value',
    assignee: { name: '90187245', displayName: 'Budi Santoso' },
    reporter: 'Rina',
    created: '',
    updated: '',
    attachments: [],
    parentKey: null,
    customFields: { customfield_1: 'Loki', customfield_2: 'Agile', customfield_3: '3-Mar' },
    ...over,
  };
}

const base: TicketEditable = {
  summary: 'S',
  description: 'D',
  priority: 'Medium',
  squad: 'Dawn',
  demand: 'None',
  workingMonths: '1-Jan',
  assigneePn: '1234567',
};

describe('detailToEditable', () => {
  it('maps Jira values to form values', () => {
    const e = detailToEditable(detail(), config);
    expect(e).toEqual({
      summary: 'Judul',
      description: 'Isi',
      // Nama Priority Jira apa adanya (tanpa pemetaan label).
      priority: 'Medium Effort - Medium Value',
      squad: 'Loki',
      demand: 'Agile',
      workingMonths: '3-Mar',
      assigneePn: '90187245',
    });
    expect(detailAssigneeName(detail())).toBe('Budi Santoso');
  });

  it('keeps an unknown priority name and records unknown custom values', () => {
    const d = detail({ priority: 'Weird', customFields: { customfield_1: 'Zzz', customfield_2: 'Nope', customfield_3: 'x' } });
    const r = analyzeDetail(d, config, new Date(2024, 4, 1));
    expect(r.editable.priority).toBe('Weird');
    expect(r.editable.squad).toBe('Dawn');
    expect(r.editable.demand).toBe('None');
    expect(r.editable.workingMonths).toBe('5-May');
    expect(r.mismatches).toEqual(['squad', 'demand', 'workingMonths']);
  });

  it('treats a missing assignee and empty custom fields without mismatch', () => {
    const r = analyzeDetail(detail({ assignee: null, customFields: {} }), config);
    expect(r.editable.assigneePn).toBeNull();
    expect(r.mismatches).toEqual([]);
  });
});

describe('canSaveEdit', () => {
  it('needs a change, non-empty trimmed text, summary <= 255, and not busy', () => {
    expect(canSaveEdit(base, base, config, false)).toBe(false);
    expect(canSaveEdit(base, { ...base, squad: 'Loki' }, config, false)).toBe(true);
    expect(canSaveEdit(base, { ...base, squad: 'Loki' }, config, true)).toBe(false);
    expect(canSaveEdit(base, { ...base, summary: '   ' }, config, false)).toBe(false);
    expect(canSaveEdit(base, { ...base, description: ' ' }, config, false)).toBe(false);
    expect(canSaveEdit(base, { ...base, summary: 'a'.repeat(256) }, config, false)).toBe(false);
    expect(canSaveEdit(base, { ...base, summary: 'a'.repeat(255) }, config, false)).toBe(true);
  });

  it('requires an Assignee (Req 28): cleared or blank Assignee disables Save', () => {
    expect(canSaveEdit(base, { ...base, assigneePn: null }, config, false)).toBe(false);
    expect(canSaveEdit(base, { ...base, assigneePn: '  ', summary: 'Lain' }, config, false)).toBe(false);
    expect(canSaveEdit(base, { ...base, assigneePn: '7654321' }, config, false)).toBe(true);
  });

  it('a ticket without Assignee in Jira starts empty with Save disabled until one is chosen', () => {
    const original = detailToEditable(detail({ assignee: null }), config);
    expect(original.assigneePn).toBeNull();
    expect(canSaveEdit(original, { ...original, summary: 'Baru' }, config, false)).toBe(false);
    expect(canSaveEdit(original, { ...original, assigneePn: '1234567' }, config, false)).toBe(true);
  });
});

describe('attachments on update (Req 39)', () => {
  it('canSaveEdit is enabled by a new image alone, but still needs the required fields and not busy', () => {
    expect(canSaveEdit(base, base, config, false, { newAttachmentCount: 1 })).toBe(true);
    expect(canSaveEdit(base, base, config, false, { newAttachmentCount: 0 })).toBe(false);
    expect(canSaveEdit(base, base, config, true, { newAttachmentCount: 1 })).toBe(false);
    expect(canSaveEdit(base, { ...base, assigneePn: null }, config, false, { newAttachmentCount: 2 })).toBe(false);
    expect(canSaveEdit(base, { ...base, summary: ' ' }, config, false, { newAttachmentCount: 2 })).toBe(false);
  });

  it('planSave calls updateIssue only when fields changed and not yet saved', () => {
    expect(planSave({ fieldsDirty: true, newCount: 2, fieldsSaved: false })).toEqual({ callUpdate: true, uploadCount: 2 });
    expect(planSave({ fieldsDirty: false, newCount: 2, fieldsSaved: false })).toEqual({ callUpdate: false, uploadCount: 2 });
    expect(planSave({ fieldsDirty: true, newCount: 1, fieldsSaved: true })).toEqual({ callUpdate: false, uploadCount: 1 });
  });

  it('saveOutcome: update failure stops, any failed upload stays, otherwise closes', () => {
    expect(saveOutcome({ updateOk: false, uploads: [] })).toBe('stayUpdateFailed');
    expect(saveOutcome({ updateOk: true, uploads: [{ ok: true }, { ok: false }] })).toBe('stayAttachFailed');
    expect(saveOutcome({ updateOk: true, uploads: [{ ok: true }] })).toBe('closeSaved');
    expect(saveOutcome({ updateOk: true, uploads: [] })).toBe('closeSaved');
  });

  it('remainingNewAttachments drops only the uploaded ones; canRetryUploads needs a failure', () => {
    const atts = [{ uri: 'a' }, { uri: 'b' }, { uri: 'c' }];
    expect(remainingNewAttachments(atts, [{ uri: 'a', ok: true }, { uri: 'b', ok: false }])).toEqual([{ uri: 'b' }, { uri: 'c' }]);
    expect(canRetryUploads([])).toBe(false);
    expect(canRetryUploads([{ uri: 'b' }])).toBe(true);
  });
});

describe('editFailureMessageKey', () => {
  it('maps 403 to the edit permission message and delegates the rest', () => {
    expect(editFailureMessageKey({ kind: 'http', status: 403, duplicateTitle: false }, 'HTTP 403: x').messageKey).toBe(
      EDIT_FORBIDDEN_KEY,
    );
    expect(editFailureMessageKey({ kind: 'network' }, 'x').messageKey).toBe('defect.error.network');
    expect(editFailureMessageKey({ kind: 'http', status: 401, duplicateTitle: false }, 'x').messageKey).toBe('defect.error.pat');
  });
});

describe('properties', () => {
  const text = fc.oneof(fc.string(), fc.constant(null), fc.constant(undefined), fc.integer());
  const detailArb = fc.record({
    summary: text,
    description: text,
    priority: text,
    assignee: fc.oneof(fc.constant(null), fc.record({ name: text, displayName: text })),
    customFields: fc.oneof(
      fc.constant(null),
      fc.dictionary(fc.constantFrom('customfield_1', 'customfield_2', 'customfield_3'), text),
    ),
  });

  it('detailToEditable never throws', () => {
    fc.assert(
      fc.property(detailArb, (o) => {
        const d = { ...detail(), ...o } as unknown as JiraIssueDetail;
        const e = detailToEditable(d, config);
        return typeof e.summary === 'string' && DEFECT_SQUADS.includes(e.squad as never);
      }),
      { numRuns: 100 },
    );
  });

  const editable = fc.record({
    summary: fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim() !== ''),
    description: fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim() !== ''),
    priority: fc.constantFrom('Highest', 'Medium', 'Low', 'Medium Effort - Medium Value'),
    squad: fc.constantFrom(...DEFECT_SQUADS),
    demand: fc.constantFrom(...DEFECT_DEMAND_OPTIONS),
    workingMonths: fc.constantFrom(...DEFECT_WORKING_MONTHS),
    assigneePn: fc.stringMatching(/^[0-9]{3,8}$/),
  });

  it('canSaveEdit is false without changes', () => {
    fc.assert(
      fc.property(editable, fc.boolean(), (o, busy) => canSaveEdit(o, { ...o }, config, busy) === false),
      { numRuns: 100 },
    );
  });

  // Validates: Requirements 28
  it('canSaveEdit is false whenever the edited Assignee is empty', () => {
    fc.assert(
      fc.property(
        editable,
        fc.constantFrom(null, '', '  '),
        fc.string({ minLength: 1, maxLength: 5 }),
        (o, empty, extra) => canSaveEdit(o, { ...o, assigneePn: empty, summary: `${o.summary}${extra}x` }, config, false) === false,
      ),
      { numRuns: 100 },
    );
  });

  // Validates: Requirements 39.4, 39.6
  it('planSave is correct for every combination', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.integer({ min: 0, max: 5 }), fc.boolean(), (fieldsDirty, newCount, fieldsSaved) => {
        const p = planSave({ fieldsDirty, newCount, fieldsSaved });
        return p.callUpdate === (fieldsDirty && !fieldsSaved) && p.uploadCount === newCount;
      }),
      { numRuns: 100 },
    );
  });

  // Validates: Requirements 39.3, 28
  it('canSaveEdit holds exactly when (changed or new image) and required fields valid and not busy', () => {
    const edit = fc.record({
      summary: fc.constantFrom('S', ' ', 'Lain', 'a'.repeat(256)),
      description: fc.constantFrom('D', ' ', 'Lain'),
      assigneePn: fc.constantFrom('1234567', null, '  ', '7654321'),
    });
    fc.assert(
      fc.property(edit, fc.integer({ min: 0, max: 5 }), fc.boolean(), fc.boolean(), (e, n, busy, fieldsSaved) => {
        const edited: TicketEditable = { ...base, ...e };
        const valid =
          edited.summary.trim() !== '' &&
          edited.summary.trim().length <= 255 &&
          edited.description.trim() !== '' &&
          (edited.assigneePn?.trim() ?? '') !== '';
        const dirty =
          edited.summary.trim() !== base.summary.trim() ||
          edited.description.trim() !== base.description.trim() ||
          (edited.assigneePn?.trim() ?? '') !== (base.assigneePn?.trim() ?? '');
        const expected = !busy && valid && ((!fieldsSaved && dirty) || n > 0);
        return canSaveEdit(base, edited, config, busy, { newAttachmentCount: n, fieldsSaved }) === expected;
      }),
      { numRuns: 100 },
    );
  });

  // Validates: Requirements 39.6
  it('remainingNewAttachments removes only successful uploads and keeps order', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.stringMatching(/^[a-f]{1,3}$/), { maxLength: 5 }),
        fc.array(fc.boolean(), { maxLength: 5 }),
        (uris, oks) => {
          const atts = uris.map((uri) => ({ uri }));
          const results = uris.map((uri, i) => ({ uri, ok: oks[i] ?? false }));
          const expected = uris.filter((_, i) => !(oks[i] ?? false));
          return JSON.stringify(remainingNewAttachments(atts, results).map((a) => a.uri)) === JSON.stringify(expected);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Validates: Requirements 39.5, 39.6, 39.7
  it('saveOutcome is consistent with its inputs', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.array(fc.record({ ok: fc.boolean() }), { maxLength: 5 }), (updateOk, uploads) => {
        const o = saveOutcome({ updateOk, uploads });
        if (!updateOk) return o === 'stayUpdateFailed';
        return uploads.every((u) => u.ok) ? o === 'closeSaved' : o === 'stayAttachFailed';
      }),
      { numRuns: 100 },
    );
  });

  it('canSaveEdit is true with a valid change', () => {
    fc.assert(
      fc.property(editable, fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim() !== ''), (o, extra) => {
        const changed = { ...o, summary: `${o.summary.trim()}${extra.trim()}X` };
        return canSaveEdit(o, changed, config, false) === true;
      }),
      { numRuns: 100 },
    );
  });
});
