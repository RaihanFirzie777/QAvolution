// Requirement 94.1: kolom No. Test Case berisi "TCxx : " diikuti macro Jira Confluence (ac:name="jira")
// dengan key issue Test dari project.jiraTestKeys. Requirement 94.2: tanpa key, kolom hanya "TCxx : ".
// Requirement 97.3: body SC tidak memuat link epic atau Test Set.
import { buildConfluenceStorageBody, jiraKeyFromValue, jiraMacro } from '../confluenceBody';
import { DEVICE_LABELS } from '../../constants/config';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';

const EPIC_KEY = 'SQABRIMO26-8976';
const TEST_SET_KEY = 'SQABRIMO26-9001';
const TEST_KEY = 'SQABRIMO26-8934';

function tc(over: Partial<ScenarioTestCase> = {}): ScenarioTestCase {
  return {
    id: 'tc1',
    projectId: 'p1',
    functionName: 'Login',
    name: 'Login Menggunakan Username dan Password Terdaftar',
    testData: 'Username',
    steps: ['Masukkan Username'],
    expectedResult: 'Login Sukses',
    order: 1,
    ...over,
  };
}

const RUN = {
  id: 'r1',
  projectId: 'p1',
  title: 'Proyek',
  productId: 'brimo',
  finishedAt: '2025-01-01T00:00:00.000Z',
  confirmedAt: '2025-01-01T00:00:00.000Z',
  testerPersonalNumber: '12345',
  testerDisplayName: null,
  results: [{ scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] }],
  pass: 1,
  fail: 0,
  blocked: 0,
  total: 1,
  confluence: { status: 'none' },
} as unknown as ProjectRun;

function bodyFor(jiraTestKeys: Record<string, string> | undefined, over: Partial<ScenarioTestCase> = {}): string {
  return buildConfluenceStorageBody({
    run: RUN,
    testCases: [tc(over)],
    deviceLabels: DEVICE_LABELS,
    jiraTestKeys,
  });
}

// Isi sel No. Test Case. Macro berisi "<", sehingga pola mengambil sampai </td> terakhir pada baris itu.
function noValueCell(jiraTestKeys: Record<string, string> | undefined): string {
  const match = bodyFor(jiraTestKeys).match(/<td><strong>No\. Test Case<\/strong><\/td><td>(.*?)<\/td><\/tr>/);
  if (!match) throw new Error('sel No. Test Case tidak ditemukan');
  return match[1];
}

const JIRA_MACRO = (key: string) =>
  `<ac:structured-macro ac:name="jira" ac:schema-version="1"><ac:parameter ac:name="key">${key}</ac:parameter></ac:structured-macro>`;

describe('jiraKeyFromValue (Requirement 94.1)', () => {
  it('extracts the key from a browse link', () => {
    expect(jiraKeyFromValue('https://jira.bri.co.id/browse/SQABRIMO26-8934')).toBe('SQABRIMO26-8934');
  });

  it('keeps a bare key as is', () => {
    expect(jiraKeyFromValue('SQABRIMO26-7385')).toBe('SQABRIMO26-7385');
  });

  it('drops query, fragment, and trailing slash after the key', () => {
    expect(jiraKeyFromValue('https://jira.bri.co.id/browse/SQA-1?focusedId=2#c')).toBe('SQA-1');
    expect(jiraKeyFromValue('https://jira.bri.co.id/browse/SQA-1/')).toBe('SQA-1');
  });

  it('trims surrounding spaces and removes characters that are invalid in XML', () => {
    expect(jiraKeyFromValue('  https://jira.bri.co.id/browse/SQA\u00011-5  ')).toBe('SQA1-5');
  });

  it('returns an empty string for a missing, blank, or key-less link', () => {
    expect(jiraKeyFromValue(undefined)).toBe('');
    expect(jiraKeyFromValue('')).toBe('');
    expect(jiraKeyFromValue('   ')).toBe('');
    expect(jiraKeyFromValue('https://jira.bri.co.id/browse/')).toBe('');
  });
});

describe('jiraMacro (Requirement 94.1)', () => {
  it('builds the Jira macro with the key parameter', () => {
    expect(jiraMacro(TEST_KEY)).toBe(JIRA_MACRO(TEST_KEY));
  });

  it('escapes XML special characters in the key', () => {
    expect(jiraMacro('A&B<C>"D\'')).toBe(JIRA_MACRO('A&amp;B&lt;C&gt;&quot;D&apos;'));
  });
});

describe('No. Test Case cell in the SC body (Requirement 94.1 and 94.2)', () => {
  it('writes "TC01 : " followed by the Jira macro with the Test key of the TC', () => {
    expect(noValueCell({ tc1: TEST_KEY })).toBe('TC01 : ' + JIRA_MACRO(TEST_KEY));
  });

  it('accepts a Test key stored as a browse link and writes only its key in the macro', () => {
    expect(noValueCell({ tc1: `https://jira.bri.co.id/browse/${TEST_KEY}` })).toBe('TC01 : ' + JIRA_MACRO(TEST_KEY));
  });

  it('uses the key of the matching TC only', () => {
    const run = {
      ...RUN,
      results: [...RUN.results, { scenarioTestCaseId: 'tc2', result: 'Pass', evidence: [] }],
    } as unknown as ProjectRun;
    const body = buildConfluenceStorageBody({
      run,
      testCases: [tc(), tc({ id: 'tc2', order: 2 })],
      deviceLabels: DEVICE_LABELS,
      jiraTestKeys: { tc2: TEST_KEY },
    });
    expect(body).toContain('<td>TC01 : </td>');
    expect(body).toContain('TC02 : ' + JIRA_MACRO(TEST_KEY));
  });

  it('writes only "TC01 : " when the project has no Test key for the TC', () => {
    expect(noValueCell(undefined)).toBe('TC01 : ');
    expect(noValueCell({})).toBe('TC01 : ');
    expect(noValueCell({ tc1: '' })).toBe('TC01 : ');
    expect(noValueCell({ tc1: '   ' })).toBe('TC01 : ');
    expect(noValueCell({ tc1: 'https://jira.bri.co.id/browse/' })).toBe('TC01 : ');
    expect(bodyFor({ tc1: '' })).not.toContain('ac:name="jira"');
  });

  it('ignores the Jira link stored on the TC itself (Requirement 94.2 only uses the Test key)', () => {
    const body = bodyFor(undefined, { jiraKey: `https://jira.bri.co.id/browse/${TEST_KEY}` });
    expect(noValueCell(undefined)).toBe('TC01 : ');
    expect(body).not.toContain('ac:name="jira"');
  });

  it('does not write the epic link or the Test Set key into the SC body (Requirement 97.3)', () => {
    // Builder tidak menerima epic maupun Test Set. Project dengan kedua key itu tetap menghasilkan body tanpa keduanya.
    const body = bodyFor({ tc1: TEST_KEY });
    expect(body).toContain(JIRA_MACRO(TEST_KEY));
    expect(body).not.toContain(EPIC_KEY);
    expect(body).not.toContain(TEST_SET_KEY);
    expect(body).not.toContain('customfield_10100');
    expect(body).not.toContain('Test Set');
    expect(body).not.toContain('/browse/');
  });
});
