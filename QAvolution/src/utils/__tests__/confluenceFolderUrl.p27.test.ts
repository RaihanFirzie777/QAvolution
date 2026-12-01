import fc from 'fast-check';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../../constants/config';
import { parseConfluenceFolderUrl } from '../confluenceFolderUrl';

const label = fc.stringMatching(/^[a-z0-9]{1,8}$/);
const hostArb = fc.tuple(fc.constantFrom(...CONFLUENCE_ALLOWED_HOST_SUFFIXES), fc.option(label, { nil: undefined })).map(
  ([suffix, prefix]) => (prefix === undefined ? suffix.replace(/^\./, '') : prefix + suffix),
);
const contextArb = fc.constantFrom('', '/confluence', '/wiki');
const portArb = fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined });
const spaceArb = fc.stringMatching(/^[A-Za-z0-9]{1,10}$/);
const pageIdArb = fc.stringMatching(/^[0-9]{1,12}$/);
const titleArb = fc.array(fc.stringMatching(/^[A-Za-z0-9]{1,8}$/), { minLength: 1, maxLength: 5 });
const sepArb = fc.constantFrom('%20', '+');
const formArb = fc.constantFrom('viewpage', 'spaces', 'display');
const tailArb = fc.record({
  slash: fc.boolean(),
  query: fc.constantFrom('', '?foo=bar', '?a=1&b=2'),
  fragment: fc.constantFrom('', '#frag', '#a-b'),
});

describe('Property 27: Folder link parser round-trip', () => {
  it('round-trips every supported form', () => {
    // Feature: phase4-scenario-testing, Property 27: Folder link parser round-trip
    // **Validates: Requirements 13.3, 13.4, 13.5, 13.13**
    fc.assert(
      fc.property(
        hostArb,
        contextArb,
        portArb,
        formArb,
        spaceArb,
        pageIdArb,
        titleArb,
        sepArb,
        tailArb,
        (host, ctx, port, form, space, pageId, words, sep, tail) => {
          const authority = port === undefined ? host : `${host}:${port}`;
          const baseUrl = `https://${authority}${ctx}`;
          const encTitle = words.join(sep);
          const decoded = words.join(' ');
          const slash = tail.slash ? '/' : '';
          let url: string;
          if (form === 'viewpage') {
            // Trailing slash tidak berlaku untuk viewpage.action; query harus memuat pageId.
            const extra = tail.query === '' ? '' : '&' + tail.query.slice(1);
            url = `${baseUrl}/pages/viewpage.action?pageId=${pageId}${extra}${tail.fragment}`;
          } else if (form === 'spaces') {
            url = `${baseUrl}/spaces/${space}/pages/${pageId}/${encTitle}${slash}${tail.query}${tail.fragment}`;
          } else {
            url = `${baseUrl}/display/${space}/${encTitle}${slash}${tail.query}${tail.fragment}`;
          }
          const r = parseConfluenceFolderUrl(url);
          expect(r.ok).toBe(true);
          if (!r.ok) return;
          expect(r.link.baseUrl).toBe(baseUrl);
          if (form === 'viewpage') {
            expect(r.link.pageId).toBe(pageId);
          } else if (form === 'spaces') {
            expect(r.link.pageId).toBe(pageId);
            expect(r.link.spaceKey).toBe(space);
            expect(r.link.titleHint).toBe(decoded);
          } else {
            expect(r.link.spaceKey).toBe(space);
            expect(r.link.titleHint).toBe(decoded);
            expect(r.link.pageId).toBeUndefined();
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
