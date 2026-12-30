import fc from 'fast-check';
import { formatDraftSubtitle, projectModeKey } from '../projectHeader';

// Label tanpa tanda " • " agar pemisah subtitle bisa dihitung.
const labelArb = fc.stringMatching(/^[A-Za-z]{1,10}( [A-Za-z]{1,10})?$/);
const countArb = fc.integer({ min: 0, max: 100000 });

// Phase 13 Draft Redesign (Requirement 91.1): status pindah ke Tag di header, jadi subtitle hanya mode dan jumlah TC.
// formatProjectHeaderLines (judul dan "mode - status - N Test Case") diganti formatDraftSubtitle.
describe('formatDraftSubtitle', () => {
  it('membentuk "<mode> • <n> Test Case"', () => {
    expect(formatDraftSubtitle('Generate File', 6)).toBe('Generate File • 6 Test Case');
    expect(formatDraftSubtitle('Manual Mode', 41)).toBe('Manual Mode • 41 Test Case');
  });

  it('memakai label terjemahan apa adanya (dipangkas) dan menulis nol sebagai 0', () => {
    expect(formatDraftSubtitle('  Manual Mode ', 0)).toBe('Manual Mode • 0 Test Case');
  });

  it('property: tepat satu pemisah dan jumlah test case persis', () => {
    // Feature: phase13-draft-redesign, Property 2: Subtitle Draft
    // **Validates: Requirements 91.1**
    fc.assert(
      fc.property(labelArb, countArb, (mode, n) => {
        const line = formatDraftSubtitle(mode, n);
        expect(line.split(' • ')).toHaveLength(2);
        expect(line.split(' • ')[1]).toBe(`${n} Test Case`);
        expect(line).toBe(`${mode.trim()} • ${n} Test Case`);
      }),
      { numRuns: 100 },
    );
  });

  it('property: jumlah berbeda memberi subtitle berbeda untuk mode yang sama', () => {
    // Feature: phase13-draft-redesign, Property 2: Subtitle Draft
    fc.assert(
      fc.property(labelArb, countArb, countArb, (mode, a, b) => {
        fc.pre(a !== b);
        expect(formatDraftSubtitle(mode, a)).not.toBe(formatDraftSubtitle(mode, b));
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
