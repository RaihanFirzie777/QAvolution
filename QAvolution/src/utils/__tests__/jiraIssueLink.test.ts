import fc from 'fast-check';
import { jiraProjectCode, parseJiraIssueKey } from '../jiraIssueLink';

// Phase 10 Part 3, task 1.5. **Validates: Requirements 12.1**

describe('parseJiraIssueKey', () => {
  it.each([
    ['https://jira.bri.co.id/browse/BRIMO25-100', 'BRIMO25-100'],
    ['https://jira.bri.co.id/browse/BRIMO25-100?focusedId=1', 'BRIMO25-100'],
    ['https://jira.bri.co.id/secure/RapidBoard.jspa?rapidView=3&selectedIssue=brimo25-7', 'BRIMO25-7'],
    ['https://jira.bri.co.id/browse/BRIMO25-100?selectedIssue=ABC-5#x', 'ABC-5'],
    ['  brimo25-100  ', 'BRIMO25-100'],
    ['SQABRIMO26-8976', 'SQABRIMO26-8976'],
  ])('%s -> %s', (input, key) => {
    expect(parseJiraIssueKey(input)).toBe(key);
  });
  it.each(['', '   ', 'abc', 'ABC-', '-12', 'ABC 12', '12-ABC', 'https://jira.bri.co.id/browse/', 'A-1 B-2'])(
    'menolak %j',
    (input) => {
      expect(parseJiraIssueKey(input)).toBeNull();
    },
  );
  it('properti: key valid diterima dalam semua bentuk', () => {
    const keyArb = fc
      .tuple(fc.stringMatching(/^[A-Z][A-Z0-9]{0,9}$/), fc.integer({ min: 1, max: 99999 }))
      .map(([p, n]) => `${p}-${n}`);
    fc.assert(
      fc.property(keyArb, (key) => {
        expect(parseJiraIssueKey(key)).toBe(key);
        expect(parseJiraIssueKey(`  ${key.toLowerCase()} `)).toBe(key);
        expect(parseJiraIssueKey(`https://jira.bri.co.id/browse/${key}`)).toBe(key);
        expect(parseJiraIssueKey(`https://jira.bri.co.id/browse/${key}?a=b`)).toBe(key);
        expect(parseJiraIssueKey(`https://jira.bri.co.id/x?selectedIssue=${key}&y=1`)).toBe(key);
      }),
    );
  });
});

describe('jiraProjectCode', () => {
  it('mengambil bagian sebelum tanda "-"', () => {
    expect(jiraProjectCode('BRIMO25-100')).toBe('BRIMO25');
    expect(jiraProjectCode(' brimo25-1 ')).toBe('BRIMO25');
    expect(jiraProjectCode('bukan key')).toBeNull();
  });
});
