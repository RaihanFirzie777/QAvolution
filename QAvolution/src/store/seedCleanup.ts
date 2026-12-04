// src/store/seedCleanup.ts
// Pure cleanup of sample records that an earlier install saved (Req 19.5, 19.6, 19.7).
//
// A stored record is removed only when it is an unchanged copy of a seed record:
// the same id and the same content (including createdAt) as the record that
// createSeedData produces for the install time. A record the user edited no
// longer matches and is kept. Records the user created have ids that seed.ts
// never produces, so they are kept too.
//
// Seed timestamps are relative to the install time (`ago(now, ...)` in seed.ts),
// and the state does not store that time. The install time is recovered from
// each record that has a seed id: stored createdAt minus the seed template's
// offset. One install gives one install time for all of its records, so the time
// most records agree on is used. Records that disagree are kept.
//
// The function is idempotent and does not change `version` (STATE_VERSION stays 2).

import { createSeedData } from './seed';
import type { AppState } from '../types/workspace';

type SeedKey = 'requirements' | 'testCases' | 'evidence' | 'activities' | 'projects';

const SEED_KEYS: readonly SeedKey[] = [
  'requirements',
  'testCases',
  'evidence',
  'activities',
  'projects',
];

type Dated = { id: string; createdAt: string };

// Seed built at epoch 0. Its createdAt values are exact offsets from `now`, so
// `templateCreatedAt` (epoch 0) is the offset used to recover the install time.
const EPOCH_SEED = createSeedData(new Date(0));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Deep equality for JSON-like values. Object key order does not matter. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameValue(item, b[i]))
    );
  }
  if (isRecord(a) && isRecord(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    return (
      keysA.length === keysB.length &&
      keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameValue(a[k], b[k]))
    );
  }
  return false;
}

/**
 * The install time (ms) implied by a stored record, or null when the record does
 * not have the id of a seed record in `key`.
 */
function impliedInstallTime(record: unknown, key: SeedKey): number | null {
  if (!isRecord(record) || typeof record.id !== 'string' || typeof record.createdAt !== 'string') {
    return null;
  }
  const stored = Date.parse(record.createdAt);
  if (Number.isNaN(stored)) return null;
  const template = (EPOCH_SEED[key] as unknown as Dated[]).find((t) => t.id === record.id);
  if (!template) return null;
  // createSeedData(now) puts createdAt at now + templateOffset, so now = stored - templateOffset.
  return stored - Date.parse(template.createdAt);
}

/** The install time most seed-id records agree on, or null when there are none. */
function dominantInstallTime(state: AppState): number | null {
  const counts = new Map<number, number>();
  for (const key of SEED_KEYS) {
    for (const record of state[key] as unknown[]) {
      const install = impliedInstallTime(record, key);
      if (install !== null) counts.set(install, (counts.get(install) ?? 0) + 1);
    }
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [install, count] of counts) {
    if (count > bestCount) {
      best = install;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Returns the state without the stored records that are unchanged seed copies.
 * Returns the same object when nothing is removed, so callers can skip saving.
 */
export function removeSeedRecords(state: AppState): AppState {
  const install = dominantInstallTime(state);
  if (install === null) return state;

  let seed: AppState;
  try {
    seed = createSeedData(new Date(install));
  } catch {
    // An install time outside the Date range cannot have produced these records.
    return state;
  }

  const isUnchangedSeedCopy = (record: unknown, key: SeedKey): boolean => {
    if (impliedInstallTime(record, key) !== install) return false;
    const id = (record as Dated).id;
    const original = (seed[key] as unknown as Dated[]).find((s) => s.id === id);
    return original !== undefined && sameValue(original, record);
  };

  let next = state;
  for (const key of SEED_KEYS) {
    const list = state[key] as unknown[];
    const kept = list.filter((record) => !isUnchangedSeedCopy(record, key));
    if (kept.length !== list.length) {
      next = { ...next, [key]: kept } as AppState;
    }
  }
  return next;
}
