// src/utils/__tests__/sharedImport.test.ts
// Phase 11 task 11.1: bagian murni layar "Import dari Link" (Requirement 8.2, 8.3, 8.4, 8.7, 8.9).
// Phase 11 Part 2 task 20.1: kode bagikan pada import (Requirement 12.4) dan nama "Collab - Import From SC Page" (18.1).
import * as fc from 'fast-check';

import { DICT } from '../../i18n/locales';
import type { ParsedScTc } from '../confluenceTcParse';
import type { ResolvedCreator } from '../creatorIdentity';
import { buildShareLink } from '../shareCode';
import {
  previewSharedLink,
  projectTitleFromPage,
  readFailureKey,
  readShareInput,
  resolveShareCode,
  SHARED_IMPORT_ERROR_KEYS,
  SHARED_IMPORT_TEXT_KEYS,
  summarizeSharedResults,
  validateShareLink,
  type PreviewDeps,
  type SharedCreatorRead,
  type SharedPageReadResult,
  type SharedVerifyResult,
} from '../sharedImport';

const BASE = 'https://confluence.bri.co.id';
const LINK = `${BASE}/pages/viewpage.action?pageId=555`;
const CODE = '123456';
const PN = '90187245';
const CODED = buildShareLink(LINK, CODE, PN);
const VALID: SharedVerifyResult = { ok: true, status: 'valid', creatorPn: PN, creatorName: 'Pembuat Satu' };

function tc(n: number, result: ParsedScTc['result'] = null): ParsedScTc {
  return {
    position: n,
    testCaseNo: n,
    jiraKey: null,
    functionName: 'F',
    name: `S${n}`,
    testData: '',
    steps: ['a'],
    expectedResult: 'ok',
    result,
    complete: true,
  };
}

function okPage(tcs: ParsedScTc[], over: Partial<Extract<SharedPageReadResult, { ok: true }>> = {}): SharedPageReadResult {
  return { ok: true, tcs, title: 'SC - Transfer', parentId: '444', pageId: '555', pageUrl: LINK, baseUrl: BASE, ...over };
}

function deps(read: PreviewDeps['read'], pat = true, verify: PreviewDeps['verify'] = async () => VALID) {
  const hasPat = jest.fn(async () => pat);
  const readFn = jest.fn(read);
  const verifyFn = jest.fn(verify);
  return { hasPat, read: readFn, verify: verifyFn };
}

describe('validateShareLink', () => {
  it('menerima link halaman BRI berbagai bentuk', () => {
    for (const url of [
      LINK,
      `  ${LINK}  `,
      `${BASE}/spaces/QA/pages/555/Judul`,
      `${BASE}/display/QA/SC+-+Transfer`,
      `${BASE}/x/AbCdEf`,
    ]) {
      expect(validateShareLink(url)).toEqual({ ok: true, url: url.trim() });
    }
  });

  it('fragmen #QAV<kode>.<PN> dibuang sebelum link diperiksa', () => {
    expect(validateShareLink(CODED)).toEqual({ ok: true, url: LINK });
    expect(validateShareLink(`  ${LINK}#qav000042.abc  `)).toEqual({ ok: true, url: LINK });
    expect(validateShareLink(`${BASE}/x/AbCdEf#QAV${CODE}.${PN}`)).toEqual({ ok: true, url: `${BASE}/x/AbCdEf` });
  });

  it('menolak link kosong, bukan https, host asing, dan tanpa pageId', () => {
    expect(validateShareLink('   ')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.blank });
    expect(validateShareLink('http://confluence.bri.co.id/pages/viewpage.action?pageId=1')).toEqual({
      ok: false,
      errorKey: SHARED_IMPORT_ERROR_KEYS.notHttps,
    });
    expect(validateShareLink('https://evil.example.com/pages/viewpage.action?pageId=1')).toEqual({
      ok: false,
      errorKey: SHARED_IMPORT_ERROR_KEYS.host,
    });
    expect(validateShareLink(`${BASE}/pages/viewpage.action?pageId=`)).toEqual({
      ok: false,
      errorKey: SHARED_IMPORT_ERROR_KEYS.invalid,
    });
    expect(validateShareLink(`${BASE}/pages/viewpage.action`)).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.invalid });
    expect(validateShareLink('bukan link')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.notHttps });
  });
});

