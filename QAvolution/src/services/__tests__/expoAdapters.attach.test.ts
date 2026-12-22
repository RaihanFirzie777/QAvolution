import { readFileSync } from 'fs';
import { join } from 'path';

// Tes sumber: tidak memuat modul native expo.
const src = readFileSync(join(__dirname, '..', 'expoAdapters.ts'), 'utf8');
const start = src.indexOf('export const expoAttachmentUploader');
const block = start >= 0 ? src.slice(start) : '';

describe('expoAttachmentUploader (source)', () => {
  it('is exported', () => {
    expect(start).toBeGreaterThanOrEqual(0);
  });

  it('uploads multipart with field "file" via uploadAsync', () => {
    expect(block).toContain('FileSystem.uploadAsync');
    expect(block).toContain('FileSystemUploadType.MULTIPART');
    expect(block).toContain("fieldName: 'file'");
    expect(block).toContain("httpMethod: 'POST'");
    expect(block).toContain('headers: req.headers');
  });

  it('does not set a manual Content-Type header', () => {
    expect(block.toLowerCase()).not.toContain('content-type');
  });
});
