import { attachmentFailureText, createJiraClient, type AttachmentUploader } from '../jiraClient';
import type { JiraFetchFn } from '../jira';

// Fetch dan uploader palsu, PAT palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-Zq9Wx2';
const INPUT = { issueKey: 'BRIMO25-300', fileUri: 'file:///a.png', fileName: 'a.png', mimeType: 'image/png' };

function setup(uploadReply: { status: number } | 'throw' | null, fetchStatus = 200) {
  const fetchCalls: string[] = [];
  const uploads: Parameters<AttachmentUploader>[0][] = [];
  const fetchFn: JiraFetchFn = async (url) => {
    fetchCalls.push(url);
    return { status: fetchStatus };
  };
  const uploader: AttachmentUploader | undefined =
    uploadReply === null
      ? undefined
      : async (req) => {
          uploads.push(req);
          if (uploadReply === 'throw') throw new Error('boom');
          return uploadReply;
        };
  return { client: createJiraClient(async () => PAT, fetchFn, { uploader }), fetchCalls, uploads };
}

describe('attachmentFailureText', () => {
  it.each([
    [401, 'PAT tidak valid'],
    [403, 'tidak punya izin melampirkan'],
    [413, 'berkas terlalu besar'],
    [503, 'galat server Jira'],
  ])('summarises %s', (status, text) => {
    expect(attachmentFailureText(status)).toBe(text);
  });
});

describe('jiraClient.addAttachment with uploader', () => {
  it('uses the uploader on 200 and never calls fetch', async () => {
    const { client, fetchCalls, uploads } = setup({ status: 200 });
    expect(await client.addAttachment(INPUT)).toEqual({ ok: true, value: null });
    expect(fetchCalls).toHaveLength(0);
    expect(uploads[0]).toMatchObject({
      url: 'https://jira.bri.co.id/rest/api/2/issue/BRIMO25-300/attachments',
      fileUri: 'file:///a.png',
      fileName: 'a.png',
      mimeType: 'image/png',
      headers: { Authorization: `Bearer ${PAT}`, 'X-Atlassian-Token': 'no-check', Accept: 'application/json' },
    });
    const names = Object.keys(uploads[0].headers).map((k) => k.toLowerCase());
    expect(names).not.toContain('content-type');
  });

  it.each([
    [403, 'HTTP 403: tidak punya izin melampirkan'],
    [413, 'HTTP 413: berkas terlalu besar'],
    [401, 'HTTP 401: PAT tidak valid'],
    [502, 'HTTP 502: galat server Jira'],
  ])('reports status %s in the message with error.status set', async (status, message) => {
    const r = await setup({ status }).client.addAttachment(INPUT);
    expect(r).toMatchObject({ ok: false, message, error: { kind: 'http', status } });
    expect(JSON.stringify(r)).not.toContain(PAT);
  });

  it('reports a network failure when the uploader throws', async () => {
    const r = await setup('throw').client.addAttachment(INPUT);
    expect(r).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(r.ok ? '' : r.message.toLowerCase()).toContain('tidak dapat terhubung');
    expect(JSON.stringify(r)).not.toContain(PAT);
  });

  it('rejects an invalid issue key before uploading', async () => {
    const { client, uploads } = setup({ status: 200 });
    expect(await client.addAttachment({ ...INPUT, issueKey: 'x' })).toMatchObject({ ok: false });
    expect(uploads).toHaveLength(0);
  });
});

describe('jiraClient.addAttachment FormData fallback', () => {
  it('uses fetch when no uploader is given', async () => {
    const { client, fetchCalls } = setup(null, 200);
    expect(await client.addAttachment(INPUT)).toEqual({ ok: true, value: null });
    expect(fetchCalls).toEqual(['https://jira.bri.co.id/rest/api/2/issue/BRIMO25-300/attachments']);
  });

  it('puts the HTTP status in the failure message', async () => {
    const r = await setup(null, 413).client.addAttachment(INPUT);
    expect(r).toMatchObject({ ok: false, message: 'HTTP 413: berkas terlalu besar', error: { status: 413 } });
    expect(JSON.stringify(r)).not.toContain(PAT);
  });
});