describe('readShareInput dan resolveShareCode (Requirement 12.4)', () => {
  it('membaca kode dan PN pembuat dari fragmen #QAV<kode>.<PN>', () => {
    expect(readShareInput(CODED)).toEqual({ link: LINK, code: CODE, pn: PN });
    expect(readShareInput(`  ${LINK}#qav000042.abc12  `)).toEqual({ link: LINK, code: '000042', pn: 'abc12' });
  });

  it('link tanpa fragmen: kode dan PN null', () => {
    expect(readShareInput(LINK)).toEqual({ link: LINK, code: null, pn: null });
    expect(readShareInput(`${LINK}#bagian`)).toEqual({ link: LINK, code: null, pn: null });
    expect(readShareInput('')).toEqual({ link: '', code: null, pn: null });
  });

  it('pesan bagikan utuh yang ditempel: link berkode atau baris "Kode:" dikenali', () => {
    const withFragment = `Bergabung ke project "X" di QAvolution, tempel link ini:\n${CODED}\nKode: ${CODE}`;
    expect(readShareInput(withFragment)).toEqual({ link: LINK, code: CODE, pn: PN });
    const lineOnly = `Bergabung ke project "X" di QAvolution, tempel link ini:\n${LINK}\nKode: 654321`;
    expect(readShareInput(lineOnly)).toEqual({ link: LINK, code: '654321', pn: null });
    expect(validateShareLink(lineOnly)).toEqual({ ok: true, url: LINK });
  });

  it('resolveShareCode: kode dari link didahulukan, selain itu kode ketikan 6 digit, selain itu null', () => {
    expect(resolveShareCode({ link: LINK, code: CODE, pn: null }, '999999')).toBe(CODE);
    expect(resolveShareCode({ link: LINK, code: null, pn: null }, ' 654321 ')).toBe('654321');
    expect(resolveShareCode({ link: LINK, code: null, pn: null }, '')).toBeNull();
    expect(resolveShareCode({ link: LINK, code: null, pn: null }, '12345')).toBeNull();
    expect(resolveShareCode({ link: LINK, code: null, pn: null }, '12a456')).toBeNull();
  });

  /** **Validates: Requirements 12.4** */
  it('properti: link berkode selalu terbaca kembali sama dan tidak mengubah hasil validateShareLink', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 999999 }).map((n) => String(n).padStart(6, '0')),
        fc
          .array(fc.constantFrom(...'abcXYZ0129'.split('')), { minLength: 3, maxLength: 10 })
          .map((chars) => chars.join('')),
        (code, pn) => {
          const coded = buildShareLink(LINK, code, pn);
          expect(readShareInput(coded)).toEqual({ link: LINK, code, pn });
          expect(validateShareLink(coded)).toEqual(validateShareLink(LINK));
        },
      ),
    );
  });
});

describe('projectTitleFromPage', () => {
  it('membuang awalan "SC - " dan spasi tepi', () => {
    expect(projectTitleFromPage('SC - Transfer antar bank')).toBe('Transfer antar bank');
    expect(projectTitleFromPage('  sc -   Transfer  ')).toBe('Transfer');
    expect(projectTitleFromPage('Tanpa awalan')).toBe('Tanpa awalan');
    expect(projectTitleFromPage(null)).toBe('');
  });
});

describe('summarizeSharedResults', () => {
  it('menghitung Pass, Fail, Blocked, dan Not run', () => {
    expect(summarizeSharedResults([tc(1, 'Pass'), tc(2, 'Pass'), tc(3, 'Fail'), tc(4, 'Blocked'), tc(5), tc(6)])).toEqual({
      pass: 2,
      fail: 1,
      blocked: 1,
      notRun: 2,
    });
    expect(summarizeSharedResults([])).toEqual({ pass: 0, fail: 0, blocked: 0, notRun: 0 });
  });
});

