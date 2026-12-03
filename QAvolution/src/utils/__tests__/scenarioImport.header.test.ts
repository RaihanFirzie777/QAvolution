import {
  checkTemplateHeader,
  importCsvText,
  normalizeHeaderName,
  REQUIRED_HEADERS,
} from '../scenarioImport';

const BOM = '\uFEFF';
const NBSP = '\u00A0';

const REQUIRED_ROW = [
  'Test Scenario ID',
  'Function',
  'Test Scenario Desc',
  'Expected Result',
  'Test Steps',
  'Test Data',
];

describe('normalizeHeaderName', () => {
  it('menghapus BOM U+FEFF di awal', () => {
    expect(normalizeHeaderName(`${BOM}Test Scenario ID`)).toBe('test scenario id');
  });

  it('menghapus BOM di tengah teks tanpa menyisakan karakter', () => {
    expect(normalizeHeaderName(`Test${BOM} Scenario ID`)).toBe('test scenario id');
  });

  it('mengganti spasi tidak putus U+00A0 menjadi spasi biasa', () => {
    expect(normalizeHeaderName(`Test${NBSP}Scenario${NBSP}ID`)).toBe('test scenario id');
  });

  it('mengganti spasi Unicode lain (en space, thin space, spasi ideografik) menjadi spasi', () => {
    expect(normalizeHeaderName('Test\u2002Scenario\u2009ID')).toBe('test scenario id');
    expect(normalizeHeaderName('Test\u3000Scenario ID')).toBe('test scenario id');
  });

  it('menggabungkan spasi berulang, tab, dan baris baru menjadi satu spasi', () => {
    expect(normalizeHeaderName('Test    Scenario\t\tID')).toBe('test scenario id');
    expect(normalizeHeaderName('Test\nScenario ID')).toBe('test scenario id');
  });

  it('memangkas spasi biasa dan spasi tidak putus di awal dan akhir', () => {
    expect(normalizeHeaderName(`${NBSP} ${BOM}  Function ${NBSP}`)).toBe('function');
  });

  it('membuang tanda kutip, titik, dan titik dua di awal dan akhir', () => {
    expect(normalizeHeaderName('"Function"')).toBe('function');
    expect(normalizeHeaderName("'Expected Result'")).toBe('expected result');
    expect(normalizeHeaderName('Test Steps:')).toBe('test steps');
    expect(normalizeHeaderName('.Test Data.')).toBe('test data');
    expect(normalizeHeaderName('\u201CTest Data\u201D')).toBe('test data');
  });

  it('tidak mengubah tanda baca di tengah nama', () => {
    expect(normalizeHeaderName('Test Scenario.ID')).toBe('test scenario.id');
  });

  it('mengubah huruf menjadi kecil', () => {
    expect(normalizeHeaderName('EXPECTED RESULT')).toBe('expected result');
  });

  it('menghasilkan string kosong untuk input yang hanya berisi spasi dan BOM', () => {
    expect(normalizeHeaderName(`${BOM}${NBSP}  `)).toBe('');
  });
});

describe('checkTemplateHeader dengan header kotor', () => {
  it('menerima header dengan BOM di sel pertama', () => {
    const header = [`${BOM}Test Scenario ID`, ...REQUIRED_ROW.slice(1)];
    const result = checkTemplateHeader(header);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.index.id).toBe(0);
  });

  it('menerima header yang memakai spasi tidak putus di tengah nama', () => {
    const header = REQUIRED_ROW.map((name) => name.replace(/ /g, NBSP));
    const result = checkTemplateHeader(header);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.index).toEqual({
        id: 0,
        functionName: 1,
        desc: 2,
        expected: 3,
        steps: 4,
        testData: 5,
        jenis: null,
      });
    }
  });

  it('menerima header dengan spasi berlebih dan variasi huruf', () => {
    const header = ['  test   SCENARIO  id ', 'FUNCTION', 'test scenario    desc', 'Expected  Result', 'TEST STEPS', ' test data '];
    const result = checkTemplateHeader(header);
    expect(result.ok).toBe(true);
  });

  it('menerima header dengan tanda kutip di sekitar nama', () => {
    const header = REQUIRED_ROW.map((name) => `"${name}"`);
    const result = checkTemplateHeader(header);
    expect(result.ok).toBe(true);
  });

  it('menerima header dengan kombinasi BOM, NBSP, dan huruf besar', () => {
    const header = [
      `${BOM}TEST${NBSP}SCENARIO${NBSP}ID`,
      `Function${NBSP}`,
      'Test Scenario Desc',
      `${NBSP}Expected Result`,
      'test steps',
      'TEST DATA',
    ];
    const result = checkTemplateHeader(header);
    expect(result.ok).toBe(true);
  });

  it('tetap menolak header bila kolom wajib memang tidak ada, dengan nama template asli', () => {
    const header = [`${BOM}Test${NBSP}Scenario ID`, 'Function', 'Test Steps'];
    const result = checkTemplateHeader(header);
    expect(result).toEqual({
      ok: false,
      missing: ['Test Scenario Desc', 'Expected Result', 'Test Data'],
    });
  });

  it('memakai nama template asli di daftar hilang walau header asli berbeda huruf', () => {
    const result = checkTemplateHeader(['TEST SCENARIO ID']);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      for (const name of result.missing) {
        expect(REQUIRED_HEADERS).toContain(name);
      }
      expect(result.missing).toContain('Test Scenario Desc');
    }
  });
});

describe('importCsvText dengan header dari Google Sheets atau Excel', () => {
  it('menerima CSV dengan BOM di awal dan spasi tidak putus di header', () => {
    const csv = `${BOM}Test${NBSP}Scenario${NBSP}ID,Function,Test Scenario Desc,Expected Result,Test Steps,Test Data
TC001,Login,Valid,Success,1. Buka,user|pass`;
    const result = importCsvText(csv, new Set());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.drafts[0]?.sourceId).toBe('TC001');
      expect(result.summary.imported).toBe(1);
    }
  });

  it('menerima CSV dengan header berbeda huruf dan tanda kutip', () => {
    const csv = `"test scenario id","FUNCTION","TEST SCENARIO DESC","expected result","Test Steps:","test data"
TC001,Login,Valid,Success,1. Buka,user|pass`;
    const result = importCsvText(csv, new Set());
    expect(result.ok).toBe(true);
  });

  it('tetap menolak CSV dan menyebut kolom yang benar-benar hilang', () => {
    const csv = `${BOM}Test Scenario ID,Function,Test Scenario Desc
TC001,Login,Valid`;
    const result = importCsvText(csv, new Set());
    expect(result).toEqual({
      ok: false,
      reason: 'header',
      message: 'Header file tidak sesuai template Scenario: Expected Result, Test Steps, Test Data',
      missing: ['Expected Result', 'Test Steps', 'Test Data'],
      found: { delimiter: ',', columnCount: 3, columns: ['Test Scenario ID', 'Function', 'Test Scenario Desc'] },
    });
  });
});
