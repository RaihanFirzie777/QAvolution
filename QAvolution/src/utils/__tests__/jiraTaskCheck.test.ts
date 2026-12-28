// Phase 12 task 51.4: pemeriksa Jira Task bersama (Requirement 48.10 sampai 48.12, Property 12).
// Klien Jira palsu di memori, tanpa request ke Jira sungguhan.
import * as fs from 'fs';
import * as path from 'path';
import * as fc from 'fast-check';
import type { ClientResult } from '../../services/confluence';
import type { JiraIssueSummary } from '../../services/jiraClient';
import { DEFECT_ISSUE_TYPE_NAME } from '../../constants/defectJira';
import { decideSitLookup } from '../defectWizard';
import { parseJiraIssueKey } from '../jiraIssueLink';
import { checkJiraTask, type JiraTaskCheckDeps } from '../jiraTaskCheck';

type Outcome = { kind: 'result'; result: ClientResult<JiraIssueSummary> } | { kind: 'throw' };

const PAT = 'jira-pat-Zq9Wx2';
const KEY = 'BRIMO25-12345';

/** Dependensi palsu: mencatat setiap getIssue dan pemanggilan loadPat. */
function fakeDeps(pat: string | null, outcome: Outcome) {
  const calls: string[] = [];
  let patLoads = 0;
  const deps: JiraTaskCheckDeps = {
    loadPat: async () => {
      patLoads += 1;
      return pat;
    },
    client: () => ({
      getIssue: async (key: string) => {
        calls.push(key);
        if (outcome.kind === 'throw') throw new Error('boom');
        return outcome.result;
      },
    }),
  };
  return { deps, calls, patLoads: () => patLoads };
}

const ok = (value: JiraIssueSummary): Outcome => ({ kind: 'result', result: { ok: true, value } });
const httpError = (status: number): Outcome => ({
  kind: 'result',
  result: { ok: false, error: { kind: 'http', status, duplicateTitle: false }, message: `HTTP ${status}` },
});
const networkError: Outcome = { kind: 'result', result: { ok: false, error: { kind: 'network' }, message: 'net' } };

// Key valid: kode project huruf besar lalu nomor; dibungkus dalam beberapa bentuk input yang diterima parser.
const keyArb = fc
  .tuple(
    fc.constantFrom('A', 'B', 'S', 'Q', 'Z'),
    fc.string({ unit: fc.constantFrom('A', 'R', 'I', 'M', 'O', '2', '5', '_'), maxLength: 8 }),
    fc.integer({ min: 0, max: 999999 }),
  )
  .map(([head, tail, n]) => `${head}${tail}-${n}`);

const inputArb = fc.oneof(
  keyArb,
  keyArb.map((k) => k.toLowerCase()),
  keyArb.map((k) => `  ${k}  `),
  keyArb.map((k) => `https://jira.bri.co.id/browse/${k}`),
  keyArb.map((k) => `https://jira.bri.co.id/secure/RapidBoard.jspa?rapidView=1&selectedIssue=${k}`),
  fc.constantFrom('', '   ', 'BRIMO25', '-12', 'BRIMO25-', '1BRIMO-2', 'BRI MO-3'),
  fc.string({ maxLength: 30 }),
);

const patArb = fc.oneof(fc.constant(null), fc.constantFrom('', '   ', '\t'), fc.string({ minLength: 1, maxLength: 20 }));

const issueTypeArb = fc.oneof(
  fc.constantFrom('Task', 'Story', 'Bug', 'Sub-task', 'Sub Task', 'subtask', DEFECT_ISSUE_TYPE_NAME, ''),
  fc.string({ maxLength: 12 }),
);

const outcomeArb = (requestedKey: string): fc.Arbitrary<Outcome> =>
  fc.oneof(
    fc
      .record({
        key: fc.oneof(fc.constant(''), fc.constant(requestedKey), keyArb),
        summary: fc.string({ maxLength: 30 }),
        issueTypeName: issueTypeArb,
      })
      .map(ok),
    fc.oneof(fc.constantFrom(400, 401, 403, 404, 429, 500, 503), fc.integer({ min: 100, max: 599 })).map(httpError),
    fc.constant(networkError),
    fc.constant<Outcome>({ kind: 'result', result: { ok: false, error: { kind: 'timeout' }, message: 'timeout' } }),
    fc.constant<Outcome>({ kind: 'result', result: { ok: false, error: { kind: 'bad_response' }, message: 'bad' } }),
    fc.constant<Outcome>({ kind: 'result', result: { ok: false, error: { kind: 'sso_rejected' }, message: 'sso' } }),
    fc.constant<Outcome>({ kind: 'throw' }),
  );