describe('readFailureKey', () => {
  it('memetakan setiap reason ke pesan yang sesuai', () => {
    expect(readFailureKey('config')).toBe(SHARED_IMPORT_ERROR_KEYS.invalid);
    expect(readFailureKey('pat')).toBe(SHARED_IMPORT_ERROR_KEYS.patRejected);
    expect(readFailureKey('forbidden')).toBe(SHARED_IMPORT_ERROR_KEYS.forbidden);
    expect(readFailureKey('notFound')).toBe(SHARED_IMPORT_ERROR_KEYS.notFound);
    expect(readFailureKey('network')).toBe(SHARED_IMPORT_ERROR_KEYS.network);
    expect(readFailureKey('error')).toBe(SHARED_IMPORT_ERROR_KEYS.unexpected);
  });

  it('pesan izin, tidak ditemukan, dan jaringan sesuai isi yang diminta', () => {
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.forbidden]).toContain('tidak punya izin membuka halaman ini');
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.patRejected]).toContain('tidak punya izin membuka halaman ini');
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.notFound]).toContain('Halaman tidak ditemukan');
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.network]).toContain('Periksa koneksi/VPN');
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.noPat]).toBe('PAT Confluence belum ada. Tambahkan di halaman Profil.');
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.notSc]).toBe('Halaman ini bukan halaman SC QAvolution');
  });

  it('pesan kode: "Kode tidak sesuai" dan "Link ini belum dibagikan lewat QAvolution"', () => {
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.codeMismatch]).toBe('Kode tidak sesuai');
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.notShared]).toBe('Link ini belum dibagikan lewat QAvolution');
    expect(DICT.id[SHARED_IMPORT_ERROR_KEYS.codeRequired]).toContain('6 digit');
  });
});

