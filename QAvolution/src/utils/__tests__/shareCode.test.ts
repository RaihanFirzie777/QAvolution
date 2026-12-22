import * as fc from 'fast-check';
import { createHash } from 'crypto';
import {
  buildShareLink,
  generateSalt,
  generateShareCode,
  hashShareCode,
  isValidShareCode,
  parseShareLink,
  sha256Hex,
  verifyShareCode,
} from '../shareCode';
import { parseConfluenceFolderUrl } from '../confluenceFolderUrl';

const SC_URL = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=123456789';

const codeArb = fc.integer({ min: 0, max: 999999 }).map((n) => String(n).padStart(6, '0'));
const pnArb = fc.stringMatching(/^[A-Za-z0-9]{1,12}$/);
const saltArb = fc.stringMatching(/^[0-9a-f]{32}$/);
const urlArb = fc
  .stringMatching(/^[0-9]{1,12}$/)
  .map((id) => `https://confluence.bri.co.id/pages/viewpage.action?pageId=${id}`);

describe('sha256Hex', () => {
  it('matches the official test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('matches node crypto for long and non-ASCII messages', () => {
    const samples = [
      'a'.repeat(55),
      'a'.repeat(56),
      'a'.repeat(63),
      'a'.repeat(64),
      'a'.repeat(65),
      'a'.repeat(1000),
      'Pengujian é ü 日本語 \u{1F600} emoji dan teks panjang '.repeat(5),
      'lone \uD800 surrogate \uDC00',
    ];
    for (const s of samples) {
      expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }
  });

  it('property: equals node crypto for arbitrary UTF-16 strings', () => {
    const unit = fc.oneof(
      fc.integer({ min: 0, max: 0x7f }),
      fc.integer({ min: 0, max: 0xffff }),
    );
    fc.assert(
      fc.property(fc.array(unit, { maxLength: 200 }), (codes) => {
        const s = String.fromCharCode(...codes);
        expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
      }),
      { numRuns: 200 },
    );
  });
});

