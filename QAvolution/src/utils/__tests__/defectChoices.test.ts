// Phase 10 Part 3 (task 33.1): pilihan Priority dan Demand satu sumber (Requirement 34).
import fc from 'fast-check';
import { DEFECT_DEMAND_OPTIONS } from '../../constants/defectJira';
import {
  DEMAND_FILTER_OPTIONS,
  defaultPriorityName,
  ensureDefaultPriority,
  priorityChoices,
  showPriorityAsChips,
} from '../defectChoices';

const FALLBACK = ['Highest', 'Critical', 'Medium', 'Low'];
const RUNS = { numRuns: 100 };

describe('priorityChoices examples', () => {
  it('uses the Jira order, trims, drops blanks and duplicates', () => {
    expect(priorityChoices([' Urgent ', '', 'Medium Effort - Medium Value', 'Urgent', '  '])).toEqual([
      'Urgent',
      'Medium Effort - Medium Value',
    ]);
  });

  it('falls back for null, undefined, empty and all-blank lists', () => {
    expect(priorityChoices(null)).toEqual(FALLBACK);
    expect(priorityChoices(undefined)).toEqual(FALLBACK);
    expect(priorityChoices([])).toEqual(FALLBACK);
    expect(priorityChoices([' ', ''])).toEqual(FALLBACK);
    expect(priorityChoices(null, ['A', 'B'])).toEqual(['A', 'B']);
  });
});

describe('defaultPriorityName examples', () => {
  it('prefers exact Medium (any case), then a single Medium prefix, then the first, then Medium', () => {
    expect(defaultPriorityName(['High', 'medium', 'Low'])).toBe('medium');
    expect(defaultPriorityName(['High', 'Medium Effort - Medium Value', 'Low'])).toBe('Medium Effort - Medium Value');
    expect(defaultPriorityName(['Medium A', 'Medium B', 'Low'])).toBe('Medium A');
    expect(defaultPriorityName(['High', 'Low'])).toBe('High');
    expect(defaultPriorityName([])).toBe('Medium');
    expect(defaultPriorityName(priorityChoices(null))).toBe('Medium');
  });
});

describe('DEMAND_FILTER_OPTIONS', () => {
  it('is the same source as the ticket form Demand options', () => {
    expect(DEMAND_FILTER_OPTIONS).toBe(DEFECT_DEMAND_OPTIONS);
    expect([...DEMAND_FILTER_OPTIONS]).toEqual(['None', 'Agile', 'Waterfall', 'Main Waterfall + Agile', 'Surrounding Agile']);
  });
});

describe('defectChoices properties', () => {
  const names = fc.array(fc.oneof(fc.string({ maxLength: 12 }), fc.constantFrom('Medium', 'medium', 'Medium X', 'Low')), {
    maxLength: 8,
  });

  // **Validates: Requirements 34**
  it('result is unique, trimmed, non-empty, and keeps the Jira order', () => {
    fc.assert(
      fc.property(names, (input) => {
        const out = priorityChoices(input);
        expect(out.length).toBeGreaterThan(0);
        expect(new Set(out).size).toBe(out.length);
        expect(out.every((n) => n === n.trim() && n !== '')).toBe(true);
        const clean = input.map((n) => n.trim()).filter((n) => n !== '');
        if (clean.length > 0) expect(out).toEqual([...new Set(clean)]);
        else expect(out).toEqual(FALLBACK);
      }),
      RUNS,
    );
  });

  // **Validates: Requirements 34**
  it('default is always a member of a non-empty list, and Medium wins when present', () => {
    fc.assert(
      fc.property(names, (input) => {
        const choices = priorityChoices(input);
        const def = defaultPriorityName(choices);
        expect(choices).toContain(def);
        const exact = choices.find((c) => c.toLowerCase() === 'medium');
        if (exact !== undefined) expect(def).toBe(exact);
      }),
      RUNS,
    );
  });
});

describe('ensureDefaultPriority and showPriorityAsChips (task 33.2)', () => {
  const form = { priority: 'Low', summary: 's' };

  it('fills the default when the user has not chosen, and keeps the same object when already equal', () => {
    expect(ensureDefaultPriority(form, ['High', 'Medium', 'Low'], false)).toEqual({ priority: 'Medium', summary: 's' });
    const same = { priority: 'Medium' };
    expect(ensureDefaultPriority(same, ['High', 'Medium'], false)).toBe(same);
  });

  it('never overwrites a choice made by the user', () => {
    expect(ensureDefaultPriority(form, ['High', 'Medium'], true)).toBe(form);
  });

  it('uses chips up to 5 choices and a dropdown beyond', () => {
    expect(showPriorityAsChips(4)).toBe(true);
    expect(showPriorityAsChips(5)).toBe(true);
    expect(showPriorityAsChips(6)).toBe(false);
  });

  // **Validates: Requirements 34.1, 34.2**
  it('property: userChanged keeps the form; otherwise the result is a member of the choices (Medium when present)', () => {
    const names = fc.array(fc.oneof(fc.string({ maxLength: 10 }), fc.constantFrom('Medium', 'Low')), { maxLength: 8 });
    fc.assert(
      fc.property(names, fc.string({ maxLength: 10 }), fc.boolean(), (input, current, changed) => {
        const choices = priorityChoices(input);
        const f = { priority: current };
        const out = ensureDefaultPriority(f, choices, changed);
        if (changed) {
          expect(out).toBe(f);
        } else {
          expect(choices).toContain(out.priority);
          if (choices.includes('Medium')) expect(out.priority).toBe('Medium');
        }
      }),
      RUNS,
    );
  });
});
