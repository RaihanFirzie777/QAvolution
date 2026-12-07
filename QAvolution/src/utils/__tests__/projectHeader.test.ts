import fc from 'fast-check';
import { formatProjectHeaderLines, projectModeKey } from '../projectHeader';

// Label tanpa tanda " - " agar pemisah pada baris 2 bisa dihitung.
const labelArb = fc.stringMatching(/^[A-Za-z]{1,10}( [A-Za-z]{1,10})?$/);
const titleArb = fc.stringMatching(/^[A-Za-z0-9 ]{1,30}$/);
const countArb = fc.integer({ min: 0, max: 100000 });

describe('formatProjectHeaderLines', () => {
  it('builds the two lines for the Indonesian labels', () => {
    expect(formatProjectHeaderLines('Transfer BRImo', 'Manual Mode', 'Draft', 41)).toEqual([
      'Transfer BRImo',
      'Manual Mode - Draft - 41 Test Case',
    ]);
  });

  it('uses the translated labels it receives without changing them', () => {
    expect(formatProjectHeaderLines('Transfer BRImo', 'Manual Mode', 'In progress', 5)).toEqual([
      'Transfer BRImo',
      'Manual Mode - In progress - 5 Test Case',
    ]);
  });

  it('trims the project title and writes zero test cases as 0', () => {
    expect(formatProjectHeaderLines('  Qita  ', 'Manual Mode', 'Draft', 0)[0]).toBe('Qita');
    expect(formatProjectHeaderLines('Qita', 'Manual Mode', 'Draft', 0)[1]).toBe('Manual Mode - Draft - 0 Test Case');
  });

  it('property: line 2 has exactly two separators and the exact test case count', () => {
    // Feature: phase9-workspace-defect-tracker, Property 27: Subtitle
    // **Validates: Requirements 16.2, 16.4, 16.7**
    fc.assert(
      fc.property(titleArb, labelArb, labelArb, countArb, (title, mode, status, n) => {
        const [line1, line2] = formatProjectHeaderLines(title, mode, status, n);
        expect(line1).toBe(title.trim());
        expect(line2.split(' - ')).toHaveLength(3);
        expect(line2.split(' - ')[2]).toBe(`${n} Test Case`);
        expect(line2).toBe(`${mode.trim()} - ${status.trim()} - ${n} Test Case`);
      }),
      { numRuns: 100 },
    );
  });

  it('property: different statuses give different line 2 for the same count', () => {
    // Feature: phase9-workspace-defect-tracker, Property 27: Subtitle
    // **Validates: Requirements 16.2, 16.3, 16.7**
    fc.assert(
      fc.property(labelArb, labelArb, labelArb, countArb, (mode, s1, s2, n) => {
        fc.pre(s1.trim() !== s2.trim());
        const a = formatProjectHeaderLines('P', mode, s1, n)[1];
        const b = formatProjectHeaderLines('P', mode, s2, n)[1];
        expect(a).not.toBe(b);
      }),
      { numRuns: 100 },
    );
  });
});

describe('projectModeKey', () => {
  it('project dari impor file memakai Generate File', () => {
    expect(projectModeKey({ mode: 'manual', source: 'import' })).toBe('ws.mode.generate');
  });

  it('project manual memakai Manual Mode', () => {
    expect(projectModeKey({ mode: 'manual', source: 'manual' })).toBe('ws.mode.manual');
  });

  it('data lama tanpa source dibaca sebagai manual', () => {
    expect(projectModeKey({ mode: 'manual' })).toBe('ws.mode.manual');
  });

  it('project AI tetap memakai Mode AI', () => {
    expect(projectModeKey({ mode: 'ai' })).toBe('ws.mode.ai');
    expect(projectModeKey({ mode: 'ai', source: 'manual' })).toBe('ws.mode.ai');
  });

  it('property: hanya source import yang menghasilkan Generate File', () => {
    // Feature: phase9-workspace-defect-tracker, Requirement 47
    // **Validates: Requirements 47.1, 47.2**
    fc.assert(
      fc.property(
        fc.constantFrom<'manual' | 'ai'>('manual', 'ai'),
        fc.option(fc.constantFrom<'import' | 'manual'>('import', 'manual'), { nil: undefined }),
        (mode, source) => {
          const key = projectModeKey(source === undefined ? { mode } : { mode, source });
          expect(key === 'ws.mode.generate').toBe(source === 'import');
        },
      ),
      { numRuns: 100 },
    );
  });
});
