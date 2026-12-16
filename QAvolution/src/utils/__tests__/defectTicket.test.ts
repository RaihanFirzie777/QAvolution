import fc from 'fast-check';
import {
  DEFECT_DEMAND_DEFAULT,
  DEFECT_DEMAND_OPTIONS,
  DEFECT_SQUADS,
  DEFECT_SQUAD_DEFAULT,
  DEFECT_WORKING_MONTHS,
} from '../../constants/defectJira';
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';
import {
  MAX_ATTACHMENTS,
  SEARCH_DEBOUNCE_MS,
  addAttachments,
  buildTicketRequest,
  buildUpdateFields,
  canAddAttachment,
  canSubmitTicket,
  currentWorkingMonth,
  defaultTicketConfig,
  emptyTicketForm,
  isDirtyEdit,
  isImageAsset,
  isTicketConfigComplete,
  resetAfterCreate,
  searchGate,
  ticketBlockReason,
  ticketFailureMessage,
  validateTicketForm,
  type TicketConfig,
  type TicketEditable,
  type TicketForm,
} from '../defectTicket';

const RUNS = { numRuns: 100 };

const NAMES = ['Highest', 'Critical', 'Medium', 'Low', 'Medium Effort - Medium Value'];
const fullConfig: TicketConfig = {
  issueTypeName: 'Defect Task',
  squadFieldId: 'customfield_12345',
  demandFieldId: 'cf_demand',
  workingMonthsFieldId: 'cf_months',
  priorityNames: ['Highest', 'Critical', 'Medium', 'Low'],
  extraFields: { customfield_999: 'x' },
};

const okForm = (over: Partial<TicketForm> = {}): TicketForm => ({
  ...emptyTicketForm(),
  sitKey: 'SQABRIMO26-1',
  sitInput: 'SQABRIMO26-1',
  sitTitle: 'SIT',
  summary: 'Judul',
  description: 'Isi',
  assigneePn: '1234567',
  assigneeName: 'Budi',
  ...over,
});

const textArb = fc.string({ maxLength: 40 });
const nonBlank = fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim() !== '');
const formArb: fc.Arbitrary<TicketForm> = fc.record({
  sitInput: textArb,
  sitKey: fc.option(nonBlank, { nil: null }),
  sitTitle: textArb,
  summary: fc.string({ maxLength: 300 }),
  priority: fc.oneof(fc.constantFrom(...NAMES), nonBlank),
  squad: fc.constantFrom(...DEFECT_SQUADS),
  demand: fc.constantFrom(...DEFECT_DEMAND_OPTIONS),
  workingMonths: fc.constantFrom(...DEFECT_WORKING_MONTHS),
  assigneePn: fc.option(textArb, { nil: null }),
  assigneeName: fc.option(textArb, { nil: null }),
  attachments: fc.array(fc.record({ uri: fc.webUrl() }), { maxLength: 5 }),
  description: textArb,
});
const configArb: fc.Arbitrary<TicketConfig> = fc.record({
  issueTypeName: fc.constantFrom('', ' ', 'Defect Task'),
  squadFieldId: fc.constantFrom('', ' ', 'customfield_1'),
  demandFieldId: fc.constantFrom(null, 'cf_demand'),
  workingMonthsFieldId: fc.constantFrom(null, 'cf_months'),
  priorityNames: fc.constant(['Highest', 'Critical', 'Medium', 'Low']),
  extraFields: fc.constant({}),
});

