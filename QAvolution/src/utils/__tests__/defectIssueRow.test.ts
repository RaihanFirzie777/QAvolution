import fc from 'fast-check';
import { toIssueRow } from '../defectIssueRow';

// Phase 10 Part 3, task 1.4. **Validates: Requirements 8.1, 8.7, 9.2**

describe('toIssueRow', () => {
  it('memetakan respons Jira lengkap', () => {
    const row = toIssueRow({
      key: 'BRIMO25-9',
      fields: {
        summary: 'Judul',
        created: '2026-10-20T10:00:00.000+0700',
        updated: '2026-10-21T10:00:00.000+0700',
        assignee: { displayName: 'Budi' },
        reporter: { displayName: 'Sari' },
        priority: { name: 'High' },
        status: { name: 'Done' },
        resolutiondate: '2026-10-21T09:00:00.000+0700',
      },
    });
    expect(row).toEqual({
      key: 'BRIMO25-9',
      summary: 'Judul',
      created: '2026-10-20T10:00:00.000+0700',
      updated: '2026-10-21T10:00:00.000+0700',
      assignee: 'Budi',
      reporter: 'Sari',
      priority: 'High',
      status: 'Done',
      resolutionDate: '2026-10-21T09:00:00.000+0700',
    });
  });
  it('tahan field null: assignee null, priority hilang, resolutiondate null', () => {
    const row = toIssueRow({ key: 'A-1', fields: { summary: null, assignee: null, status: { name: 'Open' }, resolutiondate: null } });
    expect(row).toMatchObject({ key: 'A-1', summary: '', assignee: '', reporter: '', priority: '', status: 'Open', resolutionDate: null });
  });
  it('properti: tidak pernah melempar untuk masukan apa pun', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const row = toIssueRow(raw);
        expect(typeof row.key).toBe('string');
        expect(typeof row.status).toBe('string');
      }),
    );
    expect(toIssueRow(null).key).toBe('');
    expect(toIssueRow({ fields: 'x' }).summary).toBe('');
  });
});
