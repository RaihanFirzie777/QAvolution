import { testJiraConnection, JIRA_MYSELF_URL, type JiraFetchFn } from '../jira';

// Semua panggilan memakai fetch palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-4Lm8Vq';

function fakeFetchStatus(status: number) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    return { status };
  };
  return { fetchFn, calls };
}

function fakeFetchThrows() {
  const calls: string[] = [];
  const fetchFn: JiraFetchFn = (url) => {
    calls.push(url);
    return Promise.reject(new TypeError('Network request failed'));
  };
  return { fetchFn, calls };
}

describe('testJiraConnection', () => {
  it('returns ok when Jira answers 200', async () => {
    const { fetchFn } = fakeFetchStatus(200);
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({ ok: true });
  });

  it('returns unauthorized for 401', async () => {
    const { fetchFn } = fakeFetchStatus(401);
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({
      ok: false,
      reason: 'unauthorized',
    });
  });

  it('returns unauthorized for 403', async () => {
    const { fetchFn } = fakeFetchStatus(403);
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({
      ok: false,
      reason: 'unauthorized',
    });
  });

  it('returns network when fetch throws', async () => {
    const { fetchFn } = fakeFetchThrows();
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({
      ok: false,
      reason: 'network',
    });
  });

  it.each([404, 500, 502, 302])('returns unknown for other status %i', async (status) => {
    const { fetchFn } = fakeFetchStatus(status);
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({
      ok: false,
      reason: 'unknown',
    });
  });

  it('calls the myself endpoint with a Bearer authorization header', async () => {
    const { fetchFn, calls } = fakeFetchStatus(200);
    await testJiraConnection(fetchFn, PAT);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/myself');
    expect(calls[0].url).toBe(JIRA_MYSELF_URL);
    expect(calls[0].init?.method).toBe('GET');
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${PAT}`);
  });

  it('does not throw to the caller when fetch rejects', async () => {
    const { fetchFn } = fakeFetchThrows();
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toBeDefined();
  });

  it('returns displayName from the 200 body when present', async () => {
    const fetchFn: JiraFetchFn = async () => ({
      status: 200,
      json: async () => ({ name: 'budi.s', displayName: '  Budi Santoso ' }),
    });
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({
      ok: true,
      displayName: 'Budi Santoso',
    });
  });

  it('falls back to the account name when displayName is blank', async () => {
    const fetchFn: JiraFetchFn = async () => ({
      status: 200,
      json: async () => ({ name: 'budi.s', displayName: '   ' }),
    });
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({
      ok: true,
      displayName: 'budi.s',
    });
  });

  it('returns ok without a name when the 200 body cannot be read', async () => {
    const fetchFn: JiraFetchFn = async () => ({
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    });
    await expect(testJiraConnection(fetchFn, PAT)).resolves.toEqual({ ok: true });
  });
});
