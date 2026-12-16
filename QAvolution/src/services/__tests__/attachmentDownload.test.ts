// Requirement 29.2: pemuat lampiran memuat PAT tepat saat unduh dan menolak URL non-Jira.
import { createAttachmentDownloader, type AttachmentDownloadPort } from '../attachmentDownload';
import type { JiraAttachment } from '../jiraClient';

const PAT = 'jira-pat-Zq9Wx2';
const att = (over: Partial<JiraAttachment> = {}): JiraAttachment => ({
  id: '10',
  filename: 'a.png',
  mimeType: 'image/png',
  content: 'https://jira.bri.co.id/secure/attachment/10/a.png',
  size: 1,
  thumbnail: null,
  ...over,
});

describe('createAttachmentDownloader', () => {
  it('loads the PAT only at download time and sends it as a Bearer header', async () => {
    let loads = 0;
    const calls: Parameters<AttachmentDownloadPort>[0][] = [];
    const port: AttachmentDownloadPort = async (req) => {
      calls.push(req);
      return { status: 200, uri: 'file:///cache/x.png' };
    };
    const dl = createAttachmentDownloader(async () => (loads += 1, PAT), port);
    expect(loads).toBe(0);
    expect(await dl(att())).toEqual({ ok: true, uri: 'file:///cache/x.png' });
    expect(loads).toBe(1);
    expect(calls[0].headers).toEqual({ Authorization: `Bearer ${PAT}` });
    expect(calls[0].fileName).toMatch(/^[A-Za-z0-9._-]+\.png$/);
  });

  it('does not load the PAT or call the port for non-Jira or missing URLs', async () => {
    let loads = 0;
    let calls = 0;
    const dl = createAttachmentDownloader(
      async () => (loads += 1, PAT),
      async () => (calls += 1, { status: 200, uri: 'x' }),
    );
    for (const content of ['https://evil.example.com/a.png', 'https://jira.bri.co.id.evil.com/a.png', null]) {
      expect(await dl(att({ content }))).toMatchObject({ ok: false });
    }
    expect(loads).toBe(0);
    expect(calls).toBe(0);
  });

  it('maps statuses, missing PAT and thrown errors to keys without leaking the PAT', async () => {
    const status = (s: number) => createAttachmentDownloader(async () => PAT, async () => ({ status: s, uri: null }));
    expect(await status(401)(att())).toEqual({ ok: false, errorKey: 'defect.detail.attach.error.pat' });
    expect(await status(404)(att())).toEqual({ ok: false, errorKey: 'defect.detail.attach.error.notFound' });
    const thrown = createAttachmentDownloader(async () => PAT, async () => { throw new Error(`boom ${PAT}`); });
    const r = await thrown(att());
    expect(r).toEqual({ ok: false, errorKey: 'defect.detail.attach.error.network' });
    expect(JSON.stringify(r)).not.toContain(PAT);
    const noPat = createAttachmentDownloader(async () => null, async () => ({ status: 200, uri: 'x' }));
    expect(await noPat(att())).toMatchObject({ ok: false, errorKey: 'defect.detail.attach.error.pat' });
  });
});
