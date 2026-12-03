import fc from 'fast-check';
import {
  SPREADSHEET_LINK_MESSAGES,
  buildExportUrl,
  parseSpreadsheetLink,
  type SpreadsheetLink,
} from '../spreadsheetLink';

// ID spreadsheet: alfanumerik (design memakai [A-Za-z0-9_-], di sini dibatasi alfanumerik sesuai instruksi).
const spreadsheetIdArb = fc.stringMatching(/^[A-Za-z0-9]{5,44}$/);
// gid: string digit. Nol di depan tetap dipertahankan sebagai string.
const gidArb = fc.option(fc.stringMatching(/^[0-9]{1,10}$/), { nil: null });
const linkArb: fc.Arbitrary<SpreadsheetLink> = fc.record({
  spreadsheetId: spreadsheetIdArb,
  gid: gidArb,
});

// Host yang bukan docs.google.com, termasuk akhiran dan awalan palsu.
const labelArb = fc.stringMatching(/^[a-z0-9]{1,8}$/);
const foreignHostArb = fc
  .tuple(labelArb, fc.constantFrom('.com', '.example.com', '.net', '.org'), fc.constantFrom('', 'docs.google.com.', 'x.'))
  .map(([label, tld, prefix]) => `${prefix}${label}${tld}`)
  .filter((host) => host !== 'docs.google.com');
const fakeSuffixHostArb = labelArb.map((label) => `docs.google.com.${label}.example.com`);
const fakePrefixHostArb = labelArb.map((label) => `${label}docs.google.com`);
const hostArb = fc.oneof(foreignHostArb, fakeSuffixHostArb, fakePrefixHostArb);

describe('Property 9: Parsing link dan penolakan host (spreadsheetLink)', () => {
  it('round-trips build link edit lalu parse menghasilkan ID dan gid yang sama', () => {
    // Feature: phase8-scenario-generator, Property 9: Parsing link dan penolakan host
    // **Validates: Requirements 5.2, 5.3, 5.5, 5.6**
    fc.assert(
      fc.property(linkArb, (link) => {
        const hash = link.gid === null ? '' : `#gid=${link.gid}`;
        const url = `https://docs.google.com/spreadsheets/d/${link.spreadsheetId}/edit${hash}`;
        const result = parseSpreadsheetLink(url);
        expect(result).toEqual({ ok: true, link });
      }),
      { numRuns: 100 },
    );
  });

  it('round-trips buildExportUrl lalu parse menghasilkan ID dan gid yang sama', () => {
    // Feature: phase8-scenario-generator, Property 9: Parsing link dan penolakan host
    // **Validates: Requirements 5.2, 5.5, 5.6**
    fc.assert(
      fc.property(linkArb, (link) => {
        const exportUrl = buildExportUrl(link);
        const result = parseSpreadsheetLink(exportUrl);
        expect(result).toEqual({ ok: true, link });
      }),
      { numRuns: 100 },
    );
  });

  it('menolak host selain docs.google.com dengan pesan host', () => {
    // Feature: phase8-scenario-generator, Property 9: Parsing link dan penolakan host
    // **Validates: Requirements 5.2, 5.3**
    fc.assert(
      fc.property(hostArb, spreadsheetIdArb, gidArb, (host, spreadsheetId, gid) => {
        const hash = gid === null ? '' : `#gid=${gid}`;
        const url = `https://${host}/spreadsheets/d/${spreadsheetId}/edit${hash}`;
        const result = parseSpreadsheetLink(url);
        expect(result).toEqual({ ok: false, message: SPREADSHEET_LINK_MESSAGES.wrongHost });
      }),
      { numRuns: 100 },
    );
  });
});

