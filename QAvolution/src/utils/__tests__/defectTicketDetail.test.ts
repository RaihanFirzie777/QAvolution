// Phase 10 Part 3 task 22.2: tes murni normalisasi detail tiket (Requirement 19.4, 21.5).
import * as fc from 'fast-check';
import type { JiraAttachment, JiraIssueDetail } from '../../services/jiraClient';
import { fieldOrDash, formatDetailDate, toDetailView } from '../defectTicketDetail';

const ids = { squadFieldId: 'cf_1', demandFieldId: 'cf_2', workingMonthsFieldId: 'cf_3' };

const att = (id: string, filename: string): JiraAttachment => ({
  id,
  filename,
  mimeType: 'image/png',
  content: `https://jira.bri.co.id/secure/attachment/${id}/${filename}`,
  size: 10,
  thumbnail: null,
});

const detail = (over: Partial<JiraIssueDetail> = {}): JiraIssueDetail => ({
  key: 'ABC-1',
  summary: 'Judul',
  description: 'Deskripsi',
  status: 'Open',
  priority: 'High',
  assignee: { name: '90187245', displayName: 'Budi Santoso' },
  reporter: 'Siti',
  created: '2025-01-05T03:04:00.000+0700',
  updated: '2025-01-06T03:04:00.000+0700',
  attachments: [att('1', 'a.png'), att('2', 'b.png')],
  parentKey: null,
  customFields: { cf_1: 'Squad A', cf_2: 'Waterfall', cf_3: '3' },
  ...over,
});

describe('toDetailView', () => {
  it('maps custom fields, assignee, and attachment names', () => {
    const v = toDetailView(detail(), ids);
    expect(v).toMatchObject({
      key: 'ABC-1',
      title: 'Judul',
      squad: 'Squad A',
      demand: 'Waterfall',
      workingMonths: '3',
      assigneeName: 'Budi Santoso',
      assigneePn: '90187245',
      attachments: ['a.png', 'b.png'],
    });
    expect(v.attachmentItems).toEqual([att('1', 'a.png'), att('2', 'b.png')]);
  });

  it('turns missing values into null', () => {
    const v = toDetailView(detail({ assignee: null, customFields: { cf_1: null } }), ids);
    expect(v.squad).toBeNull();
    expect(v.demand).toBeNull();
    expect(v.workingMonths).toBeNull();
    expect(v.assigneeName).toBeNull();
    expect(v.assigneePn).toBeNull();
  });

  it('never throws and keeps null fields null for arbitrary details', () => {
    const text = fc.oneof(fc.string(), fc.constant(''));
    const arb = fc.record({
      key: text,
      summary: text,
      description: text,
      status: text,
      priority: text,
      reporter: text,
      created: text,
      updated: text,
      assignee: fc.option(fc.record({ name: text, displayName: text }), { nil: null }),
      attachments: fc.array(fc.record({ filename: text })),
      parentKey: fc.constant(null),
      customFields: fc.dictionary(fc.constantFrom('cf_1', 'cf_2', 'cf_3', 'x'), fc.option(fc.string(), { nil: null })),
    });
    fc.assert(
      fc.property(arb, (d) => {
        const v = toDetailView(d as JiraIssueDetail, ids);
        if (d.customFields.cf_1 == null) expect(v.squad).toBeNull();
        if (d.customFields.cf_2 == null) expect(v.demand).toBeNull();
        if (d.customFields.cf_3 == null) expect(v.workingMonths).toBeNull();
        expect(fieldOrDash(v.squad)).not.toBe('');
        expect(formatDetailDate(v.created)).not.toBe('');
      }),
      { numRuns: 100 },
    );
  });
});

describe('formatDetailDate and fieldOrDash', () => {
  it('formats DD MMM YYYY HH:mm in device time zone', () => {
    const iso = '2025-01-05T03:04:00.000Z';
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    expect(formatDetailDate(iso)).toBe(
      `${p(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`,
    );
  });

  it('returns - for invalid or empty input', () => {
    expect(formatDetailDate('')).toBe('-');
    expect(formatDetailDate('bukan tanggal')).toBe('-');
    expect(formatDetailDate(null)).toBe('-');
    expect(fieldOrDash(null)).toBe('-');
    expect(fieldOrDash('  ')).toBe('-');
    expect(fieldOrDash('x')).toBe('x');
  });

  it('formatDetailDate never throws and yields - or a formatted date', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const out = formatDetailDate(s);
        expect(out === '-' || /^\d{2} [A-Z][a-z]{2} -?\d+ \d{2}:\d{2}$/.test(out)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
