// Phase 10 Part 3 (revisi) task 17.2: tes murni dan properti untuk utils/defectTicketFlow.
import fc from 'fast-check';
import {
  applyRetryResults,
  attachmentFailureCount,
  buildOutcome,
  countFailedUploads,
  fieldNoteText,
  missingFieldNotes,
  retryTargets,
  sanitizeReason,
  sendAttachments,
  resultBackAction,
  uniqueReasons,
  type AttachmentSender,
  type UploadResult,
} from '../defectTicketFlow';
import { defaultTicketConfig } from '../defectTicket';

const RUNS = { numRuns: 100 };

const up = (uri: string, ok: boolean, message = ''): UploadResult => ({
  uri,
  name: `${uri}.jpg`,
  mimeType: 'image/jpeg',
  ok,
  message: ok ? '' : message,
});

const uploadArb = fc.record({
  uri: fc.string({ minLength: 1, maxLength: 6 }),
  ok: fc.boolean(),
  message: fc.string({ maxLength: 40 }),
});

describe('buildOutcome', () => {
  it('counts failed uploads, keeps the key, and records the cause per failed attachment', () => {
    const o = buildOutcome('ABC-1', [up('a', true), up('b', false, 'HTTP 403: Forbidden'), up('c', false, 'HTTP 500: x')]);
    expect(o.key).toBe('ABC-1');
    expect(o.attachmentTotal).toBe(3);
    expect(o.attachmentFailed).toBe(2);
    expect(o.failedAttachments).toEqual([
      { uri: 'b', name: 'b.jpg', mimeType: 'image/jpeg', message: 'HTTP 403: Forbidden' },
      { uri: 'c', name: 'c.jpg', mimeType: 'image/jpeg', message: 'HTTP 500: x' },
    ]);
    expect(attachmentFailureCount(o)).toBe(2);
  });

  it('has no failure note when nothing failed or nothing was attached', () => {
    expect(attachmentFailureCount(buildOutcome('ABC-1', []))).toBeNull();
    expect(attachmentFailureCount(buildOutcome('ABC-1', [up('a', true), up('b', true)]))).toBeNull();
  });

  it('property: failed + succeeded equals total', () => {
    fc.assert(
      fc.property(fc.array(uploadArb, { maxLength: 5 }), (uploads) => {
        const o = buildOutcome('K-1', uploads);
        expect(o.attachmentTotal).toBe(uploads.length);
        expect(o.attachmentFailed).toBe(countFailedUploads(uploads));
        expect(o.failedAttachments).toHaveLength(o.attachmentFailed);
        expect(o.attachmentFailed + uploads.filter((u) => u.ok).length).toBe(uploads.length);
      }),
      RUNS,
    );
  });
});

describe('uniqueReasons', () => {
  const f = (message: string) => ({ uri: message, message });

  it('keeps unique reasons in order, skips empty, and caps at 3 lines', () => {
    const failed = [f('HTTP 403: a'), f('HTTP 403: a'), f(''), f('HTTP 500: b'), f('HTTP 404: c'), f('HTTP 400: d')];
    expect(uniqueReasons(failed)).toEqual(['HTTP 403: a', 'HTTP 500: b', 'HTTP 404: c']);
  });

  it('never leaks a bearer token', () => {
    const out = uniqueReasons([f('HTTP 401: Authorization Bearer abc.DEF-123_xyz rejected')]);
    expect(out.join(' ')).not.toMatch(/abc\.DEF/);
    expect(sanitizeReason('Bearer secret123')).toBe('');
  });

  it('property: at most 3, all unique, none empty, none longer than 140', () => {
    fc.assert(
      fc.property(fc.array(fc.string({ maxLength: 200 }), { maxLength: 12 }), (msgs) => {
        const out = uniqueReasons(msgs.map(f));
        expect(out.length).toBeLessThanOrEqual(3);
        expect(new Set(out).size).toBe(out.length);
        for (const r of out) {
          expect(r).not.toBe('');
          expect(r.length).toBeLessThanOrEqual(140);
        }
      }),
      RUNS,
    );
  });
});