describe('defectTicket examples', () => {
  it('default config reads constants (empty until user fills them)', () => {
    const c = defaultTicketConfig();
    expect(c.issueTypeName).toBe('Defect Task');
    expect(isTicketConfigComplete(c)).toBe(false);
  });

  it('config is complete with issue type and Squad field alone (no Priority mapping needed)', () => {
    expect(isTicketConfigComplete({ ...fullConfig, priorityNames: [] })).toBe(true);
    expect(isTicketConfigComplete({ ...fullConfig, squadFieldId: ' ' })).toBe(false);
  });

  it('empty form has defaults', () => {
    const f = emptyTicketForm();
    expect(f.priority).toBe('Medium');
    expect(emptyTicketForm(new Date(), 'High').priority).toBe('High');
    expect(f.squad).toBe(DEFECT_SQUAD_DEFAULT);
    expect(f.sitKey).toBeNull();
    expect(validateTicketForm(f)).toEqual(['sit', 'summary', 'description', 'assignee']);
  });

  it('rejects summary over 255 after trim, accepts exactly 255', () => {
    expect(validateTicketForm(okForm({ summary: 'a'.repeat(256) }))).toEqual(['summary']);
    expect(validateTicketForm(okForm({ summary: `  ${'a'.repeat(255)}  ` }))).toEqual([]);
  });

  it('ticketBlockReason order', () => {
    expect(ticketBlockReason(emptyTicketForm(), defaultTicketConfig())).toBe('config');
    expect(ticketBlockReason(emptyTicketForm(), fullConfig)).toBe('sit');
    expect(ticketBlockReason(okForm({ summary: ' ' }), fullConfig)).toBe('summary');
    expect(ticketBlockReason(okForm({ description: '' }), fullConfig)).toBe('description');
    expect(ticketBlockReason(okForm({ assigneePn: null }), fullConfig)).toBe('assignee');
    expect(ticketBlockReason(okForm({ assigneePn: '  ' }), fullConfig)).toBe('assignee');
    expect(ticketBlockReason(okForm(), fullConfig)).toBeNull();
  });

  it('Assignee is required: canSubmitTicket is false without a chosen Assignee', () => {
    expect(canSubmitTicket(okForm({ assigneePn: null, assigneeName: null }), fullConfig)).toBe(false);
    expect(canSubmitTicket(okForm({ assigneePn: ' ' }), fullConfig)).toBe(false);
    expect(validateTicketForm(okForm({ assigneePn: null }))).toEqual(['assignee']);
  });

  it('canSubmitTicket is false while busy', () => {
    expect(canSubmitTicket(okForm(), fullConfig)).toBe(true);
    expect(canSubmitTicket(okForm(), fullConfig, true)).toBe(false);
  });

  it('buildTicketRequest uses the Jira Priority name as is, squad and always carries the trimmed assignee', () => {
    const req = buildTicketRequest(
      okForm({ priority: 'Low', squad: 'Evos', summary: ' S ', description: ' D ', workingMonths: '3-Mar' }),
      fullConfig,
    );
    expect(req).toEqual({
      parentKey: 'SQABRIMO26-1',
      issueTypeName: 'Defect Task',
      summary: 'S',
      description: 'D',
      priorityName: 'Low',
      assigneePn: '1234567',
      extraFields: { customfield_999: 'x', customfield_12345: { value: 'Evos' }, cf_months: { value: '3-Mar' } },
    });
    expect(buildTicketRequest(okForm({ assigneePn: ' 7654321 ' }), fullConfig).assigneePn).toBe('7654321');
  });

  it('currentWorkingMonth uses the local month index; empty form defaults to None and this month', () => {
    expect(currentWorkingMonth(new Date(2026, 0, 31))).toBe('1-Jan');
    expect(currentWorkingMonth(new Date(2026, 11, 1))).toBe('12-Dec');
    const f = emptyTicketForm(new Date(2026, 4, 10));
    expect(f.demand).toBe(DEFECT_DEMAND_DEFAULT);
    expect(f.workingMonths).toBe('5-May');
    expect(resetAfterCreate({ ...f, demand: 'Agile', workingMonths: '1-Jan' }, new Date(2026, 4, 10))).toMatchObject({
      demand: 'None',
      workingMonths: '5-May',
    });
  });

  it('buildTicketRequest adds Demand only when set and field known; skips fields without id', () => {
    const agile = buildTicketRequest(okForm({ demand: 'Agile', workingMonths: '2-Feb' }), fullConfig);
    expect(agile.extraFields?.cf_demand).toEqual({ value: 'Agile' });
    expect(agile.extraFields?.cf_months).toEqual({ value: '2-Feb' });
    const none = buildTicketRequest(okForm({ demand: 'None' }), fullConfig);
    expect('cf_demand' in (none.extraFields ?? {})).toBe(false);
    const noIds = buildTicketRequest(okForm({ demand: 'Agile' }), {
      ...fullConfig,
      demandFieldId: null,
      workingMonthsFieldId: null,
    });
    expect(Object.keys(noIds.extraFields ?? {}).sort()).toEqual(['customfield_12345', 'customfield_999']);
  });

  it('canSubmitTicket does not depend on demand or workingMonths', () => {
    for (const demand of DEFECT_DEMAND_OPTIONS) {
      expect(canSubmitTicket(okForm({ demand, workingMonths: '1-Jan' }), fullConfig)).toBe(true);
    }
  });

  it('buildUpdateFields contains only changed fields with the right shapes', () => {
    const orig: TicketEditable = {
      summary: 'S',
      description: 'D',
      priority: 'Medium',
      squad: 'Dawn',
      demand: 'Agile',
      workingMonths: '1-Jan',
      assigneePn: '123',
    };
    expect(buildUpdateFields(orig, { ...orig, summary: ' S ' }, fullConfig)).toEqual({});
    // Assignee tidak pernah dihapus (Req 28): hasil edit kosong tidak menghasilkan { name: null }.
    expect(buildUpdateFields(orig, { ...orig, assigneePn: null }, fullConfig)).toEqual({});
    expect(buildUpdateFields(orig, { ...orig, assigneePn: '  ' }, fullConfig)).toEqual({});
    expect(isDirtyEdit(orig, { ...orig, summary: ' S ' })).toBe(false);
    expect(
      buildUpdateFields(
        orig,
        { ...orig, summary: 'S2', description: 'D2', priority: 'Low', assigneePn: '999', squad: 'Ace', demand: 'None', workingMonths: '2-Feb' },
        fullConfig,
      ),
    ).toEqual({
      summary: 'S2',
      description: 'D2',
      priority: { name: 'Low' },
      assignee: { name: '999' },
      customfield_12345: { value: 'Ace' },
      cf_demand: null,
      cf_months: { value: '2-Feb' },
    });
    expect(buildUpdateFields(orig, { ...orig, assigneePn: ' 456 ', demand: 'Waterfall' }, fullConfig)).toEqual({
      assignee: { name: '456' },
      cf_demand: { value: 'Waterfall' },
    });
    expect(
      buildUpdateFields(orig, { ...orig, demand: 'None', workingMonths: '2-Feb' }, { ...fullConfig, demandFieldId: null, workingMonthsFieldId: null }),
    ).toEqual({});
  });

  it('isImageAsset by mime or extension', () => {
    expect(isImageAsset({ mimeType: 'image/png' })).toBe(true);
    expect(isImageAsset({ name: 'a.HEIC' })).toBe(true);
    expect(isImageAsset({ uri: 'file:///x/a.webp?v=1' })).toBe(true);
    expect(isImageAsset({ name: 'a.pdf', mimeType: 'application/pdf' })).toBe(false);
    expect(isImageAsset({})).toBe(false);
  });

  it('addAttachments rejects non-images, duplicates and over limit', () => {
    const cur = [{ uri: 'a.png' }];
    const r = addAttachments(cur, [{ uri: 'a.png' }, { uri: 'b.txt' }, { uri: 'c.jpg' }]);
    expect(r.next.map((a) => a.uri)).toEqual(['a.png', 'c.jpg']);
    expect(r.rejectedNonImage).toBe(1);
    expect(r.rejectedOverLimit).toBe(0);
    const many = addAttachments([], Array.from({ length: 7 }, (_, i) => ({ uri: `${i}.png` })));
    expect(many.next).toHaveLength(MAX_ATTACHMENTS);
    expect(many.rejectedOverLimit).toBe(2);
    expect(canAddAttachment(4)).toBe(true);
    expect(canAddAttachment(5)).toBe(false);
  });

  it('searchGate', () => {
    expect(SEARCH_DEBOUNCE_MS).toBe(400);
    expect(searchGate('  ab ')).toEqual({ ok: false, term: 'ab' });
    expect(searchGate(' abc ')).toEqual({ ok: true, term: 'abc' });
  });

  it('ticketFailureMessage maps causes without leaking detail of known causes', () => {
    const http = { kind: 'http', status: 400, duplicateTitle: false } as const;
    expect(ticketFailureMessage(http, JIRA_CLIENT_MESSAGES.assigneeNotFound).messageKey).toBe('defect.error.assignee');
    expect(ticketFailureMessage(http, JIRA_CLIENT_MESSAGES.parentNotSubTask).messageKey).toBe('defect.error.parent');
    expect(ticketFailureMessage(http, JIRA_CLIENT_MESSAGES.requiredFieldMissing).messageKey).toBe('defect.error.requiredField');
    expect(ticketFailureMessage({ kind: 'network' }, 'x').messageKey).toBe('defect.error.network');
    expect(ticketFailureMessage({ kind: 'http', status: 401, duplicateTitle: false }, 'x').messageKey).toBe('defect.error.pat');
    expect(ticketFailureMessage(http, JIRA_CLIENT_MESSAGES.patMissing).messageKey).toBe('defect.pat.missing');
  });

  it('ticketFailureMessage reports an invalid Priority', () => {
    const http = { kind: 'http', status: 400, duplicateTitle: false } as const;
    expect(ticketFailureMessage(http, `HTTP 400: ${JIRA_CLIENT_MESSAGES.priorityInvalid}`)).toEqual({
      messageKey: 'defect.ticket.error.priority',
      detail: null,
    });
  });
});

