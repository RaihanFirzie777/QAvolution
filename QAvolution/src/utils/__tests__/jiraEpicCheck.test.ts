// Phase 9 task 128.1: tes murni validasi tipe epic dan pemeriksaan link (Requirement 92.2, 92.3).
// Tanpa render UI. Fetch dan PAT palsu, tidak ada request ke Jira sungguhan.
import { checkJiraEpicLink, EPIC_ISSUE_TYPE, isEpicIssueType, JIRA_EPIC_CHECK_MESSAGES } from '../jiraEpicCheck';
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';
import type { JiraFetchFn } from '../../services/jira';
import { JIRA_EPIC_LINK_MESSAGES } from '../jiraEpicLink';
import { translateMessage } from '../../i18n/messages';

const PAT = 'jira-pat-Zq9Wx2';
const LINK = 'https://jira.bri.co.id/browse/SQABRIMO26-8976';

type Reply = { status: number; body?: unknown } | 'throw';

function fakeFetch(reply: Reply) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    if (reply === 'throw') throw new TypeError('Network request failed');
    return { status: reply.status, json: async () => reply.body };
  };
  return { fetchFn, calls };
}

function issueBody(issueTypeName: string) {
  return { key: 'SQABRIMO26-8976', fields: { summary: 'Epic Fast Onboarding', issuetype: { name: issueTypeName } } };
}

describe('isEpicIssueType', () => {
  it('menerima tepat "Epic"', () => {
    expect(EPIC_ISSUE_TYPE).toBe('Epic');
    expect(isEpicIssueType('Epic')).toBe(true);
  });

  it.each(['Story', 'Task', 'Test', 'Test Set', 'epic', 'EPIC', ' Epic', ''])('menolak tipe "%s"', (name) => {
    expect(isEpicIssueType(name)).toBe(false);
  });
});

describe('checkJiraEpicLink', () => {
  it('menolak format salah tanpa memanggil Jira (Requirement 92.2)', async () => {
    const { fetchFn, calls } = fakeFetch({ status: 200, body: issueBody('Epic') });
    const out = await checkJiraEpicLink('https://jira.bri.co.id/browse/sqabrimo-1', {
      loadPat: async () => PAT,
      fetchFn,
    });
    expect(out).toEqual({ status: 'invalid', message: JIRA_EPIC_LINK_MESSAGES.keyInvalid });
    expect(calls).toHaveLength(0);
  });

  it('menolak link kosong tanpa memanggil Jira', async () => {
    const { fetchFn, calls } = fakeFetch({ status: 200, body: issueBody('Epic') });
    const out = await checkJiraEpicLink('   ', { loadPat: async () => PAT, fetchFn });
    expect(out).toEqual({ status: 'invalid', message: 'Jira Xray Epic wajib diisi' });
    expect(calls).toHaveLength(0);
  });

  it('menerima issuetype Epic, membaca GET dengan PAT Bearer, dan mengembalikan key', async () => {
    const { fetchFn, calls } = fakeFetch({ status: 200, body: issueBody('Epic') });
    const out = await checkJiraEpicLink(LINK, { loadPat: async () => PAT, fetchFn });
    expect(out).toEqual({ status: 'ok', key: 'SQABRIMO26-8976' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain('/rest/api/2/issue/SQABRIMO26-8976');
    expect(calls[0].init?.method).toBe('GET');
    expect(calls[0].init?.body).toBeUndefined();
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);
  });

  it('menolak issue yang bukan Epic dengan pesan "Link harus berupa Epic" (Requirement 92.3)', async () => {
    const { fetchFn } = fakeFetch({ status: 200, body: issueBody('Story') });
    const out = await checkJiraEpicLink(LINK, { loadPat: async () => PAT, fetchFn });
    expect(out).toEqual({ status: 'invalid', message: JIRA_EPIC_CHECK_MESSAGES.notEpic });
    expect(JIRA_EPIC_CHECK_MESSAGES.notEpic).toBe('Link harus berupa Epic');
  });

  it('memberi peringatan dan tidak memblokir bila PAT belum tersimpan', async () => {
    const { fetchFn, calls } = fakeFetch({ status: 200, body: issueBody('Epic') });
    const out = await checkJiraEpicLink(LINK, { loadPat: async () => null, fetchFn });
    expect(out).toEqual({ status: 'warning', key: 'SQABRIMO26-8976', message: JIRA_EPIC_CHECK_MESSAGES.patMissing });
    expect(calls).toHaveLength(0);
  });

  it('memperlakukan PAT kosong atau spasi sebagai belum tersimpan', async () => {
    const { fetchFn } = fakeFetch({ status: 200, body: issueBody('Epic') });
    const out = await checkJiraEpicLink(LINK, { loadPat: async () => '   ', fetchFn });
    expect(out.status).toBe('warning');
  });

  it('memberi peringatan bila loadPat melempar', async () => {
    const { fetchFn } = fakeFetch({ status: 200, body: issueBody('Epic') });
    const out = await checkJiraEpicLink(LINK, {
      loadPat: async () => {
        throw new Error('secure store unavailable');
      },
      fetchFn,
    });
    expect(out.status).toBe('warning');
  });

  it('memberi peringatan dan tidak memblokir bila Jira tidak terjangkau', async () => {
    const { fetchFn } = fakeFetch('throw');
    const out = await checkJiraEpicLink(LINK, { loadPat: async () => PAT, fetchFn });
    expect(out).toEqual({ status: 'warning', key: 'SQABRIMO26-8976', message: JIRA_CLIENT_MESSAGES.network });
  });

  it('memberi peringatan bila Jira menolak PAT (401), tanpa memblokir simpan', async () => {
    const { fetchFn } = fakeFetch({ status: 401 });
    const out = await checkJiraEpicLink(LINK, { loadPat: async () => PAT, fetchFn });
    expect(out).toEqual({ status: 'warning', key: 'SQABRIMO26-8976', message: JIRA_CLIENT_MESSAGES.unauthorized });
  });

  it('menolak issue yang tidak ada (404) karena link itu tidak bisa menjadi Epic', async () => {
    const { fetchFn } = fakeFetch({ status: 404 });
    const out = await checkJiraEpicLink(LINK, { loadPat: async () => PAT, fetchFn });
    expect(out).toEqual({ status: 'invalid', message: JIRA_CLIENT_MESSAGES.notFound });
  });

  it('pesan peringatan dan penolakan baru punya terjemahan Inggris', () => {
    expect(translateMessage(JIRA_EPIC_CHECK_MESSAGES.notEpic)).toBe('Link must be an Epic');
    expect(translateMessage(JIRA_EPIC_CHECK_MESSAGES.patMissing)).not.toBe(JIRA_EPIC_CHECK_MESSAGES.patMissing);
  });
});