describe('previewSharedLink', () => {
  it('link tidak valid: tidak memeriksa PAT, tidak membaca, dan tidak memverifikasi', async () => {
    const d = deps(async () => okPage([tc(1)]));
    expect(await previewSharedLink('https://evil.example.com/x', d, CODE, 'collab')).toEqual({
      ok: false,
      errorKey: SHARED_IMPORT_ERROR_KEYS.host,
    });
    expect(d.hasPat).not.toHaveBeenCalled();
    expect(d.read).not.toHaveBeenCalled();
    expect(d.verify).not.toHaveBeenCalled();
  });

  it('tanpa kode (link polos dan kolom kode kosong atau bukan 6 digit): halaman dibaca dulu, lalu diminta kode, tanpa verifikasi', async () => {
    for (const manual of [undefined, '', '12345', '1234567', '12ab56']) {
      const d = deps(async () => okPage([tc(1)]));
      const out = manual === undefined ? await previewSharedLink(LINK, d, '', 'collab') : await previewSharedLink(LINK, d, manual, 'collab');
      expect(out).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.codeRequired });
      expect(d.hasPat).toHaveBeenCalledTimes(1);
      expect(d.read).toHaveBeenCalledTimes(1);
      expect(d.verify).not.toHaveBeenCalled();
    }
  });
  it('tanpa kode dan tanpa PAT: galat PAT, tanpa jaringan', async () => {
    const d = deps(async () => okPage([tc(1)]), false);
    expect(await previewSharedLink(LINK, d, '', 'collab')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.noPat });
    expect(d.read).not.toHaveBeenCalled();
  });

  it('tanpa PAT: galat PAT belum ada dan tidak ada panggilan jaringan', async () => {
    const d = deps(async () => okPage([tc(1)]), false);
    expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.noPat });
    expect(d.read).not.toHaveBeenCalled();
    expect(d.verify).not.toHaveBeenCalled();
  });

  it('halaman tanpa TC ditolak sebagai bukan halaman SC (sebelum verifikasi)', async () => {
    const d = deps(async () => okPage([]));
    expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.notSc });
    expect(d.verify).not.toHaveBeenCalled();
  });

  it('kegagalan baca dipetakan lewat reason dan verifikasi tidak dijalankan', async () => {
    for (const reason of ['pat', 'forbidden', 'notFound', 'network', 'error', 'config'] as const) {
      const d = deps(async () => ({ ok: false, reason, message: 'x' }));
      expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: readFailureKey(reason) });
      expect(d.verify).not.toHaveBeenCalled();
    }
  });

  it('pembacaan yang melempar menjadi galat tak terduga', async () => {
    const d = deps(async () => {
      throw new Error('boom');
    });
    expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.unexpected });
  });

  it('pratinjau (kode di link): halaman dibaca dengan link tanpa fragmen, kode diverifikasi di halaman itu, pembuat ikut', async () => {
    const tcs = [tc(1, 'Pass'), tc(2, 'Fail'), tc(3, 'Blocked'), tc(4)];
    const d = deps(async () => okPage(tcs));
    const out = await previewSharedLink(`  ${CODED}  `, d, '', 'collab');
    expect(d.read).toHaveBeenCalledWith(LINK);
    expect(d.verify).toHaveBeenCalledWith({ pageId: '555', pageUrl: LINK, code: CODE });
    expect(out).toEqual({
      ok: true,
      preview: {
        title: 'Transfer',
        tcCount: 4,
        summary: { pass: 1, fail: 1, blocked: 1, notRun: 1 },
        page: { pageId: '555', pageUrl: LINK, parentId: '444', baseUrl: BASE },
        tcs,
        creator: { pn: PN, name: 'Pembuat Satu', source: 'share' },
        isCreator: false,
        jiraTestSetKey: null,
      },
    });
  });

  it('pratinjau (kode diketik): kode ketikan dipakai bila link tanpa kode, dan kode di link didahulukan', async () => {
    const typed = deps(async () => okPage([tc(1)]));
    expect((await previewSharedLink(LINK, typed, ' 654321 ', 'collab')).ok).toBe(true);
    expect(typed.verify).toHaveBeenCalledWith({ pageId: '555', pageUrl: LINK, code: '654321' });

    const both = deps(async () => okPage([tc(1)]));
    expect((await previewSharedLink(CODED, both, '654321', 'collab')).ok).toBe(true);
    expect(both.verify).toHaveBeenCalledWith({ pageId: '555', pageUrl: LINK, code: CODE });
  });

  it('kode salah: "Kode tidak sesuai", tanpa pratinjau', async () => {
    const d = deps(async () => okPage([tc(1)]), true, async () => ({ ok: true, status: 'invalid' }));
    expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.codeMismatch });
  });

  it('halaman belum dibagikan: "Link ini belum dibagikan lewat QAvolution", tanpa pratinjau', async () => {
    const d = deps(async () => okPage([tc(1)]), true, async () => ({ ok: true, status: 'notShared' }));
    expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.notShared });
  });

  it('galat verifikasi (PAT, izin, jaringan, lainnya) dipetakan seperti pembacaan halaman', async () => {
    for (const reason of ['pat', 'forbidden', 'notFound', 'network', 'error', 'config'] as const) {
      const d = deps(async () => okPage([tc(1)]), true, async () => ({ ok: false, reason, message: 'x' }));
      expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: readFailureKey(reason) });
    }
  });

  it('verifikasi yang melempar menjadi galat tak terduga, bukan pratinjau', async () => {
    const d = deps(async () => okPage([tc(1)]), true, async () => {
      throw new Error('boom');
    });
    expect(await previewSharedLink(CODED, d, '', 'collab')).toEqual({ ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.unexpected });
  });

  /** **Validates: Requirements 12.4** (import tidak berlanjut tanpa status valid) */
  it('properti: hanya status valid yang menghasilkan pratinjau', async () => {
    const outcomes: SharedVerifyResult[] = [
      { ok: true, status: 'invalid' },
      { ok: true, status: 'notShared' },
      { ok: false, reason: 'pat', message: 'x' },
      { ok: false, reason: 'forbidden', message: 'x' },
      { ok: false, reason: 'notFound', message: 'x' },
      { ok: false, reason: 'network', message: 'x' },
      { ok: false, reason: 'error', message: 'x' },
      { ok: false, reason: 'config', message: 'x' },
      VALID,
    ];
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...outcomes), async (verdict) => {
        const d = deps(async () => okPage([tc(1)]), true, async () => verdict);
        const out = await previewSharedLink(CODED, d, '', 'collab');
        expect(out.ok).toBe(verdict.ok && verdict.status === 'valid');
      }),
    );
  });

  it('kode tidak muncul di hasil galat', async () => {
    const d = deps(async () => okPage([tc(1)]), true, async () => ({ ok: true, status: 'invalid' }));
    const out = await previewSharedLink(CODED, d, '', 'collab');
    expect(JSON.stringify(out)).not.toContain(CODE);
  });
});

