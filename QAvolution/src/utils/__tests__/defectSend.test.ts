import fc from 'fast-check';
import { SEVERITIES, type DefectDraft, type Severity } from '../defectDraft';
import { groupStatus, hasJiraKey, type DefectGroup } from '../defectGroup';
import {
  attachmentPlan,
  isSendConfigComplete,
  progressPercent,
  progressVars,
  sendFailure,
  sendReadiness,
  sendSummary,
  unexpectedSendFailure,
  type DefectSendConfig,
} from '../defectSend';
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';

// Phase 10 Part 3 revisi, task 11.3: logika murni langkah Kirim.

const FULL: DefectSendConfig = {
  issueTypeName: 'Defect Task',
  priorityMap: { '1-Critical': 'Highest', '2-High': 'High', '3-Medium': 'Medium', '4-Low': 'Low' },
};

function draft(over: Partial<DefectDraft> = {}): DefectDraft {
  // Tanpa field lama (projectId, sitTaskKey) agar tes tetap valid setelah field itu dihapus.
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
  } as DefectDraft;
}

function group(defects: DefectDraft[]): DefectGroup {
  return {
    id: 'g1',
    title: 'Login gagal',
    sitTaskKey: 'BRIMO25-100',
    sitTaskTitle: 'SIT Login',
    source: 'manual',
    createdAt: '2026-10-20T00:00:00.000Z',
    updatedAt: '2026-10-20T00:00:00.000Z',
    defects,
  };
}

describe('isSendConfigComplete and sendReadiness', () => {
  it('requires issueTypeName and a Priority for every Severity (Requirement 6.8)', () => {
    expect(isSendConfigComplete(FULL)).toBe(true);
    expect(isSendConfigComplete({ ...FULL, issueTypeName: '  ' })).toBe(false);
    expect(isSendConfigComplete({ ...FULL, priorityMap: { ...FULL.priorityMap, '4-Low': '' } })).toBe(false);
  });

  it('blocks on config first, then nothing pending, then busy', () => {
    const empty = { ...FULL, issueTypeName: '' };
    expect(sendReadiness({ pendingCount: 2, busy: false, config: FULL })).toEqual({ canSend: true, block: null });
    expect(sendReadiness({ pendingCount: 0, busy: true, config: empty })).toEqual({ canSend: false, block: 'config' });
    expect(sendReadiness({ pendingCount: 0, busy: true, config: FULL })).toEqual({ canSend: false, block: 'empty' });
    expect(sendReadiness({ pendingCount: 1, busy: true, config: FULL })).toEqual({ canSend: false, block: 'busy' });
  });

  it('property: can send exactly when something is pending, not busy, and config is complete', () => {
    /** **Validates: Requirements 6.4, 6.6, 6.8** */
    const priority = fc.constantFrom('', ' ', 'High');
    const config = fc.record({
      issueTypeName: fc.constantFrom('', '  ', 'Defect Task'),
      priorityMap: fc.record(
        Object.fromEntries(SEVERITIES.map((s) => [s, priority])) as Record<Severity, fc.Arbitrary<string>>,
      ),
    });
    fc.assert(
      fc.property(fc.integer({ min: -2, max: 20 }), fc.boolean(), config, (pendingCount, busy, cfg) => {
        const complete = cfg.issueTypeName.trim() !== '' && SEVERITIES.every((s) => cfg.priorityMap[s].trim() !== '');
        const r = sendReadiness({ pendingCount, busy, config: cfg });
        return r.canSend === (complete && pendingCount > 0 && !busy) && (r.canSend ? r.block === null : r.block !== null);
      }),
      { numRuns: 200 },
    );
  });
});

describe('progress', () => {
  it('clamps n of total', () => {
    expect(progressVars(2, 5)).toEqual({ n: 2, total: 5 });
    expect(progressVars(0, 0)).toEqual({ n: 1, total: 1 });
    expect(progressVars(9, 3)).toEqual({ n: 3, total: 3 });
    expect(progressPercent(1, 4)).toBe(25);
  });

  it('property: percent stays between 0 and 100 and n never exceeds total', () => {
    /** **Validates: Requirements 6.2** */
    fc.assert(
      fc.property(fc.integer({ min: -50, max: 500 }), fc.integer({ min: -50, max: 500 }), (n, total) => {
        const v = progressVars(n, total);
        const p = progressPercent(n, total);
        return v.n >= 1 && v.n <= v.total && p > 0 && p <= 100;
      }),
      { numRuns: 200 },
    );
  });
});

