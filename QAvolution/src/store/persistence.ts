// src/store/persistence.ts
// Versioned persistence adapter for the Phase 3 workspace store.
//
// The storage handle is always a parameter (StorageLike), so this module never
// imports AsyncStorage. StoreProvider passes AsyncStorage; tests pass a fake
// in-memory store.
//
// Req 2.5, 2.6, 11.1, 11.2, 11.4, 11.5, 11.6.

import { PRODUCT_APPS } from '../config';
import { createSeedData, STATE_VERSION } from './seed';
import type {
  Activity,
  ActivityType,
  AppState,
  Evidence,
  EvidenceStatus,
  Priority,
  Requirement,
  RequirementStatus,
  TestCase,
} from './types';

// STATE_VERSION lives in seed.ts to avoid an import cycle (seed.ts must not
// import this module, which imports the seed).
export { STATE_VERSION };

export interface StorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export const STORAGE_KEY = 'qavolution.phase3.state';

const REQUIREMENT_STATUSES: readonly RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITIES: readonly Priority[] = ['Tinggi', 'Sedang', 'Rendah'];
const EVIDENCE_STATUSES: readonly EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];
const ACTIVITY_TYPES: readonly ActivityType[] = [
  'Requirement ditambahkan',
  'Test case dibuat',
  'Evidence dicatat',
];

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function hasStrings(r: Rec, keys: readonly string[]): boolean {
  return keys.every((k) => isString(r[k]));
}

function isArrayOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

function isRequirement(value: unknown): value is Requirement {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'title', 'description', 'createdAt']) &&
    isOneOf(value.status, REQUIREMENT_STATUSES) &&
    isOneOf(value.priority, PRIORITIES)
  );
}

function isTestCase(value: unknown): value is TestCase {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'requirementId', 'title', 'expectedResult', 'createdAt']) &&
    isArrayOf(value.steps, isString)
  );
}

function isEvidence(value: unknown): value is Evidence {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'testCaseId', 'note', 'createdAt']) &&
    isOneOf(value.status, EVIDENCE_STATUSES)
  );
}

function isActivity(value: unknown): value is Activity {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'description', 'createdAt']) &&
    isOneOf(value.type, ACTIVITY_TYPES) &&
    typeof value.archived === 'boolean'
  );
}

/**
 * True when `value` has the AppState shape of the current STATE_VERSION:
 * matching version, `activeProductId` string or null, and four arrays whose
 * items carry the expected field types and enum values.
 */
export function validateState(value: unknown): value is AppState {
  if (!isRecord(value)) return false;
  if (value.version !== STATE_VERSION) return false;
  if (value.activeProductId !== null && !isString(value.activeProductId)) return false;
  return (
    isArrayOf(value.requirements, isRequirement) &&
    isArrayOf(value.testCases, isTestCase) &&
    isArrayOf(value.evidence, isEvidence) &&
    isArrayOf(value.activities, isActivity)
  );
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

/** JSON encoding of the state (Req 11.4). */
export function serialize(state: AppState): string {
  return JSON.stringify(state);
}

/** Parses and validates a stored value. Returns null on a missing, unparseable or invalid value (Req 11.5). */
export function deserialize(raw: string | null): AppState | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return validateState(parsed) ? parsed : null;
}

// ---------------------------------------------------------------------------
// Active product
// ---------------------------------------------------------------------------

/**
 * Keeps `activeProductId` when it matches a PRODUCT_APPS entry (Req 2.5) and
 * sets it to null otherwise (Req 2.6). Returns the same object when unchanged.
 */
export function resolveActiveProduct(state: AppState): AppState {
  const id = state.activeProductId;
  if (id === null) return state;
  if (PRODUCT_APPS.some((p) => p.id === id)) return state;
  return { ...state, activeProductId: null };
}

// ---------------------------------------------------------------------------
// Storage I/O
// ---------------------------------------------------------------------------

/**
 * Loads the persisted state.
 * - Empty store: writes the seed data and returns it with `seeded: true` (Req 11.1).
 * - Valid stored data: kept as is, `seeded: false` (Req 11.2).
 * - Unparseable or invalid data: overwritten with the seed data, `seeded: true` (Req 11.5).
 * The active product id is resolved against PRODUCT_APPS (Req 2.5, 2.6).
 *
 * A failed read is treated like an empty store. A failed seed write is not
 * thrown: the seeded state is still returned so the app can continue, and the
 * next saveState call surfaces any persistent write failure (Req 11.6).
 */
export async function loadState(
  storage: StorageLike,
  now: Date = new Date(),
): Promise<{ state: AppState; seeded: boolean }> {
  let raw: string | null = null;
  try {
    raw = await storage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }

  const stored = deserialize(raw);
  if (stored) {
    return { state: resolveActiveProduct(stored), seeded: false };
  }

  const seed = createSeedData(now);
  try {
    await storage.setItem(STORAGE_KEY, serialize(seed));
  } catch {
    // Continue with the in-memory seed; see the doc comment above.
  }
  return { state: resolveActiveProduct(seed), seeded: true };
}

/** Writes the state. Rethrows any write failure so the caller can show an error (Req 11.6). */
export async function saveState(storage: StorageLike, state: AppState): Promise<void> {
  await storage.setItem(STORAGE_KEY, serialize(state));
}