describe('teks id dan en', () => {
  it('semua key layar impor ada di id dan en dan tidak kosong', () => {
    for (const key of SHARED_IMPORT_TEXT_KEYS) {
      expect(DICT.id[key]).toBeTruthy();
      expect(DICT.en[key]).toBeTruthy();
    }
  });

  it('kunci sc.shareImport.* identik di id dan en', () => {
    const pick = (lang: 'id' | 'en') =>
      Object.keys(DICT[lang])
        .filter((k) => k.startsWith('sc.shareImport.'))
        .sort();
    expect(pick('id')).toEqual(pick('en'));
    expect(pick('id').length).toBeGreaterThan(20);
  });

  it('placeholder {n}, {id}, {name}, dan {pn} sama di id dan en', () => {
    for (const key of Object.keys(DICT.id).filter((k) => k.startsWith('sc.shareImport.'))) {
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
      expect(ph(DICT.en[key])).toEqual(ph(DICT.id[key]));
    }
  });

  it('judul item menu Dashboard dan judul layar: "Collab - Join Project" untuk id dan en (Requirement 18.1, 22)', () => {
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['dash.menuCollab']).toBe('Collab - Join Project');
      expect(DICT[lang]['sc.shareImport.title']).toBe('Collab - Join Project');
    }
  });

  it('tidak ada teks lama "Import dari Link" atau "Import from Link" yang tersisa di kamus', () => {
    for (const lang of ['id', 'en'] as const) {
      for (const [key, text] of Object.entries(DICT[lang])) {
        expect([key, /Import dari Link|Import from Link/i.test(text)]).toEqual([key, false]);
      }
    }
  });

  it('pesan kode dan pembuat', () => {
    expect(DICT.id['sc.shareImport.sharedBy']).toBe('Dibagikan oleh {name} ({pn})');
    expect(DICT.id['sc.shareImport.codeLabel']).toBe('Kode');
    expect(DICT.en['sc.shareImport.err.codeMismatch']).toBeTruthy();
    expect(DICT.en['sc.shareImport.err.notShared']).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Phase 11 Part 3 task 27.2 (Requirement 19.1, 19.3 - 19.7): pembuat melewati kode
// ---------------------------------------------------------------------------
describe('previewSharedLink: pembuat halaman', () => {
  const USER = { pn: PN, name: 'Pembuat Satu' };
  const shareCreator: ResolvedCreator = {
    source: 'share',
    pn: PN,
    name: 'Pembuat Satu',
    candidate: { pn: PN, displayName: 'Pembuat Satu' },
  };
  const historyCreator: ResolvedCreator = {
    source: 'history',
    pn: PN,
    name: 'Pembuat Satu',
    candidate: { username: PN, displayName: 'Pembuat Satu' },
  };
  const otherCreator: ResolvedCreator = {
    source: 'share',
    pn: '99999999',
    name: 'Orang Lain',
    candidate: { pn: '99999999', displayName: 'Orang Lain' },
  };
  const unknownCreator: ResolvedCreator = { source: 'unknown', pn: null, name: null, candidate: {} };
  function cdeps(creator: SharedCreatorRead | (() => Promise<SharedCreatorRead>), user = USER) {
    const base = deps(async () => okPage([tc(1, 'Pass'), tc(2)]));
    const readCreator = jest.fn(typeof creator === 'function' ? creator : async () => creator);
    const readTestSetKey = jest.fn(async () => ' SQABRIMO26-9 ');
    return { ...base, user: async () => user, readCreator, readTestSetKey };
  }
  const E = SHARED_IMPORT_ERROR_KEYS;
  const creators: [string, SharedCreatorRead][] = [
    ['pembuat (share)', { ok: true, creator: shareCreator }],
    ['pembuat (riwayat)', { ok: true, creator: historyCreator }],
  ];
  const nonCreators: [string, SharedCreatorRead | 'throw'][] = [
    ['bukan pembuat', { ok: true, creator: otherCreator }],
    ['tidak diketahui', { ok: true, creator: unknownCreator }],
    ['galat baca (hasil gagal)', { ok: false, reason: 'network', message: 'x' }],
    ['galat baca (melempar)', 'throw'],
  ];
  const mk = (c: SharedCreatorRead | 'throw') =>
    cdeps(
      c === 'throw'
        ? async () => {
            throw new Error('boom');
          }
        : c,
    );
  describe.each(creators)('collab: %s', (_n, c) => {
    it.each([
      ['tanpa kode', LINK, ''],
      ['kode di link', CODED, ''],
      ['kode diketik', LINK, CODE],
    ])('ditolak (%s), tanpa verifikasi', async (_m, link, manual) => {
      const d = cdeps(c);
      expect(await previewSharedLink(link, d, manual, 'collab')).toEqual({ ok: false, errorKey: E.creatorUseRestore });
      expect(d.verify).not.toHaveBeenCalled();
    });
  });
  describe.each(creators)('restore: %s', (_n, c) => {
    it.each([
      ['tanpa kode', LINK, ''],
      ['link berkode (kode diabaikan)', CODED, ''],
      ['kode diketik (diabaikan)', LINK, CODE],
    ])('diterima (%s), tanpa verifyShareCode, Test Set dibaca', async (_m, link, manual) => {
      const d = cdeps(c);
      const out = await previewSharedLink(link, d, manual, 'restore');
      expect(out.ok).toBe(true);
      if (!out.ok) return;
      expect(out.preview.isCreator).toBe(true);
      expect(out.preview.jiraTestSetKey).toBe('SQABRIMO26-9');
      expect(out.preview.tcCount).toBe(2);
      expect(d.verify).not.toHaveBeenCalled();
    });
  });
  describe.each(nonCreators)('restore: %s', (_n, c) => {
    it.each([
      ['tanpa kode', LINK, ''],
      ['link berkode', CODED, ''],
      ['kode diketik', LINK, CODE],
    ])('ditolak (%s), tanpa verifikasi', async (_m, link, manual) => {
      const d = mk(c);
      expect(await previewSharedLink(link, d, manual, 'restore')).toEqual({ ok: false, errorKey: E.restoreCreatorOnly });
      expect(d.verify).not.toHaveBeenCalled();
      expect(d.readTestSetKey).not.toHaveBeenCalled();
    });
  });
  it('restore tanpa dependensi pembuat: ditolak', async () => {
    const d = deps(async () => okPage([tc(1)]));
    expect(await previewSharedLink(LINK, d, '', 'restore')).toEqual({ ok: false, errorKey: E.restoreCreatorOnly });
  });
  describe.each(nonCreators)('collab: %s', (_n, c) => {
    it('tanpa kode: butuh kode, tanpa verifikasi', async () => {
      const d = mk(c);
      expect(await previewSharedLink(LINK, d, '', 'collab')).toEqual({ ok: false, errorKey: E.codeRequired });
      expect(d.verify).not.toHaveBeenCalled();
      expect(d.readTestSetKey).not.toHaveBeenCalled();
    });
    it('kode salah ditolak, notShared ditolak, kode benar lolos tanpa isCreator', async () => {
      const bad = mk(c);
      bad.verify.mockResolvedValueOnce({ ok: true, status: 'invalid' });
      expect(await previewSharedLink(CODED, bad, '', 'collab')).toEqual({ ok: false, errorKey: E.codeMismatch });
      const ns = mk(c);
      ns.verify.mockResolvedValueOnce({ ok: true, status: 'notShared' });
      expect(await previewSharedLink(CODED, ns, '', 'collab')).toEqual({ ok: false, errorKey: E.notShared });
      const out = await previewSharedLink(CODED, mk(c), '', 'collab');
      expect(out.ok && out.preview.isCreator === false && out.preview.creator?.pn === PN).toBe(true);
      const typed = await previewSharedLink(LINK, mk(c), CODE, 'collab');
      expect(typed.ok && typed.preview.isCreator === false).toBe(true);
    });
  });
  it('collab tanpa dependensi pembuat: tidak pernah dianggap pembuat', async () => {
    const d = deps(async () => okPage([tc(1)]));
    expect(await previewSharedLink(LINK, d, '', 'collab')).toEqual({ ok: false, errorKey: E.codeRequired });
  });
  it('teks galat mode: kunci ada, tidak kosong, dan pesan sesuai di id dan en', () => {
    for (const k of [E.creatorUseRestore, E.restoreCreatorOnly]) {
      expect(SHARED_IMPORT_TEXT_KEYS).toContain(k);
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.id[E.creatorUseRestore]).toBe('Anda pembuat halaman ini. Gunakan menu Restore From SC Page (Creator).');
    expect(DICT.id[E.restoreCreatorOnly]).toBe('Hanya pembuat SC Page yang dapat memakai menu ini.');
  });
  it('galat membaca Test Set tidak menggagalkan pembuat: kosong', async () => {
    const d = cdeps({ ok: true, creator: shareCreator });
    d.readTestSetKey.mockRejectedValueOnce(new Error('x'));
    const out = await previewSharedLink(LINK, d, '', 'restore');
    expect(out.ok && out.preview.isCreator && out.preview.jiraTestSetKey === null).toBe(true);
  });
  it('teks pembuat: kunci ada dan identik di id dan en', () => {
    for (const k of [
      'sc.shareImport.createdBy',
      'sc.shareImport.createdByOne',
      'sc.shareImport.youAreCreator',
      'sc.shareImport.ownerMark',
    ]) {
      expect(SHARED_IMPORT_TEXT_KEYS).toContain(k);
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.id['sc.shareImport.createdBy']).toBe('SC Page dibuat oleh {name} ({pn})');
    expect(DICT.id['sc.shareImport.youAreCreator']).toBe('Anda adalah pembuat halaman ini. Kode tidak diperlukan.');
  });
});