describe('retry of failed attachments', () => {
  it('retryTargets lists only the failed attachments', () => {
    const o = buildOutcome('ABC-1', [up('a', true), up('b', false, 'HTTP 403: x'), up('c', true)]);
    expect(retryTargets(o.failedAttachments)).toEqual([{ uri: 'b', name: 'b.jpg', mimeType: 'image/jpeg' }]);
  });

  it('sendAttachments sends only the given items and records message or thrown failure', async () => {
    const sent: string[] = [];
    const send: AttachmentSender = async (file) => {
      sent.push(file.uri);
      if (file.uri === 'bad') return { ok: false, message: 'HTTP 403: no' };
      if (file.uri === 'boom') throw new Error('x');
      return { ok: true };
    };
    const items = ['good', 'bad', 'boom'].map((uri) => ({ uri, name: `${uri}.jpg`, mimeType: 'image/jpeg' }));
    const res = await sendAttachments(send, items);
    expect(sent).toEqual(['good', 'bad', 'boom']);
    expect(res.map((r) => [r.uri, r.ok, r.message])).toEqual([
      ['good', true, ''],
      ['bad', false, 'HTTP 403: no'],
      ['boom', false, ''],
    ]);
  });

  it('retry resends only the failed ones and updates the failed list and causes', async () => {
    const first = buildOutcome('ABC-1', [up('a', true), up('b', false, 'HTTP 403: x'), up('c', false, 'HTTP 500: y')]);
    const sent: string[] = [];
    const send: AttachmentSender = async (file) => {
      sent.push(file.uri);
      return file.uri === 'b' ? { ok: true } : { ok: false, message: 'HTTP 502: z' };
    };
    const results = await sendAttachments(send, retryTargets(first.failedAttachments));
    expect(sent).toEqual(['b', 'c']); // 'a' sudah berhasil dan tidak dikirim ulang
    const next = applyRetryResults(first, results);
    expect(next.key).toBe('ABC-1');
    expect(next.attachmentTotal).toBe(3);
    expect(next.attachmentFailed).toBe(1);
    expect(next.failedAttachments.map((f) => [f.uri, f.message])).toEqual([['c', 'HTTP 502: z']]);
  });

  it('property: a fully successful retry clears the failed list; failures never exceed the previous count', () => {
    fc.assert(
      fc.property(fc.array(uploadArb, { maxLength: 6 }), fc.func(fc.boolean()), (uploads, okFor) => {
        const first = buildOutcome('K-1', uploads);
        const results = retryTargets(first.failedAttachments).map((t) => up(t.uri, okFor(t.uri)));
        const next = applyRetryResults(first, results);
        expect(next.attachmentTotal).toBe(first.attachmentTotal);
        expect(next.attachmentFailed).toBeLessThanOrEqual(first.attachmentFailed);
        expect(applyRetryResults(first, results.map((r) => ({ ...r, ok: true }))).failedAttachments).toEqual([]);
      }),
      RUNS,
    );
  });
});

describe('missingFieldNotes', () => {
  it('shows notes only for fields whose id is null in a discovered config', () => {
    expect(missingFieldNotes(null)).toEqual({ demand: false, workingMonths: false });
    const base = defaultTicketConfig();
    expect(missingFieldNotes({ ...base, demandFieldId: null, workingMonthsFieldId: 'customfield_1' })).toEqual({
      demand: true,
      workingMonths: false,
    });
    expect(missingFieldNotes({ ...base, demandFieldId: 'customfield_2', workingMonthsFieldId: null })).toEqual({
      demand: false,
      workingMonths: true,
    });
  });
});

describe('fieldNoteText', () => {
  const labels = { notFound: 'Field tidak ditemukan di Jira', nearNames: (n: string) => `Nama terdekat: ${n}` };

  it('is null when the field exists, plain note without near names, note plus names otherwise', () => {
    expect(fieldNoteText(false, ['A'], labels)).toBeNull();
    expect(fieldNoteText(true, undefined, labels)).toBe('Field tidak ditemukan di Jira');
    expect(fieldNoteText(true, [], labels)).toBe('Field tidak ditemukan di Jira');
    expect(fieldNoteText(true, ['Demand Planning', 'Metodologi Uji'], labels)).toBe(
      'Field tidak ditemukan di Jira Nama terdekat: Demand Planning, Metodologi Uji',
    );
    expect(fieldNoteText(true, ['A', 'B', 'C', 'D'], labels)).toContain('A, B, C');
    expect(fieldNoteText(true, ['A', 'B', 'C', 'D'], labels)).not.toContain('D');
  });

  // Validates: Requirements 27.3
  it('always starts with the not-found text when missing and includes every shown near name', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.array(fc.string({ maxLength: 12 }), { maxLength: 5 }), (missing, names) => {
        const text = fieldNoteText(missing, names, labels);
        if (!missing) return text === null;
        const shown = names.map((n) => n.trim()).filter((n) => n !== '').slice(0, 3);
        return text !== null && text.startsWith(labels.notFound) && shown.every((n) => text.includes(n));
      }),
      RUNS,
    );
  });
});

describe('resultBackAction', () => {
  it('ignores while busy, confirms on the result page, closes the form otherwise', () => {
    expect(resultBackAction({ hasResult: true, busy: true })).toBe('ignore');
    expect(resultBackAction({ hasResult: false, busy: true })).toBe('ignore');
    expect(resultBackAction({ hasResult: true, busy: false })).toBe('confirmFinish');
    expect(resultBackAction({ hasResult: false, busy: false })).toBe('closeForm');
  });

  it('property: busy always ignores', () => {
    fc.assert(fc.property(fc.boolean(), (hasResult) => resultBackAction({ hasResult, busy: true }) === 'ignore'), RUNS);
  });

  it('property: a result while idle always confirms finish', () => {
    fc.assert(
      fc.property(fc.constant(null), () => resultBackAction({ hasResult: true, busy: false }) === 'confirmFinish'),
      RUNS,
    );
  });

  it('property: without a result it ignores while busy and otherwise lets the page decide', () => {
    fc.assert(
      fc.property(fc.boolean(), (busy) => resultBackAction({ hasResult: false, busy }) === (busy ? 'ignore' : 'closeForm')),
      RUNS,
    );
  });
});
