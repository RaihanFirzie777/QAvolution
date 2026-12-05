import { applyOutboxEvents, parseOutboxEvent, type OutboxDraft, type OutboxEvent } from '../outbox';

const evidenceRaw = {
  id: 'e-1',
  type: 'evidence',
  evidenceId: 'OVL-1-1',
  kind: 'image',
  testCaseId: 'tc-1',
  device: 'Huawei',
  capturedAt: '2025-01-01T00:00:00.000Z',
  path: 'file:///docs/evidence/OVL-1-1.jpg',
  partial: false,
};

describe('parseOutboxEvent', () => {
  it('parses a valid evidence event', () => {
    expect(parseOutboxEvent(evidenceRaw)).toEqual(evidenceRaw);
  });

  it('parses progress and capture events', () => {
    expect(
      parseOutboxEvent({ id: 'p', type: 'progress', revision: 1, index: 0, done: ['a'], sensitiveWarningShown: false }),
    ).not.toBeNull();
    expect(parseOutboxEvent({ id: 'c', type: 'capture', status: 'failed', reason: 'screenshot-failed' })).not.toBeNull();
  });

  it.each([null, undefined, 5, 'x', [], {}, { id: 'a', type: 'nope' }, { ...evidenceRaw, kind: 'audio' }, { ...evidenceRaw, partial: 'no' }, { id: 'c', type: 'capture', status: 'failed', reason: 'bogus' }])(
    'returns null for invalid input %#',
    (raw) => {
      expect(parseOutboxEvent(raw)).toBeNull();
    },
  );
});

describe('applyOutboxEvents', () => {
  const draft: OutboxDraft = { 'tc-1': { scenarioTestCaseId: 'tc-1', result: 'Pass', evidence: [] } };
  const ev = parseOutboxEvent(evidenceRaw) as OutboxEvent;

  it('adds overlay evidence without changing result', () => {
    const { draft: next, applied } = applyOutboxEvents(draft, [ev], new Set());
    expect(next['tc-1'].result).toBe('Pass');
    expect(next['tc-1'].evidence).toEqual([
      {
        id: 'OVL-1-1',
        testCaseId: 'tc-1',
        type: 'image',
        uri: evidenceRaw.path,
        device: 'Huawei',
        capturedAt: evidenceRaw.capturedAt,
        source: 'overlay',
        partial: false,
      },
    ]);
    expect(applied.has('e-1')).toBe(true);
  });

  it('applies each id once', () => {
    const once = applyOutboxEvents(draft, [ev], new Set());
    const twice = applyOutboxEvents(once.draft, [ev, ev], once.applied);
    expect(twice.draft).toBe(once.draft);
  });

  it('leaves the draft untouched for capture failed events', () => {
    const cap = parseOutboxEvent({ id: 'c', type: 'capture', status: 'failed', reason: 'screenshot-failed' }) as OutboxEvent;
    expect(applyOutboxEvents(draft, [cap], new Set()).draft).toBe(draft);
  });
});
