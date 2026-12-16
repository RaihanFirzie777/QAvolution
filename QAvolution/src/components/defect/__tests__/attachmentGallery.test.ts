// Requirement 29.1 dan 29.2: tes sumber ringan AttachmentGallery dan pemuat lampiran.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (p: string) => fs.readFileSync(path.join(SRC, p), 'utf8');
const gallery = read('components/defect/AttachmentGallery.tsx');
const download = read('services/attachmentDownload.ts');
const adapters = read('services/expoAdapters.ts');
const detailModal = read('components/defect/DefectTicketDetailModal.tsx');

describe('AttachmentGallery', () => {
  it('uses only t() keys that exist in id and en', () => {
    const keys = [...gallery.matchAll(/'(defect\.detail\.[A-Za-z.]+)'/g)].map((m) => m[1]);
    const fromDownloader = [...download.matchAll(/'(defect\.detail\.[A-Za-z.]+)'/g)].map((m) => m[1]);
    const fromUtil = [...read('utils/defectAttachments.ts').matchAll(/'(defect\.detail\.[A-Za-z.]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(3);
    for (const k of [...keys, ...fromDownloader, ...fromUtil]) {
      expect(DICT.id[k]).toBeDefined();
      expect(DICT.en[k]).toBeDefined();
    }
  });

  it('renders 96x96 thumbnails with per-item loading, error and retry, and document rows', () => {
    expect(gallery).toMatch(/const THUMB = 96/);
    expect(gallery).toMatch(/const MAX_PARALLEL = 3/);
    expect(gallery).toMatch(/<Skeleton/);
    expect(gallery).toMatch(/alert-circle-outline/);
    expect(gallery).toMatch(/'defect\.detail\.retry'/);
    expect(gallery).toMatch(/document-text-outline/);
    expect(gallery).toMatch(/numberOfLines=\{1\}/);
    expect(gallery).toMatch(/formatFileSize\(a\.size\)/);
    // tanpa batas jumlah lampiran
    expect(gallery).not.toMatch(/\.slice\(0,/);
  });

  it('avoids setState after unmount or for a stale list', () => {
    expect(gallery).toMatch(/mountedRef\.current/);
    expect(gallery).toMatch(/generation !== generationRef\.current/);
  });

  it('never touches the PAT: no Authorization or Bearer in the component', () => {
    expect(gallery).not.toMatch(/Authorization|Bearer|loadPat/);
  });

  it('builds Authorization only inside the downloader and sends no PAT to non-Jira URLs', () => {
    expect(download.match(/Authorization/g)!.length).toBeGreaterThanOrEqual(1);
    expect(download).toMatch(/startsWith\(`\$\{JIRA_BASE_URL\}\/`\)/);
    expect(download).not.toMatch(/useState|setState/);
    const guard = download.indexOf('JIRA_BASE_URL}/`)');
    const load = download.indexOf('await loadPat()');
    expect(guard).toBeGreaterThan(-1);
    expect(load).toBeGreaterThan(guard);
    expect(detailModal).not.toMatch(/Authorization|Bearer/);
  });

  it('adapter downloads into cache jira-attachments with headers, deletes on non-200, and cleans idempotently', () => {
    expect(adapters).toMatch(/JIRA_ATTACHMENT_DIR = 'jira-attachments\/'/);
    expect(adapters).toMatch(/downloadAsync\(req\.url, target, \{ headers: req\.headers \}\)/);
    expect(adapters).toMatch(/res\.status !== 200/);
    expect(adapters).toMatch(/deleteAsync\(`\$\{cacheDir\}\$\{JIRA_ATTACHMENT_DIR\}`, \{ idempotent: true \}\)/);
  });
});
