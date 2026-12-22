import type { ClientResult, ConfluenceClient } from '../confluence';
import { publishRun, retryPublish } from '../confluencePublish';
import type { PublishDeps } from '../confluencePublish';
import type { ProjectRun } from '../../types/scenario';
import type { ConfluenceState } from '../../types/confluence';

const SHORT = 'https://confluence.bri.co.id/x/vxX3iw';

function makeRun(confluence: ConfluenceState = { status: 'not_sent' }): ProjectRun {
  return {
    id: 'RUN1',
    projectId: 'PRJ1',
    title: 'Judul',
    productId: 'brimo',
    finishedAt: '2025-03-04T05:00:00.000Z',
    confirmedAt: '2025-03-04T05:01:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: [],
    pass: 0,
    fail: 0,
    blocked: 0,
    total: 0,
    confluence,
  };
}

function setup(resolve: ClientResult<{ baseUrl: string; pageId?: string }>) {
  const calls: { method: string; args: unknown[] }[] = [];
  const rec = (method: string, ...args: unknown[]) => calls.push({ method, args });
  const client: ConfluenceClient = {
    // Phase 11 Part 2: stub antarmuka baru, tidak dipakai tes ini.
    async getContentProperty() {
      return { ok: true, value: null };
    },
    async putContentProperty() {
      return { ok: true, value: { version: 1 } };
    },
    async deleteContentProperty() {
      return { ok: true, value: null };
    },
    async deletePage() {
      return { ok: true, value: null };
    },
    async getPageVersions() {
      return { ok: true, value: [] };
    },
    async getPageCreator() {
      return { ok: true, value: null };
    },
    async resolveShortLink(b, token) {
      rec('resolveShortLink', b, token);
      return resolve;
    },
    async testConnection() {
      rec('testConnection');
      return { ok: true, value: { displayName: 'T' } };
    },
    async getPage(_b, _a, id) {
      rec('getPage', id);
      return { ok: true, value: { id, spaceKey: 'MOA' } };
    },
    async getPageBody() {
      rec('getPageBody');
      return { ok: true, value: '' };
    },
    async findPageByTitle() {
      rec('findPageByTitle');
      return { ok: true, value: null };
    },
    async createPage(_b, _a, page) {
      rec('createPage', page.parentPageId);
      return { ok: true, value: { id: 'NEW1', url: 'https://confluence.bri.co.id/x/NEW1' } };
    },
    async findAttachment() {
      return { ok: true, value: null };
    },
    async deleteAttachment() {
      return { ok: true, value: null };
    },
    async updatePageBody() {
      rec('updatePageBody');
      return { ok: true, value: null };
    },
    async uploadAttachment() {
      rec('uploadAttachment');
      return { ok: true, value: null };
    },
  };
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: [],
    session: null,
    async loadToken() {
      return { token: 'pat-x' };
    },
    async fileExists() {
      return true;
    },
    save() {},
    now: () => new Date('2025-03-04T05:06:07.000Z'),
  };
  const names = () => calls.map((c) => c.method);
  return { deps, calls, names };
}

const input = (run: ProjectRun, folderUrl: string | null = SHORT) => ({
  run,
  testCases: [],
  projectTitle: 'Judul',
  folderUrl,
});

describe('publish with a short link', () => {
  it('resolves first, then creates the page under the resolved pageId', async () => {
    const s = setup({ ok: true, value: { baseUrl: 'https://confluence.bri.co.id', pageId: '777' } });
    const out = await publishRun(input(makeRun()), s.deps);
    expect(out.confluence.status).toBe('sent');
    expect(out.confluence.pageId).toBe('NEW1');
    const resolveAt = s.names().indexOf('resolveShortLink');
    expect(resolveAt).toBeGreaterThanOrEqual(0);
    expect(resolveAt).toBeLessThan(s.names().indexOf('getPage'));
    expect(s.calls.find((c) => c.method === 'resolveShortLink')?.args).toEqual([
      'https://confluence.bri.co.id',
      'vxX3iw',
    ]);
    expect(s.calls.find((c) => c.method === 'getPage')?.args).toEqual(['777']);
    expect(s.calls.find((c) => c.method === 'createPage')?.args).toEqual(['777']);
  });

  it('fails without creating a page when resolution fails', async () => {
    const s = setup({
      ok: false,
      error: { kind: 'bad_response' },
      message: 'Link tidak mengarah ke halaman Confluence yang valid',
    });
    const out = await publishRun(input(makeRun()), s.deps);
    expect(out.confluence.status).toBe('failed');
    expect(out.message).toBe('Link tidak mengarah ke halaman Confluence yang valid');
    expect(s.names()).not.toContain('createPage');
  });

  it('retry with an existing page never creates a second page', async () => {
    const s = setup({ ok: true, value: { baseUrl: 'https://confluence.bri.co.id', pageId: '777' } });
    const run = makeRun({
      status: 'partial',
      pageId: 'P9',
      pageUrl: 'https://confluence.bri.co.id/x/P9',
      failedAttachments: [],
    });
    await retryPublish(input(run), s.deps);
    expect(s.names()).toContain('resolveShortLink');
    expect(s.names()).not.toContain('createPage');
  });
});
