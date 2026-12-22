import { DICT } from '../locales';
// Phase 10, task 24.1. **Validates: Requirement 22**
describe('teks Defect Tracker tidak memuat istilah SIT', () => {
  for (const lang of ['id', 'en'] as const) {
    it(`locale ${lang}: tidak ada nilai kunci "defect." berisi kata SIT`, () => {
      const dict = DICT[lang] as Record<string, string>;
      const keys = Object.keys(dict).filter((k) => k.startsWith('defect.'));
      expect(keys.length).toBeGreaterThan(50);
      const offenders = keys.filter((k) => /\bSIT\b/i.test(String(dict[k])));
      expect(offenders).toEqual([]);
    });
  }

  it('label field tautan memakai Jira Task', () => {
    expect(DICT.id['defect.ticket.sit.label']).toBe('Link Jira Task');
    expect(DICT.en['defect.ticket.sit.label']).toBe('Jira Task Link');
  });
});
