// Phase 11 Part 4 task 36.1: logika murni SQA Generate.
// **Validates: Requirements 27.1, 27.2, 27.3**
import fc from 'fast-check';

import { PRODUCT_APPS, SQA_PROJECT_CODE_BY_PRODUCT } from '../../constants/config';
import { DICT, MODULES } from '../../i18n/locales';
import { workingMonthsLabel } from '../../store/scenarioJira';
import type { ScMeta } from '../../services/scCollab';
import type { ParsedScTc } from '../confluenceTcParse';
import {
  SQA_ERROR_KEYS,
  SQA_PROJECT_KEY_PATTERN,
  buildSqaTestInputs,
  checkSqaPage,
  epicTitleFromPageTitle,
  isSqaPage,
  suggestProjectKey,
  validateProjectKey,
  validateScPageLink,
} from '../sqaGenerate';

function tc(position: number, over: Partial<ParsedScTc> = {}): ParsedScTc {
  return {
    position,
    testCaseNo: position,
    jiraKey: null,
    functionName: 'Transfer',
    name: `Scenario ${position}`,
    testData: '',
    steps: ['Buka aplikasi', 'Tekan Transfer'],
    expectedResult: 'Berhasil',
    result: null,
    complete: true,
    ...over,
  };
}

const textArb = fc.string({ maxLength: 20 });
const tcListArb = fc
  .array(
    fc.record({
      name: textArb,
      expectedResult: textArb,
      steps: fc.array(textArb, { maxLength: 4 }),
    }),
    { maxLength: 15 },
  )
  .map((items) => items.map((it, i) => tc(i + 1, it)));

describe('SQA_PROJECT_CODE_BY_PRODUCT', () => {
  it('memakai id produk di PRODUCT_APPS', () => {
    const ids = PRODUCT_APPS.map((p) => p.id);
    for (const key of Object.keys(SQA_PROJECT_CODE_BY_PRODUCT)) expect(ids).toContain(key);
    expect(SQA_PROJECT_CODE_BY_PRODUCT).toEqual({ brimo: 'BRIMO', qita: 'QITA', brilink: 'BRILINK' });
  });
});

describe('suggestProjectKey', () => {
  it('BRImo 2026 menjadi SQABRIMO26', () => {
    expect(suggestProjectKey('brimo', new Date(2026, 4, 10))).toBe('SQABRIMO26');
    expect(suggestProjectKey('brilink', new Date(2030, 0, 1))).toBe('SQABRILINK30');
    expect(suggestProjectKey('qita', new Date(2005, 11, 31))).toBe('SQAQITA05');
  });

  it('produk tanpa kode atau tanggal tidak valid menghasilkan string kosong', () => {
    expect(suggestProjectKey('unknown', new Date(2026, 0, 1))).toBe('');
    expect(suggestProjectKey('constructor', new Date(2026, 0, 1))).toBe('');
    expect(suggestProjectKey('brimo', new Date(NaN))).toBe('');
  });

  it('property: saran untuk produk berkode selalu lolos validateProjectKey', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(SQA_PROJECT_CODE_BY_PRODUCT)),
        fc.integer({ min: 1000, max: 9999 }),
        fc.integer({ min: 0, max: 11 }),
        (productId, year, month) => {
          const key = suggestProjectKey(productId, new Date(year, month, 15));
          const yy = String(year % 100).padStart(2, '0');
          expect(key).toBe(`SQA${SQA_PROJECT_CODE_BY_PRODUCT[productId]}${yy}`);
          expect(validateProjectKey(key)).toEqual({ ok: true, key });
        },
      ),
    );
  });
});