describe('defectTicket properties', () => {
  // Validates: Requirements 17.9, 17.14
  it('canSubmitTicket true iff required fields filled, config complete, not busy', () => {
    fc.assert(
      fc.property(formArb, configArb, fc.boolean(), (form, config, busy) => {
        const expected =
          !busy &&
          form.sitKey !== null &&
          form.sitKey.trim() !== '' &&
          form.summary.trim() !== '' &&
          form.summary.trim().length <= 255 &&
          form.description.trim() !== '' &&
          form.assigneePn !== null &&
          form.assigneePn.trim() !== '' &&
          config.issueTypeName.trim() !== '' &&
          config.squadFieldId.trim() !== '';
        expect(canSubmitTicket(form, config, busy)).toBe(expected);
        expect(ticketBlockReason(form, config) === null).toBe(canSubmitTicket(form, config, false));
      }),
      RUNS,
    );
  });

  // Validates: Requirements 21.1, 21.3, 19.5
  it('buildTicketRequest never has Demand when None and always has Working Months when the field exists', () => {
    fc.assert(
      fc.property(formArb, (form) => {
        const req = buildTicketRequest(form, fullConfig);
        if (form.demand === 'None') expect('cf_demand' in (req.extraFields ?? {})).toBe(false);
        else expect(req.extraFields?.cf_demand).toEqual({ value: form.demand });
        expect(req.extraFields?.cf_months).toEqual({ value: form.workingMonths });
        const bare = buildTicketRequest(form, { ...fullConfig, demandFieldId: null, workingMonthsFieldId: null });
        expect('cf_demand' in (bare.extraFields ?? {})).toBe(false);
        expect('cf_months' in (bare.extraFields ?? {})).toBe(false);
      }),
      RUNS,
    );
  });

  // Validates: Requirements 21.4, 19.5
  it('buildUpdateFields is empty exactly when nothing changed and lists only changed fields', () => {
    const editableArb: fc.Arbitrary<TicketEditable> = fc.record({
      summary: fc.constantFrom('A', 'B'),
      description: fc.constantFrom('X', 'Y'),
      priority: fc.constantFrom(...NAMES),
      squad: fc.constantFrom(...DEFECT_SQUADS),
      demand: fc.constantFrom(...DEFECT_DEMAND_OPTIONS),
      workingMonths: fc.constantFrom(...DEFECT_WORKING_MONTHS),
      assigneePn: fc.constantFrom(null, '1', '2'),
    });
    fc.assert(
      fc.property(editableArb, editableArb, (a, b) => {
        const out = buildUpdateFields(a, b, fullConfig);
        // An emptied assignee never produces an update field, so it counts as "no change" here.
        const dirtyForUpdate = isDirtyEdit(a, { ...b, assigneePn: b.assigneePn ?? a.assigneePn });
        expect(Object.keys(out).length === 0).toBe(!dirtyForUpdate);
        expect('summary' in out).toBe(a.summary !== b.summary);
        expect('description' in out).toBe(a.description !== b.description);
        expect('priority' in out).toBe(a.priority !== b.priority);
        expect('assignee' in out).toBe(b.assigneePn !== null && a.assigneePn !== b.assigneePn);
        expect(out.assignee).not.toEqual({ name: null });
        expect('customfield_12345' in out).toBe(a.squad !== b.squad);
        expect('cf_demand' in out).toBe(a.demand !== b.demand);
        expect('cf_months' in out).toBe(a.workingMonths !== b.workingMonths);
        expect(buildUpdateFields(a, a, fullConfig)).toEqual({});
      }),
      RUNS,
    );
  });

  // Validates: Requirements 28.4
  it('buildUpdateFields never clears the assignee even though isDirtyEdit reports a change', () => {
    const a: TicketEditable = {
      summary: 'A',
      description: 'X',
      priority: NAMES[0],
      squad: DEFECT_SQUADS[0],
      demand: DEFECT_DEMAND_OPTIONS[0],
      workingMonths: DEFECT_WORKING_MONTHS[0],
      assigneePn: '1',
    };
    const b: TicketEditable = { ...a, assigneePn: null };
    // The assignee is never removed (Req 28.4): the form is dirty, but there is nothing to send.
    expect(isDirtyEdit(a, b)).toBe(true);
    expect(buildUpdateFields(a, b, fullConfig)).toEqual({});
  });

  // Validates: Requirements 17.12
  it('resetAfterCreate keeps Task SIT, restores defaults, clears the rest', () => {
    fc.assert(
      fc.property(formArb, (form) => {
        const r = resetAfterCreate(form);
        expect(r.demand).toBe('None');
        expect(r.workingMonths).toBe(currentWorkingMonth(new Date()));
        expect(r.sitInput).toBe(form.sitInput);
        expect(r.sitKey).toBe(form.sitKey);
        expect(r.sitTitle).toBe(form.sitTitle);
        expect(r.priority).toBe('Medium');
        expect(r.squad).toBe('Dawn');
        expect(r.summary).toBe('');
        expect(r.description).toBe('');
        expect(r.assigneePn).toBeNull();
        expect(r.assigneeName).toBeNull();
        expect(r.attachments).toEqual([]);
      }),
      RUNS,
    );
  });

  // Validates: Requirements 28
  it('buildTicketRequest always carries the assignee for a valid form', () => {
    fc.assert(
      fc.property(formArb.filter((f) => f.assigneePn !== null && f.assigneePn.trim() !== ''), (form) => {
        const req = buildTicketRequest(form, fullConfig);
        expect(req.assigneePn).toBe(form.assigneePn?.trim());
        expect(req.assigneePn).not.toBe('');
      }),
      RUNS,
    );
  });

  // Validates: Requirements 17.5, 17.6, 17.8, 17.10
  it('buildTicketRequest has parent and Squad {value}, carries the trimmed assignee, does not mutate form', () => {
    fc.assert(
      fc.property(formArb, (form) => {
        const before = JSON.stringify(form);
        const req = buildTicketRequest(form, fullConfig);
        expect(JSON.stringify(form)).toBe(before);
        expect(req.parentKey).toBe(form.sitKey ?? '');
        expect(req.extraFields?.[fullConfig.squadFieldId]).toEqual({ value: form.squad });
        expect(req.extraFields?.customfield_999).toBe('x');
        expect(req.priorityName).toBe(form.priority.trim());
        expect(req.assigneePn).toBe(form.assigneePn?.trim() ?? '');
      }),
      RUNS,
    );
  });

  // Validates: Requirements 17.10
  it('addAttachments never exceeds 5, keeps only images, no duplicate uri', () => {
    const asset = fc.record({
      uri: fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h').chain((s) =>
        fc.constantFrom('.png', '.jpg', '.pdf', '.txt').map((e) => `${s}${e}`),
      ),
    });
    fc.assert(
      fc.property(fc.array(asset, { maxLength: 8 }), fc.array(asset, { maxLength: 12 }), (cur, picked) => {
        const start = addAttachments([], cur).next;
        const r = addAttachments(start, picked);
        expect(r.next.length).toBeLessThanOrEqual(MAX_ATTACHMENTS);
        expect(r.next.every((a) => isImageAsset(a))).toBe(true);
        expect(new Set(r.next.map((a) => a.uri)).size).toBe(r.next.length);
        expect(r.next.slice(0, start.length)).toEqual(start);
      }),
      RUNS,
    );
  });

  // Validates: Requirements 17.7
  it('searchGate ok iff trimmed length >= 3', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 12 }), (q) => {
        const g = searchGate(q);
        expect(g.term).toBe(q.trim());
        expect(g.ok).toBe(q.trim().length >= 3);
      }),
      RUNS,
    );
  });
});
