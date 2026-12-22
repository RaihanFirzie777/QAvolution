// Requirement 29: tes murni logika lampiran tiket.
import * as fc from 'fast-check';
import { attachmentErrorKey, formatFileSize, isImageAttachment, safeCacheFileName } from '../defectAttachments';

const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic'];

describe('isImageAttachment', () => {
  it('accepts image mime types and image extensions, rejects documents', () => {
    expect(isImageAttachment({ mimeType: 'image/png', filename: 'x' })).toBe(true);
    expect(isImageAttachment({ mimeType: null, filename: 'Foto.JPG' })).toBe(true);
    expect(isImageAttachment({ mimeType: 'application/pdf', filename: 'a.pdf' })).toBe(false);
    expect(isImageAttachment({ mimeType: null, filename: 'noext' })).toBe(false);
  });

  it('is true for every image extension and false for pdf/zip', () => {
    const stem = fc.stringMatching(/^[A-Za-z0-9_-]{1,12}$/);
    fc.assert(
      fc.property(stem, fc.constantFrom(...IMAGE_EXTS), (s, e) => isImageAttachment({ mimeType: null, filename: `${s}.${e}` })),
      { numRuns: 100 },
    );
    fc.assert(
      fc.property(stem, fc.constantFrom('pdf', 'zip', 'txt', 'docx'), (s, e) => !isImageAttachment({ mimeType: null, filename: `${s}.${e}` })),
      { numRuns: 100 },
    );
  });
});

describe('safeCacheFileName', () => {
  it('keeps the extension and is unique per id', () => {
    expect(safeCacheFileName('10', 'a.png')).toMatch(/\.png$/);
    expect(safeCacheFileName('10', 'a.png')).not.toBe(safeCacheFileName('11', 'a.png'));
    expect(safeCacheFileName('a/b', 'x.png')).not.toBe(safeCacheFileName('a_b', 'x.png'));
  });

  it('neutralizes traversal and separators', () => {
    const n = safeCacheFileName('1', '../../etc/passwd..\\x.png');
    expect(n).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(n).not.toContain('..');
  });

  it('is always safe and bounded for arbitrary input', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (id, name) => {
        const n = safeCacheFileName(id, name);
        expect(n).toMatch(/^[A-Za-z0-9._-]+$/);
        expect(n).not.toContain('/');
        expect(n).not.toContain('\\');
        expect(n).not.toContain('..');
        expect(n.length).toBeLessThanOrEqual(80);
      }),
      { numRuns: 200 },
    );
  });

  it('keeps an image extension for arbitrary stems', () => {
    fc.assert(
      fc.property(fc.string(), fc.constantFrom(...IMAGE_EXTS), (s, e) => {
        expect(safeCacheFileName('7', `${s}.${e}`).endsWith(`.${e}`)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});

describe('attachmentErrorKey', () => {
  it('maps statuses and errors to i18n keys', () => {
    expect(attachmentErrorKey(401)).toBe('defect.detail.attach.error.pat');
    expect(attachmentErrorKey(403)).toBe('defect.detail.attach.error.pat');
    expect(attachmentErrorKey(404)).toBe('defect.detail.attach.error.notFound');
    expect(attachmentErrorKey(500)).toBe('defect.detail.attach.error.generic');
    expect(attachmentErrorKey(new Error('x'))).toBe('defect.detail.attach.error.network');
  });
});

describe('formatFileSize', () => {
  it('formats B, KB and MB', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatFileSize(null)).toBe('');
    expect(formatFileSize(-1)).toBe('');
  });

  it('never throws', () => {
    fc.assert(
      fc.property(fc.oneof(fc.double(), fc.integer(), fc.constant(null), fc.constant(undefined)), (n) => {
        expect(typeof formatFileSize(n as number | null)).toBe('string');
      }),
      { numRuns: 100 },
    );
  });
});