describe('checkJiraTask', () => {
  // Feature: phase12-enhancement, Property 12: Pemeriksa Jira_Task
  // **Validates: Requirements 48.10, 48.11, 48.12**
  it('Property 12: invalid key and missing PAT stop without a request; otherwise one getIssue and decideSitLookup', async () => {
    await fc.assert(
      fc.asyncProperty(
        inputArb.chain((input) =>
          fc.tuple(fc.constant(input), patArb, outcomeArb(parseJiraIssueKey(input) ?? KEY)),
        ),
        async ([input, pat, outcome]) => {
          const { deps, calls } = fakeDeps(pat, outcome);
          const out = await checkJiraTask(input, deps);
          const key = parseJiraIssueKey(input);
          if (key === null) {
            expect(out).toEqual({ ok: false, errorKey: 'defect.sit.invalid' });
            expect(calls).toEqual([]);
            return;
          }
          if (pat === null || pat.trim() === '') {
            expect(out).toEqual({ ok: false, errorKey: 'defect.pat.missing' });
            expect(calls).toEqual([]);
            return;
          }
          expect(calls).toEqual([key]);
          if (outcome.kind === 'throw') {
            expect(out).toEqual({ ok: false, errorKey: 'defect.error.generic' });
            return;
          }
          expect(out).toEqual(decideSitLookup(outcome.result, key));
        },
      ),
      { numRuns: 100 },
    );
  });

  it('defect.sit.invalid for an empty or malformed key, without reading the PAT or calling Jira', async () => {
    for (const input of ['', '   ', 'BRIMO25', 'not a key']) {
      const { deps, calls, patLoads } = fakeDeps(PAT, ok({ key: KEY, summary: 'SIT', issueTypeName: 'Task' }));
      expect(await checkJiraTask(input, deps)).toEqual({ ok: false, errorKey: 'defect.sit.invalid' });
      expect(calls).toEqual([]);
      expect(patLoads()).toBe(0);
    }
  });

  it('defect.pat.missing for a null or blank PAT, without calling Jira', async () => {
    for (const pat of [null, '', '   ']) {
      const { deps, calls } = fakeDeps(pat, ok({ key: KEY, summary: 'SIT', issueTypeName: 'Task' }));
      expect(await checkJiraTask(KEY, deps)).toEqual({ ok: false, errorKey: 'defect.pat.missing' });
      expect(calls).toEqual([]);
    }
  });

  it('accepts a lowercase browse link and returns the Jira key and summary', async () => {
    const { deps, calls } = fakeDeps(PAT, ok({ key: KEY, summary: 'SIT Fast Onboarding', issueTypeName: 'Task' }));
    const out = await checkJiraTask('https://jira.bri.co.id/browse/brimo25-12345', deps);
    expect(out).toEqual({ ok: true, key: KEY, title: 'SIT Fast Onboarding' });
    expect(calls).toEqual([KEY]);
  });

  it.each([
    ['defect.sit.notFound', httpError(404)],
    ['defect.sit.notFound', httpError(400)],
    ['defect.error.pat', httpError(401)],
    ['defect.error.pat', httpError(403)],
    ['defect.error.network', networkError],
    ['defect.error.generic', httpError(500)],
    ['defect.error.generic', { kind: 'throw' } as Outcome],
    ['defect.error.parent', ok({ key: KEY, summary: 'Sub', issueTypeName: 'Sub-task' })],
    ['defect.error.parent', ok({ key: KEY, summary: 'Defect', issueTypeName: DEFECT_ISSUE_TYPE_NAME })],
  ])('maps the Jira outcome to %s', async (errorKey, outcome) => {
    const { deps, calls } = fakeDeps(PAT, outcome);
    expect(await checkJiraTask(KEY, deps)).toEqual({ ok: false, errorKey });
    expect(calls).toEqual([KEY]);
  });

  it('defect.error.generic when loading the PAT throws, without calling Jira', async () => {
    const { deps, calls } = fakeDeps(PAT, ok({ key: KEY, summary: 'SIT', issueTypeName: 'Task' }));
    const failing: JiraTaskCheckDeps = {
      ...deps,
      loadPat: async () => {
        throw new Error('secure store unavailable');
      },
    };
    expect(await checkJiraTask(KEY, failing)).toEqual({ ok: false, errorKey: 'defect.error.generic' });
    expect(calls).toEqual([]);
  });
});

describe('DefectTicketModal uses checkJiraTask (Requirement 48.12)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'components', 'defect', 'DefectTicketModal.tsx'), 'utf8');
  const start = src.indexOf('const checkTask = async');
  const end = src.indexOf('const onGenerateBusy', start);
  const body = src.slice(start, end);

  it('checkTask calls checkJiraTask and no longer calls getIssue or decideSitLookup directly', () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(src).toMatch(/import \{ checkJiraTask \} from '..\/..\/utils\/jiraTaskCheck';/);
    expect(body).toMatch(/await checkJiraTask\(input, \{ loadPat: loadPatFn, client: makeClient \}\)/);
    expect(body).not.toMatch(/decideSitLookup\(/);
    expect(body).not.toMatch(/\.getIssue\(/);
  });
});
