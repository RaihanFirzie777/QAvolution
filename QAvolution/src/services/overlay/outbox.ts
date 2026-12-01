// Phase 6: parser dan penerap kejadian outbox dari layanan native.
// Fungsi murni. Tidak ada impor React atau modul native (lihat design.md, Components).
import type { EvidenceItem, RunTestCaseResult } from '../../types/scenario';

export type OutboxReason =
  | 'user'
  | 'limit'
  | 'system'
  | 'partial'
  | 'consent-denied'
  | 'projection-failed'
  | 'screenshot-failed'
  | 'low-storage'
  | 'device-missing'
  | 'notification-missing';

export type OutboxEvent =
  | {
      id: string;
      type: 'progress';
      revision: number;
      index: number;
      done: string[];
      sensitiveWarningShown: boolean;
    }
  | {
      id: string;
      type: 'evidence';
      evidenceId: string;
      kind: 'image' | 'video';
      testCaseId: string;
      device: string;
      capturedAt: string;
      path: string;
      partial: boolean;
    }
  | {
      id: string;
      type: 'capture';
      status: 'started' | 'stopped' | 'failed';
      reason: OutboxReason;
    };

// Sama dengan RunDraft di GuidedRunScreen (kunci: id test case).
export type OutboxDraft = Record<string, RunTestCaseResult>;

const REASONS: readonly string[] = [
  'user',
  'limit',
  'system',
  'partial',
  'consent-denied',
  'projection-failed',
  'screenshot-failed',
  'low-storage',
  'device-missing',
  'notification-missing',
];
const CAPTURE_STATUSES: readonly string[] = ['started', 'stopped', 'failed'];

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

// Mengembalikan null untuk bentuk tidak valid. Tidak pernah melempar.
export function parseOutboxEvent(raw: unknown): OutboxEvent | null {
  try {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    if (!isNonEmptyString(o.id)) return null;
    const id = o.id;

    switch (o.type) {
      case 'progress': {
        if (
          typeof o.revision !== 'number' ||
          !Number.isInteger(o.revision) ||
          o.revision < 0 ||
          typeof o.index !== 'number' ||
          !Number.isInteger(o.index) ||
          o.index < 0 ||
          !Array.isArray(o.done) ||
          !o.done.every((d) => typeof d === 'string') ||
          typeof o.sensitiveWarningShown !== 'boolean'
        ) {
          return null;
        }
        return {
          id,
          type: 'progress',
          revision: o.revision,
          index: o.index,
          done: [...(o.done as string[])],
          sensitiveWarningShown: o.sensitiveWarningShown,
        };
      }
      case 'evidence': {
        if (
          !isNonEmptyString(o.evidenceId) ||
          (o.kind !== 'image' && o.kind !== 'video') ||
          !isNonEmptyString(o.testCaseId) ||
          !isNonEmptyString(o.device) ||
          !isNonEmptyString(o.capturedAt) ||
          !isNonEmptyString(o.path) ||
          typeof o.partial !== 'boolean'
        ) {
          return null;
        }
        return {
          id,
          type: 'evidence',
          evidenceId: o.evidenceId,
          kind: o.kind,
          testCaseId: o.testCaseId,
          device: o.device,
          capturedAt: o.capturedAt,
          path: o.path,
          partial: o.partial,
        };
      }
      case 'capture': {
        if (
          typeof o.status !== 'string' ||
          !CAPTURE_STATUSES.includes(o.status) ||
          typeof o.reason !== 'string' ||
          !REASONS.includes(o.reason)
        ) {
          return null;
        }
        return {
          id,
          type: 'capture',
          status: o.status as 'started' | 'stopped' | 'failed',
          reason: o.reason as OutboxReason,
        };
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export type ApplyOutboxResult = {
  draft: OutboxDraft;
  /** Himpunan id yang sudah diterapkan, termasuk id baru dari panggilan ini. */
  applied: ReadonlySet<string>;
};

// Menerapkan tiap id sekali. Hanya kejadian `evidence` yang mengubah draft (menambah EvidenceItem);
// `progress` dan `capture` tidak menyentuh `result` maupun progres `done` (R4.4, R11.3).
// Path evidence diverifikasi pemanggil (evidenceStorage.registerExisting) sebelum kejadian diterapkan.
// Bila `knownTestCaseIds` diberikan, evidence untuk test case di luar daftar diabaikan.
export function applyOutboxEvents(
  draft: OutboxDraft,
  events: readonly OutboxEvent[],
  applied: ReadonlySet<string>,
  knownTestCaseIds?: readonly string[],
): ApplyOutboxResult {
  const seen = new Set(applied);
  let next = draft;

  for (const event of events) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    if (event.type !== 'evidence') continue;
    if (knownTestCaseIds && !knownTestCaseIds.includes(event.testCaseId)) continue;

    const entry: RunTestCaseResult = next[event.testCaseId] ?? {
      scenarioTestCaseId: event.testCaseId,
      result: null,
      evidence: [],
    };
    if (entry.evidence.some((e) => e.id === event.evidenceId)) continue;

    const item: EvidenceItem = {
      id: event.evidenceId,
      testCaseId: event.testCaseId,
      type: event.kind,
      uri: event.path,
      device: event.device,
      capturedAt: event.capturedAt,
      source: 'overlay',
      partial: event.partial,
    };
    next = { ...next, [event.testCaseId]: { ...entry, evidence: [...entry.evidence, item] } };
  }

  return { draft: next, applied: seen };
}
