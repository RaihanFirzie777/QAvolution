// Phase 10 Part 3: aturan murni bersama impor dan lampiran defect (bagian yang dipakai Defect_Wizard).
// **Validates: Requirements 4.5, 6.5**
import { DEFECT_IMPORT_MESSAGES } from '../defectImport';
import { defectImportMessageKey, downloadMimeType, isDownloadableUrl, isUsableDownload } from '../defectImportFlow';

describe('defectImportMessageKey', () => {
  it('maps defectImport messages to i18n keys', () => {
    expect(defectImportMessageKey(DEFECT_IMPORT_MESSAGES.missingDescriptions)).toBe('defect.import.missingDescriptions');
    expect(defectImportMessageKey(DEFECT_IMPORT_MESSAGES.badDetected)).toBe('defect.import.badDetected');
    expect(defectImportMessageKey(DEFECT_IMPORT_MESSAGES.badClosed)).toBe('defect.import.badClosed');
    expect(defectImportMessageKey('lain')).toBeNull();
  });
});

describe('screenshot download', () => {
  it('downloads only http(s) URLs and accepts only non-HTML 2xx responses', () => {
    expect(isDownloadableUrl('https://img.example/a.png')).toBe(true);
    expect(isDownloadableUrl(' http://intra/a.jpg ')).toBe(true);
    expect(isDownloadableUrl('file:///etc/a.png')).toBe(false);
    expect(isDownloadableUrl('javascript:alert(1)')).toBe(false);
    expect(isDownloadableUrl(null)).toBe(false);
    expect(isUsableDownload({ status: 200, uri: 'file:///c/a', contentType: 'image/png' })).toBe(true);
    expect(isUsableDownload({ status: 200, uri: 'file:///c/a', contentType: null })).toBe(true);
    expect(isUsableDownload({ status: 200, uri: 'file:///c/a', contentType: 'text/html; charset=utf-8' })).toBe(false);
    expect(isUsableDownload({ status: 404, uri: 'file:///c/a', contentType: 'image/png' })).toBe(false);
    expect(downloadMimeType({ status: 200, uri: 'u', contentType: 'image/png' }, 'image/jpeg')).toBe('image/png');
    expect(downloadMimeType({ status: 200, uri: 'u', contentType: 'application/octet-stream' }, 'image/jpeg')).toBe('image/jpeg');
  });
});