describe('spreadsheetLink: contoh tetap', () => {
  it('menolak host bukan docs.google.com dengan pesan host', () => {
    // **Validates: Requirements 5.2, 5.3**
    expect(parseSpreadsheetLink('https://docs.google.com.example.com/spreadsheets/d/abc12345/edit')).toEqual({
      ok: false,
      message: SPREADSHEET_LINK_MESSAGES.wrongHost,
    });
    expect(parseSpreadsheetLink('https://evil.com/spreadsheets/d/abc12345/edit#gid=0')).toEqual({
      ok: false,
      message: SPREADSHEET_LINK_MESSAGES.wrongHost,
    });
    expect(parseSpreadsheetLink('https://docs.google.com@evil.com/spreadsheets/d/abc12345/edit')).toEqual({
      ok: false,
      message: SPREADSHEET_LINK_MESSAGES.wrongHost,
    });
  });

  it('menolak link tanpa ID spreadsheet dengan pesan tidak dikenali', () => {
    // **Validates: Requirements 5.4**
    expect(parseSpreadsheetLink('https://docs.google.com/')).toEqual({
      ok: false,
      message: SPREADSHEET_LINK_MESSAGES.unrecognized,
    });
    expect(parseSpreadsheetLink('https://docs.google.com/spreadsheets/')).toEqual({
      ok: false,
      message: SPREADSHEET_LINK_MESSAGES.unrecognized,
    });
    expect(parseSpreadsheetLink('https://docs.google.com/spreadsheets/d/?gid=1')).toEqual({
      ok: false,
      message: SPREADSHEET_LINK_MESSAGES.unrecognized,
    });
  });

  it('memakai gid dari fragment bila tidak ada di query', () => {
    // **Validates: Requirements 5.5**
    expect(parseSpreadsheetLink('https://docs.google.com/spreadsheets/d/abc12345/edit#gid=987')).toEqual({
      ok: true,
      link: { spreadsheetId: 'abc12345', gid: '987' },
    });
  });

  it('memakai gid dari fragment bila ada di query dan fragment dengan nilai berbeda', () => {
    // **Validates: Requirements 21.5**
    expect(parseSpreadsheetLink('https://docs.google.com/spreadsheets/d/abc12345/edit?gid=12#gid=987')).toEqual({
      ok: true,
      link: { spreadsheetId: 'abc12345', gid: '987' },
    });
  });

  it('mengambil satu gid bila query dan fragment memuat gid yang sama', () => {
    // **Validates: Requirements 21.5, 21.6**
    const result = parseSpreadsheetLink('https://docs.google.com/spreadsheets/d/1AbCdEf12345/edit?gid=1160806223#gid=1160806223');
    expect(result).toEqual({
      ok: true,
      link: { spreadsheetId: '1AbCdEf12345', gid: '1160806223' },
    });
    if (result.ok) {
      expect(buildExportUrl(result.link)).toBe(
        'https://docs.google.com/spreadsheets/d/1AbCdEf12345/export?format=csv&gid=1160806223',
      );
    }
  });

  it('membangun URL ekspor dengan tepat satu parameter gid untuk link dengan gid ganda', () => {
    // **Validates: Requirements 21.6**
    const result = parseSpreadsheetLink('https://docs.google.com/spreadsheets/d/abc12345/edit?gid=5#gid=5');
    if (!result.ok) throw new Error('expected ok');
    const exportUrl = buildExportUrl(result.link);
    expect(exportUrl).toBe('https://docs.google.com/spreadsheets/d/abc12345/export?format=csv&gid=5');
    expect(exportUrl.match(/gid=/g)).toHaveLength(1);
  });

  it('menolak gid tidak valid di fragment walau query memuat gid digit', () => {
    // **Validates: Requirements 21.7**
    expect(parseSpreadsheetLink('https://docs.google.com/spreadsheets/d/abc12345/edit?gid=12#gid=abc')).toEqual({
      ok: false,
      message: SPREADSHEET_LINK_MESSAGES.unrecognized,
    });
  });

  it('menolak gid kosong atau bukan digit dengan pesan tidak dikenali', () => {
    // **Validates: Requirements 21.7**
    for (const url of [
      'https://docs.google.com/spreadsheets/d/abc12345/edit?gid=',
      'https://docs.google.com/spreadsheets/d/abc12345/edit#gid=1a',
      'https://docs.google.com/spreadsheets/d/abc12345/edit#gid=-1',
    ]) {
      expect(parseSpreadsheetLink(url)).toEqual({ ok: false, message: SPREADSHEET_LINK_MESSAGES.unrecognized });
    }
  });

  it('menerima host dengan variasi huruf besar kecil', () => {
    // **Validates: Requirements 5.2**
    expect(parseSpreadsheetLink('https://DOCS.Google.com/spreadsheets/d/abc12345/edit#gid=3')).toEqual({
      ok: true,
      link: { spreadsheetId: 'abc12345', gid: '3' },
    });
  });

  it('gid null bila tidak ada di query maupun fragment', () => {
    // **Validates: Requirements 5.6**
    expect(parseSpreadsheetLink('https://docs.google.com/spreadsheets/d/abc12345/edit')).toEqual({
      ok: true,
      link: { spreadsheetId: 'abc12345', gid: null },
    });
  });
});
