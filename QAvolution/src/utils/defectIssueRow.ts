// Phase 10 Part 3: mengubah respons issue Jira menjadi baris tabel (Requirement 8.1, 8.7, 9.2).
// Tahan terhadap field null atau hilang. Tanpa React, tanpa import native, tanpa jaringan.

export type IssueRow = {
  key: string;
  summary: string;
  /** Teks waktu ISO dari Jira, '' bila tidak ada */
  created: string;
  updated: string;
  assignee: string;
  reporter: string;
  priority: string;
  status: string;
  /** `resolutiondate` dari Jira, null bila belum selesai */
  resolutionDate: string | null;
};

function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
}

function text(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function nameOf(v: unknown, field: string): string {
  return text(asRecord(v)[field]);
}

/** Satu issue mentah (`{ key, fields }`) menjadi IssueRow. Field yang hilang atau null menjadi ''. */
export function toIssueRow(raw: unknown): IssueRow {
  const issue = asRecord(raw);
  const f = asRecord(issue.fields);
  const resolution = text(f.resolutiondate);
  return {
    key: text(issue.key),
    summary: text(f.summary),
    created: text(f.created),
    updated: text(f.updated),
    assignee: nameOf(f.assignee, 'displayName'),
    reporter: nameOf(f.reporter, 'displayName'),
    priority: nameOf(f.priority, 'name'),
    status: nameOf(f.status, 'name'),
    resolutionDate: resolution === '' ? null : resolution,
  };
}