describe('generateShareCode / generateSalt', () => {
  it('property: code is always exactly 6 digits', () => {
    fc.assert(
      fc.property(fc.constant(null), () => {
        const code = generateShareCode();
        expect(code).toMatch(/^\d{6}$/);
        expect(isValidShareCode(code)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('keeps leading zeros and rejects values above the unbiased limit', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    const values = [0xffffffff, 4294000000, 42];
    let i = 0;
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: {
        getRandomValues: (arr: Uint32Array) => {
          arr[0] = values[i++];
          return arr;
        },
      },
    });
    try {
      expect(generateShareCode()).toBe('000042');
      expect(i).toBe(3);
    } finally {
      if (original) Object.defineProperty(globalThis, 'crypto', original);
      else delete (globalThis as { crypto?: unknown }).crypto;
    }
  });

  it('falls back to Math.random when crypto is unavailable', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
    try {
      expect(generateShareCode()).toMatch(/^\d{6}$/);
      expect(generateSalt()).toMatch(/^[0-9a-f]{32}$/);
    } finally {
      if (original) Object.defineProperty(globalThis, 'crypto', original);
      else delete (globalThis as { crypto?: unknown }).crypto;
    }
  });

  it('salt is 32 lowercase hex chars and varies', () => {
    const salts = new Set(Array.from({ length: 20 }, () => generateSalt()));
    salts.forEach((s) => expect(s).toMatch(/^[0-9a-f]{32}$/));
    expect(salts.size).toBeGreaterThan(1);
  });
});

describe('isValidShareCode', () => {
  it.each(['000000', '123456', '999999'])('accepts %s', (c) => {
    expect(isValidShareCode(c)).toBe(true);
  });
  it.each(['', '12345', '1234567', '12345a', ' 123456', '١٢٣٤٥٦'])('rejects %j', (c) => {
    expect(isValidShareCode(c)).toBe(false);
  });
});

describe('hashShareCode / verifyShareCode', () => {
  it('hash = sha256(salt:code)', () => {
    expect(hashShareCode('123456', 'abcd')).toBe(sha256Hex('abcd:123456'));
  });

  it('property: verify is true only for the same code and the same salt', () => {
    fc.assert(
      fc.property(codeArb, codeArb, saltArb, saltArb, (c1, c2, s1, s2) => {
        const hash = hashShareCode(c2, s2);
        expect(verifyShareCode(c1, s1, hash)).toBe(c1 === c2 && s1 === s2);
      }),
      { numRuns: 200 },
    );
  });

  it('property: hash is 64 hex chars, is salted, and differs for different salts', () => {
    fc.assert(
      fc.property(codeArb, saltArb, saltArb, (code, s1, s2) => {
        const h1 = hashShareCode(code, s1);
        expect(h1).toMatch(/^[0-9a-f]{64}$/);
        expect(h1).not.toBe(code);
        expect(h1).not.toBe(sha256Hex(code));
        if (s1 !== s2) expect(h1).not.toBe(hashShareCode(code, s2));
      }),
      { numRuns: 200 },
    );
  });

  it('verify tolerates uppercase hash and rejects malformed input without throwing', () => {
    const hash = hashShareCode('000123', 'salt');
    expect(verifyShareCode('000123', 'salt', hash.toUpperCase())).toBe(true);
    expect(verifyShareCode('12345', 'salt', hashShareCode('12345', 'salt'))).toBe(false);
    expect(verifyShareCode('000123', 'salt', '')).toBe(false);
    expect(verifyShareCode('000123', 'salt', hash.slice(0, 63))).toBe(false);
    expect(verifyShareCode(undefined as unknown as string, 'salt', hash)).toBe(false);
  });
});

describe('buildShareLink', () => {
  it('builds <link>#QAV<code>.<PN>', () => {
    expect(buildShareLink(SC_URL, '012345', '99001234')).toBe(`${SC_URL}#QAV012345.99001234`);
  });

  it('drops an old fragment and sanitizes the PN', () => {
    expect(buildShareLink(`  ${SC_URL}#old  `, '123456', ' 99-00 12.34 ')).toBe(
      `${SC_URL}#QAV123456.99001234`,
    );
  });

  it('rejects invalid code, empty link and empty PN with a clear error', () => {
    expect(() => buildShareLink(SC_URL, '12345', '1')).toThrow('Kode bagikan harus 6 digit angka');
    expect(() => buildShareLink('  ', '123456', '1')).toThrow('Link SC tidak boleh kosong');
    expect(() => buildShareLink(SC_URL, '123456', '-- ')).toThrow('PN pembuat tidak valid');
  });
});

describe('parseShareLink', () => {
  it('parses link, code and PN', () => {
    expect(parseShareLink(`${SC_URL}#QAV123456.99001234`)).toEqual({
      link: SC_URL,
      code: '123456',
      pn: '99001234',
    });
  });

  it('is tolerant of case, surrounding spaces and zero-width characters', () => {
    expect(parseShareLink(`\n  ${SC_URL}#qav000042.ab12 \u200B `)).toEqual({
      link: SC_URL,
      code: '000042',
      pn: 'ab12',
    });
    expect(parseShareLink(`\uFEFF${SC_URL}#Q\u200BAV123456.\u200C99\u200D01`)).toEqual({
      link: SC_URL,
      code: '123456',
      pn: '9901',
    });
  });

  it('returns pn null when pasted without PN', () => {
    expect(parseShareLink(`${SC_URL}#QAV123456`)).toEqual({ link: SC_URL, code: '123456', pn: null });
  });

  it('returns null code for link without fragment or with malformed code', () => {
    expect(parseShareLink(SC_URL)).toEqual({ link: SC_URL, code: null, pn: null });
    expect(parseShareLink(`${SC_URL}#QAV12345`)).toEqual({ link: SC_URL, code: null, pn: null });
    expect(parseShareLink(`${SC_URL}#QAV1234567.1`)).toEqual({ link: SC_URL, code: null, pn: null });
    expect(parseShareLink(`${SC_URL}#other`)).toEqual({ link: SC_URL, code: null, pn: null });
  });

  it('does not throw on odd input', () => {
    const odd = ['', '   ', '#', '#QAV', '###', '\u200B', null, undefined, 42, {}] as unknown[];
    for (const v of odd) {
      expect(() => parseShareLink(v as string)).not.toThrow();
    }
    expect(parseShareLink(undefined as unknown as string)).toEqual({ link: '', code: null, pn: null });
    expect(parseShareLink('#QAV123456.1')).toEqual({ link: '', code: '123456', pn: '1' });
  });

  it('property: never throws and always returns a well-formed result', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), (s) => {
        const r = parseShareLink(s);
        expect(typeof r.link).toBe('string');
        expect(r.code === null || /^\d{6}$/.test(r.code)).toBe(true);
        expect(r.pn === null || /^[A-Za-z0-9]+$/.test(r.pn)).toBe(true);
        expect(r.link).not.toContain('#');
      }),
      { numRuns: 300 },
    );
  });

  it('property: parse(build(x)) returns the same link, code and PN', () => {
    fc.assert(
      fc.property(urlArb, codeArb, pnArb, (url, code, pn) => {
        expect(parseShareLink(buildShareLink(url, code, pn))).toEqual({ link: url, code, pn });
      }),
      { numRuns: 200 },
    );
  });

  it('property: stripping the share fragment does not change parseConfluenceFolderUrl', () => {
    fc.assert(
      fc.property(urlArb, codeArb, pnArb, (url, code, pn) => {
        const shared = buildShareLink(url, code, pn);
        const direct = parseConfluenceFolderUrl(url);
        expect(direct.ok).toBe(true);
        expect(parseConfluenceFolderUrl(shared)).toEqual(direct);
        expect(parseConfluenceFolderUrl(parseShareLink(shared).link)).toEqual(direct);
      }),
      { numRuns: 100 },
    );
  });
});
