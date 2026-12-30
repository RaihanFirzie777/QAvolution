// src/store/sprintRange.ts
// Phase 9 (Requirement 7): pure commands for the optional per-product custom sprint range.
//
// No React and no native import. Dates are ISO calendar dates (YYYY-MM-DD).
// Every function returns a new AppState, never mutates its input, and returns
// the input state itself when nothing changes.

import type { AppState } from '../types/workspace';
import { computeSprintWindow, windowFromRange, type SprintWindow } from '../utils/sprint';

export type SprintRangeValue = { start: string; end: string };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written exactly as YYYY-MM-DD. */
export function isIsoCalendarDate(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  const m = ISO_DATE.exec(text);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** True when `value` is { start, end } of valid ISO dates with start <= end. */
export function isValidSprintRangeValue(value: unknown): value is SprintRangeValue {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const { start, end } = value as Record<string, unknown>;
  return isIsoCalendarDate(start) && isIsoCalendarDate(end) && start <= end;
}

/** Stores the range of one product. An invalid range leaves the state unchanged. */
export function setSprintRange(state: AppState, productId: string, start: string, end: string): AppState {
  if (!isValidSprintRangeValue({ start, end })) return state;
  const current = state.sprintRanges?.[productId];
  if (current && current.start === start && current.end === end) return state;
  return { ...state, sprintRanges: { ...(state.sprintRanges ?? {}), [productId]: { start, end } } };
}

/** Removes the range of one product only. Unknown product leaves the state unchanged. */
export function clearSprintRange(state: AppState, productId: string): AppState {
  const ranges = state.sprintRanges;
  if (!ranges || !Object.prototype.hasOwnProperty.call(ranges, productId)) return state;
  const { [productId]: _removed, ...rest } = ranges;
  return { ...state, sprintRanges: rest };
}

/** The valid stored range of a product, or null when absent or invalid. */
export function sprintRangeFor(state: AppState, productId: string): SprintRangeValue | null {
  const ranges = state.sprintRanges;
  if (!ranges || !Object.prototype.hasOwnProperty.call(ranges, productId)) return null;
  const value = ranges[productId];
  return isValidSprintRangeValue(value) ? { start: value.start, end: value.end } : null;
}

/** ISO YYYY-MM-DD to a local-midnight Date; null when unreadable. */
export function isoToLocalDate(iso: string): Date | null {
  const m = ISO_DATE.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/**
 * Phase 13 (Requirement 98.1): the sprint window of a product. The valid custom range when
 * stored, otherwise the automatic window from `now`. A null product uses the automatic window.
 */
export function sprintWindowFor(state: AppState, productId: string | null, now: Date): SprintWindow {
  const range = productId === null ? null : sprintRangeFor(state, productId);
  const start = range ? isoToLocalDate(range.start) : null;
  const end = range ? isoToLocalDate(range.end) : null;
  return start && end ? windowFromRange(start, end) : computeSprintWindow(now);
}

/**
 * Drops invalid entries (or the whole field when it is not a record).
 * Returns the same object when nothing needs to change.
 */
export function sanitizeSprintRanges(state: AppState): AppState {
  if (!('sprintRanges' in state)) return state;
  const raw: unknown = state.sprintRanges;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    const { sprintRanges: _drop, ...rest } = state;
    return rest;
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  const valid = entries.filter(([, v]) => isValidSprintRangeValue(v));
  if (valid.length === entries.length) return state;
  const cleaned: Record<string, SprintRangeValue> = {};
  for (const [k, v] of valid) cleaned[k] = { start: (v as SprintRangeValue).start, end: (v as SprintRangeValue).end };
  return { ...state, sprintRanges: cleaned };
}