describe('validateProjectKey', () => {
  it('menormalkan trim dan huruf besar', () => {
    expect(validateProjectKey('  sqabrimo26 ')).toEqual({ ok: true, key: 'SQABRIMO26' });
  });

  it('menolak kosong dan bentuk salah dengan kunci i18n', () => {
    expect(validateProjectKey('   ')).toEqual({ ok: false, errorKey: SQA_ERROR_KEYS.keyBlank });
    for (const bad of ['S', '1SQA', 'SQA-BRIMO', 'SQA BRIMO', 'A'.repeat(31)]) {
      expect(validateProjectKey(bad)).toEqual({ ok: false, errorKey: SQA_ERROR_KEYS.keyInvalid });
    }
    expect(validateProjectKey('A'.repeat(30)).ok).toBe(true);
  });

  it('property: hasil sama dengan pola setelah trim dan huruf besar', () => {
    const keyish = fc.stringMatching(/^\s{0,2}[A-Za-z0-9_ \-]{0,32}\s{0,2}$/);
    fc.assert(
      fc.property(fc.oneof(fc.string({ maxLength: 34 }), keyish), (raw) => {
        const norm = raw.trim().toUpperCase();
        const r = validateProjectKey(raw);
        expect(r.ok).toBe(norm !== '' && SQA_PROJECT_KEY_PATTERN.test(norm));
        if (r.ok) expect(r.key).toBe(norm);
      }),
    );
  });
});

describe('validateScPageLink', () => {
  it('menerima link halaman Confluence BRI', () => {
    const r = validateScPageLink(' https://confluence.bri.co.id/pages/viewpage.action?pageId=123 ');
    expect(r.ok && r.url).toBe('https://confluence.bri.co.id/pages/viewpage.action?pageId=123');
    expect(r.ok && r.link.pageId).toBe('123');
  });

  it('menolak link kosong, bukan https, host lain, kredensial, dan bentuk tidak dikenal', () => {
    expect(validateScPageLink('')).toEqual({ ok: false, errorKey: SQA_ERROR_KEYS.linkBlank });
    expect(validateScPageLink('http://confluence.bri.co.id/x/abcd')).toEqual({
      ok: false,
      errorKey: SQA_ERROR_KEYS.linkNotHttps,
    });
    expect(validateScPageLink('https://evil.example.com/x/abcd')).toEqual({
      ok: false,
      errorKey: SQA_ERROR_KEYS.linkHostNotAllowed,
    });
    expect(validateScPageLink('https://u:p@confluence.bri.co.id/x/abcd')).toEqual({
      ok: false,
      errorKey: SQA_ERROR_KEYS.linkCredentials,
    });
    expect(validateScPageLink('https://confluence.bri.co.id/foo')).toEqual({
      ok: false,
      errorKey: SQA_ERROR_KEYS.linkUnrecognized,
    });
  });
});

describe('epicTitleFromPageTitle', () => {
  it('membuang awalan "SC - "', () => {
    expect(epicTitleFromPageTitle('SC - Transfer')).toBe('Transfer');
    expect(epicTitleFromPageTitle('  sc-Transfer Antar Bank ')).toBe('Transfer Antar Bank');
    expect(epicTitleFromPageTitle('SC   -   Top Up')).toBe('Top Up');
    expect(epicTitleFromPageTitle('Transfer')).toBe('Transfer');
    expect(epicTitleFromPageTitle('SCORE - Top Up')).toBe('SCORE - Top Up');
    expect(epicTitleFromPageTitle('SC - ')).toBe('');
    expect(epicTitleFromPageTitle('')).toBe('');
  });
});

