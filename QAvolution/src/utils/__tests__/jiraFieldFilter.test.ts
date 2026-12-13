import { filterRelevantFields, RELEVANT_FIELD_NAME_PARTS } from '../jiraFieldFilter';

// Phase 9 task 119.2: daftar field Jira yang dibutuhkan untuk ID (Working Months, Cucumber Scenario, dst.).
const field = (id: string, name: string) => ({ id, name });

describe('filterRelevantFields', () => {
  it('keeps a field for each required name part', () => {
    const fields = [
      field('customfield_10001', 'Working Months'),
      field('customfield_10002', 'Cucumber Scenario'),
      field('customfield_10003', 'Test Type'),
      field('customfield_10004', 'Expected Result'),
      field('customfield_10005', 'Issue in epic'),
      field('customfield_10006', 'Test Set'),
      field('customfield_10007', 'Epic Link'),
    ];
    expect(filterRelevantFields(fields).map((f) => f.id)).toEqual(fields.map((f) => f.id));
  });

  it('drops fields whose names match none of the parts', () => {
    const fields = [field('summary', 'Summary'), field('customfield_20000', 'Story Points'), field('labels', 'Labels')];
    expect(filterRelevantFields(fields)).toEqual([]);
  });

  it('matches case-insensitively and by substring', () => {
    const fields = [field('a', 'cucumber scenario (v2)'), field('b', 'EXPECTED RESULT'), field('c', 'Summary')];
    expect(filterRelevantFields(fields).map((f) => f.id)).toEqual(['a', 'b']);
  });

  it('keeps the input order and does not modify the input array', () => {
    const fields = [field('z', 'Epic Name'), field('x', 'Summary'), field('y', 'Working Months')];
    const snapshot = JSON.stringify(fields);
    expect(filterRelevantFields(fields).map((f) => f.id)).toEqual(['z', 'y']);
    expect(JSON.stringify(fields)).toBe(snapshot);
  });

  it('returns an empty list for an empty input', () => {
    expect(filterRelevantFields([])).toEqual([]);
  });

  it('uses the given parts instead of the default list when provided', () => {
    const fields = [field('a', 'Working Months'), field('b', 'Epic Link')];
    expect(filterRelevantFields(fields, ['Epic']).map((f) => f.id)).toEqual(['b']);
  });

  it('default list holds exactly the seven required name parts', () => {
    expect([...RELEVANT_FIELD_NAME_PARTS]).toEqual([
      'Working Months',
      'Cucumber',
      'Test Type',
      'Expected Result',
      'Issue in epic',
      'Test Set',
      'Epic',
    ]);
  });
});
