import {
  DEFECT_EXTRA_FIELDS,
  DEFECT_ISSUE_TYPE_NAME,
  DEFECT_JIRA_CONFIG,
  DEFECT_LIST_JQL,
  DEFECT_PRIORITY_MAP,
  DEFECT_PRIORITY_DEFAULT,
  DEFECT_PRIORITY_OPTIONS,
  DEFECT_SQUADS,
  DEFECT_SQUAD_DEFAULT,
  DEFECT_SQUAD_FIELD_ID,
  DEFECT_DEMAND_DEFAULT,
  DEFECT_DEMAND_FIELD_ID,
  DEFECT_DEMAND_OPTIONS,
  DEFECT_WORKING_MONTHS,
  DEFECT_WORKING_MONTHS_FALLBACK_FIELD_ID,
  DEFECT_WORKING_MONTHS_FIELD_ID,
} from '../defectJira';
import { SEVERITIES } from '../../utils/defectDraft';

// Phase 10 Part 3, task 2.1. **Validates: Requirements 2.1, 2.2, 2.3**

describe('defectJira', () => {
  it('nilai bawaan: tipe "Defect Task", sisanya placeholder kosong', () => {
    expect(DEFECT_ISSUE_TYPE_NAME).toBe('Defect Task');
    expect(DEFECT_LIST_JQL).toBe('');
    expect(DEFECT_EXTRA_FIELDS).toEqual({});
    expect(Object.keys(DEFECT_PRIORITY_MAP).sort()).toEqual([...SEVERITIES].sort());
    expect(Object.values(DEFECT_PRIORITY_MAP).every((v) => v === '')).toBe(true);
  });
  // Task 16.2. **Validates: Requirements 17.5, 17.6, 17.14**
  it('opsi prioritas berurutan, bawaan ada di daftar, nama Jira kosong', () => {
    expect(DEFECT_PRIORITY_OPTIONS.map((o) => o.label)).toEqual(['Highest', 'Critical', 'Medium', 'Low']);
    expect(DEFECT_PRIORITY_OPTIONS.map((o) => o.label)).toContain(DEFECT_PRIORITY_DEFAULT);
    expect(DEFECT_PRIORITY_DEFAULT).toBe('Medium');
    expect(DEFECT_PRIORITY_OPTIONS.every((o) => o.jiraName === '')).toBe(true);
  });
  it('squad berurutan, bawaan Dawn ada di daftar, ID field kosong', () => {
    expect([...DEFECT_SQUADS]).toEqual(['Ace', 'Dawn', 'Crepes', 'Loki', 'Evos']);
    expect(DEFECT_SQUADS).toContain(DEFECT_SQUAD_DEFAULT);
    expect(DEFECT_SQUAD_DEFAULT).toBe('Dawn');
    expect(DEFECT_SQUAD_FIELD_ID).toBe('');
  });
  // Task 20.3. **Validates: Requirements 21.1, 21.2, 21.3, 19.5**
  it('Demand dan Working Months: opsi, bawaan, ID kosong, cadangan Phase 9', () => {
    expect([...DEFECT_DEMAND_OPTIONS]).toEqual(['None', 'Agile', 'Waterfall', 'Main Waterfall + Agile', 'Surrounding Agile']);
    expect(DEFECT_DEMAND_DEFAULT).toBe('None');
    expect(DEFECT_WORKING_MONTHS).toHaveLength(12);
    expect(DEFECT_WORKING_MONTHS[0]).toBe('1-Jan');
    expect(DEFECT_WORKING_MONTHS[11]).toBe('12-Dec');
    DEFECT_WORKING_MONTHS.forEach((m, i) => expect(m.startsWith(`${i + 1}-`)).toBe(true));
    expect(DEFECT_DEMAND_FIELD_ID).toBe('');
    expect(DEFECT_WORKING_MONTHS_FIELD_ID).toBe('');
    expect(DEFECT_WORKING_MONTHS_FALLBACK_FIELD_ID).toBe('customfield_11904');
  });
  it('konstanta baru tanpa rahasia', () => {
    const json = JSON.stringify({ DEFECT_PRIORITY_OPTIONS, DEFECT_SQUADS, DEFECT_SQUAD_FIELD_ID }).toLowerCase();
    expect(json).not.toMatch(/token|password|bearer|secret|http/);
  });
  it('tidak memuat projectKey, PAT, atau token', () => {
    const json = JSON.stringify(DEFECT_JIRA_CONFIG).toLowerCase();
    expect(Object.keys(DEFECT_JIRA_CONFIG).sort()).toEqual(['extraFields', 'issueTypeName', 'listJql', 'priorityMap']);
    expect(json).not.toMatch(/projectkey|pat|token|password/);
  });
});
