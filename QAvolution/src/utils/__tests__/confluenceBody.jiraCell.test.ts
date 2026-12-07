// Requirement 88.2: kolom No. Test Case berisi "TCxx : " diikuti macro Jira Confluence (ac:name="jira")
// dengan parameter key. Kunci diambil dari link https://jira.bri.co.id/browse/<kunci>. Kolom kosong hanya "TCxx : ".
import { buildConfluenceStorageBody, jiraKeyFromValue, jiraMacro } from '../confluenceBody';
import { DEVICE_LABELS } from '../../constants/config';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';

function tc(jiraKey: string | undefined): ScenarioTestCase {
  return {
    id: 'tc1',
    projectId: 'p1',
    functionName: 'Login',
    name: 'Login Menggunakan Username dan Password Terdaftar',
    testData: 'Username',
    steps: ['Masukkan Username'],
    expectedResult: 'Login Sukses',
    order: 1,
    ...(jiraKey === undefined ? {} : { jiraKey }),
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

function bodyFor(jiraKey: string | undefined): string {
  return buildConfluenceStorageBody({ run: RUN, testCases: [tc(jiraKey)], deviceLabels: DEVICE_LABELS });
}

// Isi sel No. Test Case. Macro berisi "<", sehingga pola mengambil sampai </td> terakhir pada baris itu.
function noValueCell(jiraKey: string | undefined): string {
  const match = bodyFor(jiraKey).match(/<td><strong>No\. Test Case<\/strong><\/td><td>(.*?)<\/td><\/tr>/);
  if (!match) throw new Error('sel No. Test Case tidak ditemukan');
  return match[1];
}

const JIRA_MACRO = (key: string) =>
  `<ac:structured-macro ac:name="jira" ac:schema-version="1"><ac:parameter ac:name="key">${key}</ac:parameter></ac:structured-macro>`;

describe('jiraKeyFromValue (Requirement 88.2)', () => {
  it('extracts the key from a browse link', () => {
    expect(jiraKeyFromValue('https://jira.bri.co.id/browse/SQABRIMO26-8934')).toBe('SQABRIMO26-8934');
  });

  it('keeps a bare legacy key as is', () => {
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

describe('jiraMacro (Requirement 88.2)', () => {
  it('builds the Jira macro with the key parameter', () => {
    expect(jiraMacro('SQABRIMO26-8934')).toBe(JIRA_MACRO('SQABRIMO26-8934'));
  });

  it('escapes XML special characters in the key', () => {
    expect(jiraMacro('A&B<C>"D\'')).toBe(JIRA_MACRO('A&amp;B&lt;C&gt;&quot;D&apos;'));
  });
});

describe('No. Test Case cell in the SC body (Requirement 88.2)', () => {
  it('writes "TC01 : " followed by the Jira macro for a link', () => {
    expect(noValueCell('https://jira.bri.co.id/browse/SQABRIMO26-8934')).toBe(
      'TC01 : ' + JIRA_MACRO('SQABRIMO26-8934'),
    );
  });

  it('writes the Jira macro for a legacy key', () => {
    expect(noValueCell('SQABRIMO26-7385')).toBe('TC01 : ' + JIRA_MACRO('SQABRIMO26-7385'));
  });

  it('contains ac:name="jira" when a key exists and not when the key is empty', () => {
    expect(bodyFor('https://jira.bri.co.id/browse/SQABRIMO26-8934')).toContain('ac:name="jira"');
    expect(bodyFor(undefined)).not.toContain('ac:name="jira"');
  });

  it('writes only "TC01 : " for an empty column (no jiraKey, blank, or link without key)', () => {
    expect(noValueCell(undefined)).toBe('TC01 : ');
    expect(noValueCell('')).toBe('TC01 : ');
    expect(noValueCell('  ')).toBe('TC01 : ');
    expect(noValueCell('https://jira.bri.co.id/browse/')).toBe('TC01 : ');
  });
});