describe('checkSqaPage', () => {
  it('menolak halaman tanpa TC', () => {
    expect(checkSqaPage({ tcs: [] })).toEqual({
      ok: false,
      reason: 'noTestCases',
      errorKey: SQA_ERROR_KEYS.noTestCases,
    });
  });

  it('menolak halaman ber-SQA lewat jiraKey TC', () => {
    const tcs = [tc(1), tc(2, { jiraKey: 'SQABRIMO26-101' })];
    expect(isSqaPage(tcs)).toBe(true);
    const meta: ScMeta = { testSetKey: null, testKeys: {} };
    expect(checkSqaPage({ tcs, meta })).toEqual({
      ok: false,
      reason: 'alreadySqa',
      errorKey: SQA_ERROR_KEYS.alreadySqa,
    });
  });

  it('menolak halaman ber-SQA lewat key Test Set di qav.meta', () => {
    const meta: ScMeta = { testSetKey: 'SQABRIMO26-9001', testKeys: {} };
    expect(checkSqaPage({ tcs: [tc(1)], meta })).toEqual({
      ok: false,
      reason: 'alreadySqa',
      errorKey: SQA_ERROR_KEYS.alreadySqa,
    });
  });

  it('menolak halaman ber-SQA lewat key Epic atau key Test di qav.meta', () => {
    const rejected = { ok: false, reason: 'alreadySqa', errorKey: SQA_ERROR_KEYS.alreadySqa };
    const withEpic: ScMeta = { testSetKey: null, testKeys: {}, epicKey: 'SQABRIMO26-1' };
    expect(checkSqaPage({ tcs: [tc(1)], meta: withEpic })).toEqual(rejected);
    const withTest: ScMeta = { testSetKey: null, testKeys: { 'tc-1': 'SQABRIMO26-2' } };
    expect(checkSqaPage({ tcs: [tc(1)], meta: withTest })).toEqual(rejected);
  });

  it('menerima halaman ber-TC tanpa key Jira', () => {
    expect(checkSqaPage({ tcs: [tc(1), tc(2, { jiraKey: '  ' })], meta: { testSetKey: null } })).toEqual({ ok: true });
    expect(checkSqaPage({ tcs: [tc(1)], meta: null })).toEqual({ ok: true });
    expect(checkSqaPage({ tcs: [tc(1)], meta: { testSetKey: null, testKeys: { a: ' ' }, epicKey: '' } })).toEqual({
      ok: true,
    });
  });
});

describe('buildSqaTestInputs', () => {
  it('memetakan TC ke input Test dengan Working Months bulan berjalan', () => {
    const now = new Date(2026, 11, 3);
    expect(buildSqaTestInputs([tc(1), tc(2)], now)).toEqual({
      workingMonths: '12-Dec',
      testCases: [
        { id: 'tc-1', name: 'Scenario 1', expectedResult: 'Berhasil', steps: ['Buka aplikasi', 'Tekan Transfer'] },
        { id: 'tc-2', name: 'Scenario 2', expectedResult: 'Berhasil', steps: ['Buka aplikasi', 'Tekan Transfer'] },
      ],
    });
  });

  it('property: urutan dan jumlah dipertahankan, id stabil per posisi', () => {
    fc.assert(
      fc.property(tcListArb, fc.integer({ min: 0, max: 11 }), (tcs, month) => {
        const now = new Date(2026, month, 1);
        const out = buildSqaTestInputs(tcs, now);
        expect(out.workingMonths).toBe(workingMonthsLabel(now));
        expect(out.testCases).toHaveLength(tcs.length);
        out.testCases.forEach((t, i) => {
          expect(t).toEqual({
            id: `tc-${tcs[i].position}`,
            name: tcs[i].name,
            expectedResult: tcs[i].expectedResult,
            steps: tcs[i].steps,
          });
        });
        expect(new Set(out.testCases.map((t) => t.id)).size).toBe(tcs.length);
        expect(buildSqaTestInputs(tcs, now)).toEqual(out);
      }),
    );
  });
});

describe('locale sqa', () => {
  it('id dan en punya kunci sqa.* yang identik dan semua SQA_ERROR_KEYS terdaftar', () => {
    const mod = MODULES.sqa;
    expect(mod).toBeDefined();
    expect(Object.keys(mod.en).sort()).toEqual(Object.keys(mod.id).sort());
    for (const key of Object.keys(mod.id)) expect(key.startsWith('sqa.')).toBe(true);
    for (const key of Object.values(SQA_ERROR_KEYS)) {
      expect(DICT.id[key]).toBeTruthy();
      expect(DICT.en[key]).toBeTruthy();
    }
  });
});