describe('attachmentPlan', () => {
  it('prefers the local file, then a downloadable URL', () => {
    expect(attachmentPlan(draft())).toEqual({ kind: 'none' });
    expect(attachmentPlan(draft({ screenshotUri: 'file:///a.png', screenshotUrl: 'https://x/a.png' }))).toEqual({
      kind: 'local',
      uri: 'file:///a.png',
    });
    expect(attachmentPlan(draft({ screenshotUrl: ' https://x/a.png ' }))).toEqual({ kind: 'url', url: 'https://x/a.png' });
    expect(attachmentPlan(draft({ screenshotUrl: 'ftp://x/a.png' }))).toEqual({ kind: 'invalid' });
    expect(attachmentPlan(draft({ screenshotUrl: '   ' }))).toEqual({ kind: 'none' });
  });
});

describe('sendFailure', () => {
  it('names the defect, the cause, and the count created (Requirement 6.3)', () => {
    const http400 = { kind: 'http' as const, status: 400, duplicateTitle: false };
    expect(sendFailure('DF-03', 2, http400, `HTTP 400: ${JIRA_CLIENT_MESSAGES.assigneeNotFound}`)).toEqual({
      defectId: 'DF-03',
      done: 2,
      messageKey: 'defect.error.assignee',
      detail: null,
    });
    expect(sendFailure('DF-01', 0, { kind: 'network' }, JIRA_CLIENT_MESSAGES.network).messageKey).toBe('defect.error.network');
    expect(sendFailure('DF-01', 0, http400, `HTTP 400: ${JIRA_CLIENT_MESSAGES.parentNotSubTask}`).messageKey).toBe(
      'defect.error.parent',
    );
    expect(sendFailure('DF-01', 0, http400, `HTTP 400: ${JIRA_CLIENT_MESSAGES.requiredFieldMissing}`).messageKey).toBe(
      'defect.error.requiredField',
    );
    expect(
      sendFailure('DF-01', 0, { kind: 'http', status: 401, duplicateTitle: false }, 'HTTP 401: x').messageKey,
    ).toBe('defect.error.pat');
    expect(unexpectedSendFailure(null, -1)).toEqual({ defectId: null, done: 0, messageKey: 'defect.error.generic', detail: null });
  });
});

describe('sendSummary', () => {
  it('lists created keys in order with failed attachment notes', () => {
    const g = group([
      draft({ jiraKey: 'BRIMO25-1' }),
      draft({ defectId: 'DF-02', jiraKey: 'BRIMO25-2', attachmentNote: 'Lampiran gagal' }),
    ]);
    expect(sendSummary(g)).toEqual({
      items: [
        { defectId: 'DF-01', key: 'BRIMO25-1', attachmentFailed: false },
        { defectId: 'DF-02', key: 'BRIMO25-2', attachmentFailed: true },
      ],
      created: 2,
      attachmentFailed: 1,
      allCreated: true,
    });
    expect(sendSummary(group([draft()])).allCreated).toBe(false);
    expect(sendSummary(group([])).allCreated).toBe(false);
  });

  it('property: items are exactly the keyed defects and allCreated matches status sent', () => {
    /** **Validates: Requirements 6.4, 6.7** */
    const item = fc.record({
      key: fc.option(fc.constantFrom('BRIMO25-1', 'BRIMO25-2', ' '), { nil: null }),
      note: fc.option(fc.constantFrom('gagal', ''), { nil: undefined }),
    });
    fc.assert(
      fc.property(fc.array(item, { maxLength: 8 }), (items) => {
        const defects = items.map((it, i) =>
          draft({
            defectId: `DF-${String(i + 1).padStart(2, '0')}`,
            jiraKey: it.key,
            ...(it.note !== undefined ? { attachmentNote: it.note } : {}),
          }),
        );
        const g = group(defects);
        const s = sendSummary(g);
        const keyed = defects.filter(hasJiraKey);
        return (
          s.items.map((x) => x.defectId).join(',') === keyed.map((d) => d.defectId).join(',') &&
          s.created === keyed.length &&
          s.attachmentFailed === keyed.filter((d) => (d.attachmentNote ?? '').trim() !== '').length &&
          s.allCreated === (groupStatus(g) === 'sent')
        );
      }),
      { numRuns: 200 },
    );
  });
});
