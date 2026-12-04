import {
  SPREADSHEET_FETCH_MESSAGES,
  SPREADSHEET_FETCH_TIMEOUT_MS,
  fetchSpreadsheetCsv,
  type FetchLike,
  type FetchResponseLike,
} from '../spreadsheetFetch';
import { buildExportUrl, type SpreadsheetLink } from '../../utils/spreadsheetLink';

const LINK: SpreadsheetLink = { spreadsheetId: 'abc123XYZ', gid: '42' };
const ACCESS_DENIED = "Spreadsheet tidak dapat diakses. Pastikan link dibagikan dengan akses 'Siapa saja yang memiliki link'.";
const UNREACHABLE = 'Spreadsheet tidak dapat diambil. Periksa koneksi internet.';

type FakeOptions = {
  status?: number;
  url?: string;
  contentType?: string | null;
  body?: string;
};

/** Fetch palsu yang mencatat pemanggilan. Tidak pernah menyentuh jaringan. */
function fakeFetch(options: FakeOptions = {}) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const impl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const status = options.status ?? 200;
    const headers = new Map<string, string>();
    if (options.contentType !== null) headers.set('content-type', options.contentType ?? 'text/csv; charset=utf-8');
    const response: FetchResponseLike = {
      ok: status >= 200 && status < 300,
      status,
      url: options.url ?? url,
      headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null } as Headers,
      text: async () => options.body ?? 'Test Scenario ID,Function\n1,Login\n',
    };
    return response;
  };
  return { impl, calls };
}

describe('fetchSpreadsheetCsv', () => {
  it('memanggil URL ekspor dengan GET, credentials omit, dan hanya header Accept', async () => {
    const { impl, calls } = fakeFetch();

    const result = await fetchSpreadsheetCsv(LINK, impl);

    expect(result).toEqual({ ok: true, text: 'Test Scenario ID,Function\n1,Login\n' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(buildExportUrl(LINK));
    expect(calls[0].init).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      redirect: 'follow',
      headers: { Accept: 'text/csv' },
    });
  });

  it('tidak mengirim cookie, Authorization, atau PAT dalam header', async () => {
    const { impl, calls } = fakeFetch();

    await fetchSpreadsheetCsv(LINK, impl);

    const headers = (calls[0].init?.headers ?? {}) as Record<string, string>;
    const names = Object.keys(headers).map((name) => name.toLowerCase());
    expect(names).toEqual(['accept']);
  });

  it('memakai buildExportUrl tanpa gid bila link tidak memuat gid', async () => {
    const { impl, calls } = fakeFetch();

    await fetchSpreadsheetCsv({ spreadsheetId: 'abc123XYZ', gid: null }, impl);

    expect(calls[0].url).toBe('https://docs.google.com/spreadsheets/d/abc123XYZ/export?format=csv');
  });

  it('menganggap akses ditolak untuk status non-2xx', async () => {
    const { impl } = fakeFetch({ status: 401 });

    await expect(fetchSpreadsheetCsv(LINK, impl)).resolves.toEqual({ ok: false, message: ACCESS_DENIED });
  });

  it('menganggap akses ditolak bila respons berakhir di halaman login Google', async () => {
    const { impl } = fakeFetch({ url: 'https://accounts.google.com/ServiceLogin?continue=x' });

    await expect(fetchSpreadsheetCsv(LINK, impl)).resolves.toEqual({ ok: false, message: ACCESS_DENIED });
  });

  it('menganggap akses ditolak untuk Content-Type text/html', async () => {
    const { impl } = fakeFetch({ contentType: 'text/html; charset=utf-8', body: '<p>ok</p>' });

    await expect(fetchSpreadsheetCsv(LINK, impl)).resolves.toEqual({ ok: false, message: ACCESS_DENIED });
  });

  it('menganggap akses ditolak bila isi berupa dokumen HTML walau Content-Type tidak ada', async () => {
    const { impl } = fakeFetch({
      contentType: null,
      body: '  <!DOCTYPE html><html><body>Sign in</body></html>',
    });

    await expect(fetchSpreadsheetCsv(LINK, impl)).resolves.toEqual({ ok: false, message: ACCESS_DENIED });
  });

  it('tetap menerima CSV yang kebetulan memuat tanda kurung sudut di tengah isi', async () => {
    const body = 'Test Scenario ID,Function\n1,"<b>tebal</b>"\n';
    const { impl } = fakeFetch({ body });

    await expect(fetchSpreadsheetCsv(LINK, impl)).resolves.toEqual({ ok: true, text: body });
  });

  it('menampilkan pesan jaringan bila fetch melempar exception', async () => {
    const impl: FetchLike = async () => {
      throw new TypeError('Network request failed');
    };

    await expect(fetchSpreadsheetCsv(LINK, impl)).resolves.toEqual({ ok: false, message: UNREACHABLE });
  });

  it('menampilkan pesan jaringan bila membaca tubuh respons gagal', async () => {
    const impl: FetchLike = async () => ({
      ok: true,
      status: 200,
      url: 'https://docs.google.com/spreadsheets/d/abc123XYZ/export',
      headers: { get: () => 'text/csv' } as unknown as Headers,
      text: async () => {
        throw new Error('stream terputus');
      },
    });

    await expect(fetchSpreadsheetCsv(LINK, impl)).resolves.toEqual({ ok: false, message: UNREACHABLE });
  });

  describe('timeout', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('menampilkan pesan jaringan bila respons tidak datang sebelum batas waktu', async () => {
      const impl: FetchLike = () => new Promise<FetchResponseLike>(() => undefined);

      const pending = fetchSpreadsheetCsv(LINK, impl);
      await jest.advanceTimersByTimeAsync(SPREADSHEET_FETCH_TIMEOUT_MS);

      await expect(pending).resolves.toEqual({ ok: false, message: UNREACHABLE });
    });

    it('menampilkan pesan jaringan bila tubuh respons tidak selesai sebelum batas waktu', async () => {
      const impl: FetchLike = async () => ({
        ok: true,
        status: 200,
        url: '',
        headers: { get: () => 'text/csv' } as unknown as Headers,
        text: () => new Promise<string>(() => undefined),
      });

      const pending = fetchSpreadsheetCsv(LINK, impl);
      await jest.advanceTimersByTimeAsync(SPREADSHEET_FETCH_TIMEOUT_MS);

      await expect(pending).resolves.toEqual({ ok: false, message: UNREACHABLE });
    });

    it('tidak memicu timeout bila respons datang tepat waktu', async () => {
      const { impl } = fakeFetch();

      const pending = fetchSpreadsheetCsv(LINK, impl);
      await jest.advanceTimersByTimeAsync(SPREADSHEET_FETCH_TIMEOUT_MS - 1);

      await expect(pending).resolves.toMatchObject({ ok: true });
    });
  });
});
