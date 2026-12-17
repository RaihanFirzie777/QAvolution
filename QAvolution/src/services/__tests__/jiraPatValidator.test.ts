import * as fs from 'fs';
import * as path from 'path';
import { validateAndStoreJiraPat, type JiraPatValidatorDeps } from '../jiraPatValidator';
import type { JiraConnectionResult } from '../jira';
import { DICT } from '../../i18n/locales';

// Requirement 50: PAT Jira diuji dulu, baru disimpan. Tanpa jaringan sungguhan.
const PN = 'PN.001';
const PAT = 'jira-pat-7Hq2wR';

function setup(result: JiraConnectionResult | 'throw', saveResult: boolean | 'throw' = true) {
  const order: string[] = [];
  const testConnection = jest.fn(async (_pat: string) => {
    order.push('test');
    if (result === 'throw') throw new Error('boom');
    return result;
  });
  const save = jest.fn(async (_pn: string, _token: string) => {
    order.push('save');
    if (saveResult === 'throw') throw new Error('keystore');
    return saveResult;
  });
  const deps: JiraPatValidatorDeps = { testConnection, save };
  return { deps, testConnection, save, order };
}

describe('validateAndStoreJiraPat', () => {
  it.each(['', '   ', '\t\n'])('blank PAT %j is rejected without a network call or save', async (token) => {
    const t = setup({ ok: true });
    const r = await validateAndStoreJiraPat(t.deps, PN, token);
    expect(r).toEqual({ ok: false, reason: 'blank' });
    expect(t.testConnection).not.toHaveBeenCalled();
    expect(t.save).not.toHaveBeenCalled();
  });

  it.each(['unauthorized', 'network', 'unknown'] as const)('a %s test failure does not call save', async (reason) => {
    const t = setup({ ok: false, reason });
    const r = await validateAndStoreJiraPat(t.deps, PN, PAT);
    expect(r).toEqual({ ok: false, reason });
    expect(t.save).not.toHaveBeenCalled();
  });

  it('a thrown test is reported as unknown and does not call save', async () => {
    const t = setup('throw');
    const r = await validateAndStoreJiraPat(t.deps, PN, PAT);
    expect(r).toEqual({ ok: false, reason: 'unknown' });
    expect(t.save).not.toHaveBeenCalled();
  });

  it('a passing test calls save exactly once, after the test, with the trimmed PAT', async () => {
    const t = setup({ ok: true, displayName: 'Budi' });
    const r = await validateAndStoreJiraPat(t.deps, PN, `  ${PAT}  `);
    expect(r).toEqual({ ok: true, displayName: 'Budi' });
    expect(t.testConnection).toHaveBeenCalledWith(PAT);
    expect(t.save).toHaveBeenCalledTimes(1);
    expect(t.save).toHaveBeenCalledWith(PN, PAT);
    expect(t.order).toEqual(['test', 'save']);
  });

  it('omits displayName when the test returns none', async () => {
    const t = setup({ ok: true });
    expect(await validateAndStoreJiraPat(t.deps, PN, PAT)).toEqual({ ok: true });
  });

  it.each([false, 'throw'] as const)('a save failure (%s) is reported as saveFailed', async (saveResult) => {
    const t = setup({ ok: true }, saveResult);
    const r = await validateAndStoreJiraPat(t.deps, PN, PAT);
    expect(r).toEqual({ ok: false, reason: 'saveFailed' });
    expect(t.save).toHaveBeenCalledTimes(1);
  });
});

// Tes sumber: urutan tes lalu simpan di kartu dan tidak ada clear sebelum save.
const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

function onSaveBody(source: string): string {
  const start = source.indexOf('const onSave = async');
  expect(start).toBeGreaterThanOrEqual(0);
  const next = source.indexOf('\n  const ', start + 10);
  expect(next).toBeGreaterThan(start);
  return source.slice(start, next);
}

describe('JiraSettingsCard source: Save & Lock tests the PAT first', () => {
  const src = read('components/JiraSettingsCard.tsx');
  const body = onSaveBody(src);

  it('onSave goes through validateAndStoreJiraPat and never calls save or clear directly', () => {
    expect(body).toContain('validateAndStoreJiraPat(');
    expect(body).not.toContain('jiraCredentials.save');
    expect(body).not.toContain('jiraCredentials.clear');
  });

  it('the validator deps run testJiraConnection then jiraCredentials.save', () => {
    expect(src).toMatch(/testConnection:[^\n]*testJiraConnection\(globalFetch, pat\)/);
    expect(src).toMatch(/save:[^\n]*jiraCredentials\.save\(/);
  });

  it('the input is disabled while busy and the test button stays', () => {
    expect(src).toContain('editable={!busy}');
    expect(src).toContain("t('jira.test')");
  });

  it('shows the tested-first note', () => {
    expect(src).toContain("t('conf.testedFirst')");
  });
});

describe('ConfluenceSettingsCard source: Save & Lock tests the PAT first', () => {
  const src = read('components/ConfluenceSettingsCard.tsx');

  it('onSave goes through validateAndStorePat and never calls credentials.save directly', () => {
    const body = onSaveBody(src);
    expect(body).toContain('validateAndStorePat(');
    expect(body).not.toContain('confluenceCredentials.save');
    expect(body).not.toContain('confluenceCredentials.clear');
  });

  it('validateAndStorePat calls testConnection before credentials.save', () => {
    const v = read('services/patValidator.ts');
    const test = v.indexOf('deps.client.testConnection(');
    const save = v.indexOf('deps.credentials.save(');
    expect(test).toBeGreaterThan(0);
    expect(save).toBeGreaterThan(test);
    // Tes yang gagal keluar sebelum save.
    expect(v.slice(test, save)).toContain('if (!checked.ok)');
  });

  it('keeps the input disabled while busy, the test button and the tested-first note', () => {
    expect(src).toContain('editable={!tokenBusy}');
    expect(src).toContain("t('conf.test')");
    expect(src).toContain("t('conf.testedFirst')");
  });
});

describe('locale: tested-first note', () => {
  it('exists in id and en', () => {
    expect(DICT.id['conf.testedFirst']).toBe('PAT diuji koneksinya dulu sebelum disimpan.');
    expect(DICT.en['conf.testedFirst']).toBe('The PAT is tested before it is saved.');
  });
});
