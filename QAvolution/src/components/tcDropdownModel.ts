// src/components/tcDropdownModel.ts
// Phase 7: pure label and detail helpers for TcDropdown (Req 4.2, 4.3, 5.1, 5.2).
//
// No React and no React Native import. Every function is pure.

import type { ScenarioTestCase } from '../types/scenario';

/** Text shown for a missing name or an empty field. */
export const EMPTY_FIELD = '-';

/** One labelled field of TC_Detail. `lines` holds one entry per visual line. */
export type DetailRow = { label: string; lines: string[] };

/**
 * One-based test case number written with two digits: 1 becomes "01", 10 becomes "10".
 * Throws RangeError for a non-integer or a value below 1, because the caller always
 * passes a position from `run.results`.
 */
export function formatTcNumber(index: number): string {
  if (!Number.isInteger(index) || index < 1) {
    throw new RangeError(`index harus bilangan bulat >= 1, diterima ${index}`);
  }
  return String(index).padStart(2, '0');
}

/** "TC NN - <nama>", or "TC NN - -" when the name is missing or blank. */
export function formatTcLabel(index: number, name: string | null | undefined): string {
  const number = formatTcNumber(index);
  const trimmed = typeof name === 'string' ? name.trim() : '';
  return `TC ${number} - ${trimmed.length > 0 ? trimmed : EMPTY_FIELD}`;
}

function textOrDash(value: string | null | undefined): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : EMPTY_FIELD;
}

/**
 * Fields of TC_Detail in display order: Function, Scenario, Data test, Test step,
 * Expected result. Data test and Test step are separate rows. Each non-blank test
 * step is one line. A missing test case, or any empty field, becomes "-".
 */
export function detailFields(testCase: ScenarioTestCase | null | undefined): DetailRow[] {
  const steps = (testCase?.steps ?? [])
    .map((step) => (typeof step === 'string' ? step.trim() : ''))
    .filter((step) => step.length > 0);

  return [
    { label: 'Function', lines: [textOrDash(testCase?.functionName)] },
    { label: 'Scenario', lines: [textOrDash(testCase?.name)] },
    { label: 'Data test', lines: [textOrDash(testCase?.testData)] },
    { label: 'Test step', lines: steps.length > 0 ? steps : [EMPTY_FIELD] },
    { label: 'Expected result', lines: [textOrDash(testCase?.expectedResult)] },
  ];
}
