// Requirement 88.2 (keputusan user): kunci Jira lama ditulis sebagai link https://jira.bri.co.id/browse/<kunci>
// di kolom No. Test Case, format "TCxx : <link>". Nilai yang sudah link tidak diubah. Kolom kosong hanya "TCxx : ".
import { buildConfluenceStorageBody, jiraCellValue } from '../confluenceBody';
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

function noValueCell(jiraKey: string | undefined): string {
  const body = buildConfluenceStorageBody({ run: RUN, testCases: [tc(jiraKey)], deviceLabels: DEVICE_LABELS });
  const match = body.match(/<td><strong>No\. Test Case<\/strong><\/td><td>([^<]*)<\/td>/);
  if (!match) throw new Error('sel No. Test Case tidak ditemukan');
  return match[1];
}

describe('jiraCellValue (Requirement 88.2)', () => {
  it('converts a legacy Jira key into the browse link', () => {
    expect(jiraCellValue('SQABRIMO26-7385')).toBe('https://jira.bri.co.id/browse/SQABRIMO26-7385');
  });

  it('keeps a value that is already a link unchanged', () => {
    const link = 'https://jira.bri.co.id/browse/SQABRIMO26-8934';
    expect(jiraCellValue(link)).toBe(link);
  });

  it('returns an empty string for a missing or blank value', () => {
    expect(jiraCellValue(undefined)).toBe('');
    expect(jiraCellValue('')).toBe('');
    expect(jiraCellValue('   ')).toBe('');
  });
});

describe('No. Test Case cell in the SC body (Requirement 88.2)', () => {
  it('writes "TC01 : " followed by the converted link when the stored value is a legacy key', () => {
    expect(noValueCell('SQABRIMO26-7385')).toBe('TC01 : https://jira.bri.co.id/browse/SQABRIMO26-7385');
  });

  it('writes an existing link as is, without a second prefix', () => {
    expect(noValueCell('https://jira.bri.co.id/browse/SQABRIMO26-8934')).toBe(
      'TC01 : https://jira.bri.co.id/browse/SQABRIMO26-8934',
    );
  });

  it('writes only "TC01 : " for an empty column (no jiraKey, or blank)', () => {
    expect(noValueCell(undefined)).toBe('TC01 : ');
    expect(noValueCell('')).toBe('TC01 : ');
    expect(noValueCell('  ')).toBe('TC01 : ');
  });
});
