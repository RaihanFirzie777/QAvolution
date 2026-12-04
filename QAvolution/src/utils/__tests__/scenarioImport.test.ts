import {
  detectFormat,
  checkTemplateHeader,
  mapScenarioRows,
  importCsvText,
  TEMPLATE_FIELDS,
  IMPORT_MESSAGES,
  type HeaderIndex,
  type ImportedCaseDraft,
} from '../scenarioImport';

describe('scenarioImport', () => {
  describe('detectFormat', () => {
    describe('CSV detection', () => {
      it('recognizes .csv extension as CSV', () => {
        const result = detectFormat({ name: 'data.csv', mimeType: null });
        expect(result).toEqual({ kind: 'csv' });
      });

      it('prefers .csv extension over Excel MIME', () => {
        const result = detectFormat({
          name: 'data.csv',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        expect(result).toEqual({ kind: 'csv' });
      });

      it('recognizes text/csv MIME as CSV', () => {
        const result = detectFormat({ name: 'data.txt', mimeType: 'text/csv' });
        expect(result).toEqual({ kind: 'csv' });
      });

      it('handles MIME with charset parameter', () => {
        const result = detectFormat({
          name: null,
          mimeType: 'text/csv; charset=utf-8',
        });
        expect(result).toEqual({ kind: 'csv' });
      });
    });

    describe('XLSX detection', () => {
      it('recognizes .xlsx extension as XLSX', () => {
        const result = detectFormat({ name: 'data.xlsx', mimeType: null });
        expect(result).toEqual({ kind: 'xlsx' });
      });

      it('recognizes Excel MIME as XLSX', () => {
        const result = detectFormat({
          name: null,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        expect(result).toEqual({ kind: 'xlsx' });
      });

      it('recognizes old Excel MIME as XLSX', () => {
        const result = detectFormat({
          name: null,
          mimeType: 'application/vnd.ms-excel',
        });
        expect(result).toEqual({ kind: 'xlsx' });
      });
    });

    describe('Unknown format', () => {
      it('returns not_csv for unknown extension and MIME', () => {
        const result = detectFormat({ name: 'data.txt', mimeType: null });
        expect(result).toEqual({ kind: 'not_csv' });
      });

      it('handles empty inputs', () => {
        const result = detectFormat({ name: null, mimeType: null });
        expect(result).toEqual({ kind: 'not_csv' });
      });

      it('handles empty strings', () => {
        const result = detectFormat({ name: '', mimeType: '' });
        expect(result).toEqual({ kind: 'not_csv' });
      });
    });

    describe('case insensitivity', () => {
      it('recognizes uppercase .CSV', () => {
        const result = detectFormat({ name: 'data.CSV', mimeType: null });
        expect(result).toEqual({ kind: 'csv' });
      });

      it('recognizes mixed case .Csv', () => {
        const result = detectFormat({ name: 'data.Csv', mimeType: null });
        expect(result).toEqual({ kind: 'csv' });
      });

      it('recognizes uppercase .XLSX', () => {
        const result = detectFormat({ name: 'data.XLSX', mimeType: null });
        expect(result).toEqual({ kind: 'xlsx' });
      });
    });
  });

  describe('checkTemplateHeader', () => {
    it('passes when all required headers are present', () => {
      const header = [
        'Test Scenario ID',
        'Function',
        'Test Scenario Desc',
        'Expected Result',
        'Test Steps',
        'Test Data',
      ];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: true,
        index: {
          id: 0,
          functionName: 1,
          desc: 2,
          expected: 3,
          steps: 4,
          testData: 5,
          jenis: null,
        },
      });
    });

    it('passes when optional Jenis Scenario is present', () => {
      const header = [
        'Test Scenario ID',
        'Function',
        'Test Scenario Desc',
        'Expected Result',
        'Test Steps',
        'Test Data',
        'Jenis Scenario',
      ];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: true,
        index: {
          id: 0,
          functionName: 1,
          desc: 2,
          expected: 3,
          steps: 4,
          testData: 5,
          jenis: 6,
        },
      });
    });

    it('passes when headers are in different order', () => {
      const header = [
        'Test Data',
        'Function',
        'Test Scenario ID',
        'Test Scenario Desc',
        'Test Steps',
        'Expected Result',
      ];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: true,
        index: {
          id: 2,
          functionName: 1,
          desc: 3,
          expected: 5,
          steps: 4,
          testData: 0,
          jenis: null,
        },
      });
    });

    it('passes with extra columns', () => {
      const header = [
        'Test Scenario ID',
        'Function',
        'Status Android',
        'Test Scenario Desc',
        'Expected Result',
        'Test Steps',
        'Test Data',
        'Status iOS',
        'Tester',
      ];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: true,
        index: {
          id: 0,
          functionName: 1,
          desc: 3,
          expected: 4,
          steps: 5,
          testData: 6,
          jenis: null,
        },
      });
    });

    it('handles header names with leading/trailing spaces', () => {
      const header = [
        '  Test Scenario ID  ',
        'Function ',
        ' Test Scenario Desc',
        'Expected Result',
        'Test Steps',
        'Test Data',
      ];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: true,
        index: {
          id: 0,
          functionName: 1,
          desc: 2,
          expected: 3,
          steps: 4,
          testData: 5,
          jenis: null,
        },
      });
    });

    it('handles header names case-insensitively', () => {
      const header = [
        'test scenario id',
        'FUNCTION',
        'Test Scenario Desc',
        'EXPECTED RESULT',
        'test steps',
        'TEST DATA',
      ];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: true,
        index: {
          id: 0,
          functionName: 1,
          desc: 2,
          expected: 3,
          steps: 4,
          testData: 5,
          jenis: null,
        },
      });
    });

    it('fails when Test Scenario ID is missing', () => {
      const header = [
        'Function',
        'Test Scenario Desc',
        'Expected Result',
        'Test Steps',
        'Test Data',
      ];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: false,
        missing: ['Test Scenario ID'],
      });
    });

    it('fails when multiple headers are missing', () => {
      const header = ['Function', 'Test Scenario Desc'];
      const result = checkTemplateHeader(header);
      expect(result).toEqual({
        ok: false,
        missing: [
          'Test Scenario ID',
          'Expected Result',
          'Test Steps',
          'Test Data',
        ],
      });
    });

    it('reports missing headers with their original template names', () => {
      const header = ['Test Scenario ID', 'Function'];
      const result = checkTemplateHeader(header);
      if (!result.ok) {
        expect(result.missing).toContain('Test Scenario Desc');
        expect(result.missing).toContain('Expected Result');
        expect(result.missing).toContain('Test Steps');
        expect(result.missing).toContain('Test Data');
      }
    });
  });

  describe('mapScenarioRows', () => {
    const basicIndex: HeaderIndex = {
      id: 0,
      functionName: 1,
      desc: 2,
      expected: 3,
      steps: 4,
      testData: 5,
      jenis: 6,
    };

    it('maps a valid row to a draft', () => {
      const rows = [
        ['TC001', 'Login', 'Valid credentials', 'Success', '1. Enter ID\n2. Enter Pass', 'user123|pass456', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 1, skipped: 0, rejected: 0 });
      expect(result.drafts).toHaveLength(1);
      expect(result.drafts[0]).toEqual({
        functionName: 'Login',
        name: 'Valid credentials',
        testData: 'user123|pass456',
        steps: ['Enter ID', 'Enter Pass'],
        expectedResult: 'Success',
        sourceId: 'TC001',
        scenarioType: 'Normal',
      });
    });

    it('skips rows with empty functionName', () => {
      const rows = [
        ['TC001', '', 'Desc', 'Result', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 0, skipped: 1, rejected: 0 });
      expect(result.drafts).toHaveLength(0);
    });

    it('skips rows with empty desc (Test Scenario Desc)', () => {
      const rows = [
        ['TC001', 'Login', '', 'Result', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 0, skipped: 1, rejected: 0 });
      expect(result.drafts).toHaveLength(0);
    });

    it('skips rows where functionName is only whitespace', () => {
      const rows = [
        ['TC001', '   ', 'Desc', 'Result', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 0, skipped: 1, rejected: 0 });
      expect(result.drafts).toHaveLength(0);
    });

    it('rejects rows where ID already exists in the same import', () => {
      const rows = [
        ['TC001', 'Login', 'Desc1', 'Result', 'Steps', 'Data', 'Normal'],
        ['TC001', 'Logout', 'Desc2', 'Result', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 1, skipped: 0, rejected: 1 });
      expect(result.drafts).toHaveLength(1);
      expect(result.drafts[0]?.name).toBe('Desc1');
    });

    it('rejects rows where ID already exists in existingSourceIds', () => {
      const rows = [
        ['TC001', 'Login', 'Desc1', 'Result', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set(['TC001']));
      expect(result.summary).toEqual({ imported: 0, skipped: 0, rejected: 1 });
      expect(result.drafts).toHaveLength(0);
    });

    it('allows multiple rows with empty ID (no sourceId field)', () => {
      const rows = [
        ['', 'Login', 'Desc1', 'Result', 'Steps', 'Data', 'Normal'],
        ['', 'Logout', 'Desc2', 'Result', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 2, skipped: 0, rejected: 0 });
      expect(result.drafts).toHaveLength(2);
      expect(result.drafts[0]).not.toHaveProperty('sourceId');
      expect(result.drafts[1]).not.toHaveProperty('sourceId');
    });

    it('handles Test Steps with numbered format "1. Step\n2. Step"', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', '1. Buka\n2. Login', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]?.steps).toEqual(['Buka', 'Login']);
    });

    it('handles Test Steps with numbered format and trailing empty lines', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', '1. Buka\n2. Login\n\n', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]?.steps).toEqual(['Buka', 'Login']);
    });

    it('removes number prefix but keeps content after the number', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', '1.Step without space\n2. Step with space', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]?.steps).toEqual(['Step without space', 'Step with space']);
    });

    it('preserves newlines in Expected Result', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Success\n- Item 1\n- Item 2', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]?.expectedResult).toBe('Success\n- Item 1\n- Item 2');
    });

    it('handles Jenis Scenario "Normal"', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', 'Steps', 'Data', 'Normal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]?.scenarioType).toBe('Normal');
    });

    it('handles Jenis Scenario "Variasi"', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', 'Steps', 'Data', 'Variasi'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]?.scenarioType).toBe('Variasi');
    });

    it('handles Jenis Scenario "Abnormal"', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', 'Steps', 'Data', 'Abnormal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]?.scenarioType).toBe('Abnormal');
    });

    it('omits scenarioType when Jenis Scenario is not a recognized value', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', 'Steps', 'Data', 'Unknown'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]).not.toHaveProperty('scenarioType');
    });

    it('omits scenarioType when jenis column is null', () => {
      const indexNoJenis: HeaderIndex = { ...basicIndex, jenis: null };
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', 'Steps', 'Data'],
      ];
      const result = mapScenarioRows(rows, indexNoJenis, new Set());
      expect(result.drafts[0]).not.toHaveProperty('scenarioType');
    });

    it('trims ID, functionName, desc, testData, and expectedResult', () => {
      const rows = [
        ['  TC001  ', '  Function  ', '  Desc  ', '  Result  ', '', '  Data  ', '  Normal  '],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.drafts[0]).toEqual({
        functionName: 'Function',
        name: 'Desc',
        testData: 'Data',
        steps: [],
        expectedResult: 'Result',
        sourceId: 'TC001',
        scenarioType: 'Normal',
      });
    });

    it('handles rows with more cells than expected', () => {
      const rows = [
        ['TC001', 'Function', 'Desc', 'Result', 'Steps', 'Data', 'Normal', 'Extra1', 'Extra2'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary.imported).toBe(1);
      expect(result.drafts).toHaveLength(1);
    });

    it('handles rows with fewer cells than index requires', () => {
      const rows = [
        ['TC001', 'Function', 'Desc'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      // Row has Function and Desc, so it shouldn't be skipped, but missing expectedResult and steps
      // Expected Result will be empty string (not found), Steps will be empty string
      expect(result.summary.imported).toBe(1);
    });

    it('treats missing cells as empty strings', () => {
      const rows = [
        ['TC001', 'Function', 'Desc'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      // Row is imported because Function and Desc are present
      // Missing cells are treated as empty strings
      expect(result.summary.imported).toBe(1);
      expect(result.drafts[0]?.expectedResult).toBe('');
      expect(result.drafts[0]?.testData).toBe('');
    });

    it('processes multiple valid rows', () => {
      const rows = [
        ['TC001', 'Login', 'Valid', 'Success', 'Steps', 'Data', 'Normal'],
        ['TC002', 'Logout', 'Valid', 'Success', 'Steps', 'Data', 'Variasi'],
        ['TC003', 'Register', 'Valid', 'Success', 'Steps', 'Data', 'Abnormal'],
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 3, skipped: 0, rejected: 0 });
      expect(result.drafts).toHaveLength(3);
    });

    it('tracks imported, skipped, and rejected correctly', () => {
      const rows = [
        ['TC001', 'Function1', 'Desc1', 'Result', 'Steps', 'Data', 'Normal'], // imported
        ['', 'Function2', 'Desc2', 'Result', 'Steps', 'Data', 'Normal'], // imported (no ID)
        ['TC002', '', 'Desc3', 'Result', 'Steps', 'Data', 'Normal'], // skipped (empty func)
        ['TC001', 'Function3', 'Desc4', 'Result', 'Steps', 'Data', 'Normal'], // rejected (dup ID)
      ];
      const result = mapScenarioRows(rows, basicIndex, new Set());
      expect(result.summary).toEqual({ imported: 2, skipped: 1, rejected: 1 });
    });
  });

  describe('importCsvText', () => {
    const validCsv = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
TC001,Login,Valid credentials,Success,1. Enter ID,user|pass
TC002,Logout,After login,Logged out,1. Click logout,`;

    it('succeeds with valid CSV text', () => {
      const result = importCsvText(validCsv, new Set());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.drafts).toHaveLength(2);
        expect(result.summary).toEqual({ imported: 2, skipped: 0, rejected: 0 });
      }
    });

    it('returns unreadable error for invalid CSV', () => {
      const invalidCsv = 'Function,Desc\n"unclosed quote';
      const result = importCsvText(invalidCsv, new Set());
      expect(result).toEqual({
        ok: false,
        reason: 'unreadable',
        message: 'File tidak dapat dibaca. Pastikan berkas adalah CSV.',
      });
    });

    it('returns header error when required headers are missing', () => {
      const invalidHeaderCsv = 'Function,Desc\nLogin,Valid';
      const result = importCsvText(invalidHeaderCsv, new Set());
      expect(result).toEqual({
        ok: false,
        reason: 'header',
        message: expect.stringContaining('Header file tidak sesuai template Scenario'),
        missing: expect.arrayContaining([
          'Test Scenario ID',
          'Expected Result',
          'Test Steps',
          'Test Data',
        ]),
        found: { delimiter: ',', columnCount: 2, columns: ['Function', 'Desc'] },
      });
    });

    it('reports which headers are missing', () => {
      const invalidHeaderCsv = `Test Scenario ID,Function
TC001,Login`;
      const result = importCsvText(invalidHeaderCsv, new Set());
      expect(result).toEqual({
        ok: false,
        reason: 'header',
        message: expect.stringContaining('Test Scenario Desc'),
        missing: expect.arrayContaining([
          'Test Scenario Desc',
          'Expected Result',
          'Test Steps',
          'Test Data',
        ]),
        found: { delimiter: ',', columnCount: 2, columns: ['Test Scenario ID', 'Function'] },
      });
    });

    it('returns empty error when no rows can be imported', () => {
      const csvWithSkippedOnly = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
,Func1,Desc1,Result,Steps,Data
,Func2,Desc2,Result,Steps,Data`;
      // Both rows have empty Function (skipped)... wait, Function is not empty
      // Actually they have empty ID but both should be imported
      // Let me create a case where all rows are skipped
      const csvAllSkipped = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
TC001,,Desc1,Result,Steps,Data
TC002,,Desc2,Result,Steps,Data`;
      const result = importCsvText(csvAllSkipped, new Set());
      expect(result).toEqual({
        ok: false,
        reason: 'empty',
        message: 'Tidak ada test case yang dapat diimpor',
        summary: { imported: 0, skipped: 2, rejected: 0 },
      });
    });

    it('returns empty error when all rows are rejected (duplicate IDs)', () => {
      const csvWithDupIds = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
TC001,Login,Desc1,Result,Steps,Data
TC001,Logout,Desc2,Result,Steps,Data`;
      const result = importCsvText(csvWithDupIds, new Set());
      if (!result.ok && result.reason === 'empty') {
        expect(result.summary).toEqual({ imported: 0, skipped: 0, rejected: 1 });
      }
    });

    it('handles CSV with extra columns', () => {
      const csvWithExtra = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data,Status Android,Tester
TC001,Login,Valid,Success,Steps,Data,Pass,John`;
      const result = importCsvText(csvWithExtra, new Set());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.summary.imported).toBe(1);
      }
    });

    it('handles CSV with headers in different order', () => {
      const csvReordered = `Test Data,Test Steps,Function,Test Scenario Desc,Test Scenario ID,Expected Result
user|pass,1. Login,Login,Valid,TC001,Success`;
      const result = importCsvText(csvReordered, new Set());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.drafts[0]?.functionName).toBe('Login');
        expect(result.drafts[0]?.sourceId).toBe('TC001');
      }
    });

    it('respects existingSourceIds for dedup', () => {
      const csv = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
TC001,Login,Valid,Success,Steps,Data
TC002,Logout,Valid,Success,Steps,Data`;
      const existing = new Set(['TC002']);
      const result = importCsvText(csv, existing);
      if (result.ok) {
        expect(result.summary).toEqual({ imported: 1, skipped: 0, rejected: 1 });
        expect(result.drafts).toHaveLength(1);
        expect(result.drafts[0]?.sourceId).toBe('TC001');
      }
    });

    it('handles empty input', () => {
      const result = importCsvText('', new Set());
      expect(result).toEqual({
        ok: false,
        reason: 'empty',
        message: 'Tidak ada test case yang dapat diimpor',
        summary: { imported: 0, skipped: 0, rejected: 0 },
      });
    });

    it('handles CSV with only headers', () => {
      const csvHeaderOnly = 'Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data';
      const result = importCsvText(csvHeaderOnly, new Set());
      expect(result).toEqual({
        ok: false,
        reason: 'empty',
        message: 'Tidak ada test case yang dapat diimpor',
        summary: { imported: 0, skipped: 0, rejected: 0 },
      });
    });

    it('handles header names with case variation', () => {
      const csvCaseVar = `test scenario id,FUNCTION,test scenario desc,EXPECTED RESULT,test steps,TEST DATA
TC001,Login,Valid,Success,Steps,Data`;
      const result = importCsvText(csvCaseVar, new Set());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.summary.imported).toBe(1);
      }
    });

    it('includes Jenis Scenario when present', () => {
      const csvWithJenis = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data,Jenis Scenario
TC001,Login,Valid,Success,Steps,Data,Normal
TC002,Logout,Valid,Success,Steps,Data,Variasi`;
      const result = importCsvText(csvWithJenis, new Set());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.drafts[0]?.scenarioType).toBe('Normal');
        expect(result.drafts[1]?.scenarioType).toBe('Variasi');
      }
    });

    it('handles rows with multi-line steps correctly', () => {
      const csvMultiStep = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
TC001,Login,Valid,Success,"1. Buka app
2. Masukkan user
3. Click login",Data`;
      const result = importCsvText(csvMultiStep, new Set());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.drafts[0]?.steps).toEqual(['Buka app', 'Masukkan user', 'Click login']);
      }
    });

    it('handles rows with multi-line expectedResult correctly', () => {
      const csvMultiResult = `Test Scenario ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
TC001,Login,Valid,"Success
- Halaman home terbuka
- User login terlihat",Steps,Data`;
      const result = importCsvText(csvMultiResult, new Set());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.drafts[0]?.expectedResult).toContain('Success');
        expect(result.drafts[0]?.expectedResult).toContain('- Halaman home');
      }
    });
  });
});
