// Phase 10 (task 36.1, Requirement 38.4): pemetaan hasil impor menjadi draft tiket.
import * as fc from 'fast-check';
import type { ImportedDefect } from '../defectImport';
import { isValidPn } from '../defectGroup';
import { currentWorkingMonth } from '../defectTicket';
import { importedToDrafts, matchPriorityName, summaryFromDescription } from '../ticketDraftImport';

const TODAY = new Date(2025, 2, 10);
const NAMES = ['Highest', 'Critical', 'Medium', 'Low'];

const row = (patch: Partial<ImportedDefect> = {}): ImportedDefect => ({
  defectId: 'DF-1',
  detectedDate: '2025-03-01',
  closedDate: null,
  description: 'Login gagal\nLangkah: buka aplikasi',
  assigneePn: '12345',
  severity: '2-High',
  screenshotUrl: null,
  ...patch,
});

const counter = () => {
  let n = 0;
  return () => `d${(n += 1)}`;
};
const run = (rows: ImportedDefect[], names: string[] = NAMES) =>
  importedToDrafts(rows, { priorityNames: names, idFactory: counter(), today: TODAY }).drafts;

describe('importedToDrafts (examples)', () => {
  it('maps the columns to a draft', () => {
    const [d] = run([row({ screenshotUrl: 'https://img.example/a.png' })]);
    expect(d).toMatchObject({
      id: 'd1',
      summary: 'Login gagal',
      description: 'Login gagal\nLangkah: buka aplikasi',
      priority: 'Highest',
      squad: 'Dawn',
      demand: 'None',
      workingMonths: currentWorkingMonth(TODAY),
      assigneePn: '12345',
      assigneeName: null,
      attachments: [],
      attachmentUrl: 'https://img.example/a.png',
      sourceId: 'DF-1',
    });
  });

  it('maps severity to priority and matches Jira names', () => {
    const sev = (s: ImportedDefect['severity'], names = NAMES) => run([row({ severity: s })], names)[0].priority;
    expect(sev('1-Critical')).toBe('Critical');
    expect(sev('2-High')).toBe('Highest');
    expect(sev('3-Medium')).toBe('Medium');
    expect(sev('4-Low')).toBe('Low');
    expect(sev('3-Medium', ['P1 - Highest', 'medium'])).toBe('medium');
    expect(sev('4-Low', ['Lowest', 'Medium'])).toBe('Lowest');
    expect(sev('4-Low', [])).toBe('Low');
    expect(run([row({ severity: 'x' as ImportedDefect['severity'] })])[0].priority).toBe('Medium');
  });

  it('leaves the assignee empty and notes a non-PN value', () => {
    const [d] = run([row({ assigneePn: 'Budi' })]);
    expect(d.assigneePn).toBeNull();
    expect(d.note).toBe('Assigned to di sheet: Budi');
    const [e] = run([row({ assigneePn: '' })]);
    expect(e.assigneePn).toBeNull();
    expect(e.note).toBeNull();
  });

  it('ignores non-http attachment urls and skips empty descriptions', () => {
    expect(run([row({ screenshotUrl: 'ftp://x/y.png' })])[0].attachmentUrl).toBeNull();
    expect(run([row({ description: '  ' }), row()])).toHaveLength(1);
  });

  it('takes the first non-empty line as Summary and caps it at 255', () => {
    expect(summaryFromDescription('\n  Judul  \nisi')).toBe('Judul');
    expect(summaryFromDescription('x'.repeat(400))).toHaveLength(255);
    expect(matchPriorityName('Medium', ['Medium-High', 'Medium-Low'])).toBe('Medium');
  });
});

const severityArb = fc.constantFrom<ImportedDefect['severity']>('1-Critical', '2-High', '3-Medium', '4-Low');
const importedArb: fc.Arbitrary<ImportedDefect> = fc.record({
  defectId: fc.string({ maxLength: 8 }),
  detectedDate: fc.constant('2025-03-01'),
  closedDate: fc.constant(null),
  description: fc.oneof(fc.string({ maxLength: 400 }), fc.constant('')),
  assigneePn: fc.oneof(fc.stringMatching(/^\d{1,14}$/), fc.string({ maxLength: 10 })),
  severity: severityArb,
  screenshotUrl: fc.option(fc.webUrl(), { nil: null }),
});
const namesArb = fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 6 });

describe('importedToDrafts (properties)', () => {
  it('count equals rows with non-empty Descriptions; Summary non-empty and <= 255', () => {
    fc.assert(
      fc.property(fc.array(importedArb, { maxLength: 20 }), (rows) => {
        const out = run(rows);
        expect(out).toHaveLength(rows.filter((r) => r.description.trim() !== '').length);
        for (const d of out) {
          expect(d.summary.length).toBeGreaterThan(0);
          expect(d.summary.length).toBeLessThanOrEqual(255);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('assigneePn is filled exactly when Assigned to is a valid PN', () => {
    fc.assert(
      fc.property(fc.array(importedArb, { maxLength: 20 }), (rows) => {
        const kept = rows.filter((r) => r.description.trim() !== '');
        const out = run(rows);
        out.forEach((d, i) => {
          const valid = isValidPn(kept[i].assigneePn);
          expect(d.assigneePn !== null).toBe(valid);
          if (valid) expect(d.assigneePn).toBe(kept[i].assigneePn.trim());
        });
      }),
      { numRuns: 150 },
    );
  });

  it('Priority is one of the Jira names or the original label; ids are unique', () => {
    fc.assert(
      fc.property(fc.array(importedArb, { maxLength: 20 }), namesArb, (rows, names) => {
        const out = run(rows, names);
        for (const d of out) expect([...names, 'Critical', 'Highest', 'Medium', 'Low']).toContain(d.priority);
        expect(new Set(out.map((d) => d.id)).size).toBe(out.length);
      }),
      { numRuns: 150 },
    );
  });

  it('does not mutate its input', () => {
    fc.assert(
      fc.property(fc.array(importedArb, { maxLength: 10 }), namesArb, (rows, names) => {
        const rowsCopy = JSON.parse(JSON.stringify(rows));
        const namesCopy = [...names];
        run(rows, names);
        expect(rows).toEqual(rowsCopy);
        expect(names).toEqual(namesCopy);
      }),
      { numRuns: 100 },
    );
  });
});
