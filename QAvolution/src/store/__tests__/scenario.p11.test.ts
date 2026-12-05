import fc from 'fast-check';
import { confirmProjectRun, createProject, setProjectStatus } from '../scenario';
import { createSeedData } from '../seed';
import type { Project, ProjectStatus } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

// Feature: phase4-scenario-testing, Property 11: For any Approved project and any valid folder link, confirmProjectRun returns a state in which exactly one run for that project was added with the given confirmedAt and confluence.status === 'not_sent', the project is Completed with confluenceFolderUrl equal to the trimmed link, lastFolderUrlByProduct[productId] equals the same link (other products' entries unchanged), exactly one Activity was added, and the Phase 3 arrays other than activities are unchanged. For a project that is not Approved, or for a blank, malformed or non-allowlisted link, it returns the unchanged state.
// **Validates: Requirements 7.6, 7.13, 7.14, 10.10**

const NUM_RUNS = 100;
const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const TESTER = { personalNumber: '90187245', displayName: 'Tester' };
const FIXED_LINK =
  'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding+Qita+dari+Feature+QRIS+BRImo';

const labelArb = fc
  .array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 1, maxLength: 10 })
  .map((cs) => cs.join(''));
const digitsArb = fc
  .array(fc.constantFrom(...'0123456789'.split('')), { minLength: 1, maxLength: 12 })
  .map((cs) => cs.join(''));
const spaceArb = fc
  .array(fc.constantFrom(...'ABCDEFGHIJ'.split('')), { minLength: 1, maxLength: 6 })
  .map((cs) => cs.join(''));
const wsArb = fc
  .array(fc.constantFrom(' ', '\t', '\n'), { maxLength: 3 })
  .map((cs) => cs.join(''));

const bareLinkArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant(FIXED_LINK),
  fc.tuple(labelArb, digitsArb).map(([h, id]) => `https://${h}.bri.co.id/pages/viewpage.action?pageId=${id}`),
  fc.tuple(labelArb, spaceArb, digitsArb).map(([h, s, id]) => `https://${h}.bri.co.id/spaces/${s}/pages/${id}`),
);
const validLinkArb = fc
  .tuple(wsArb, bareLinkArb, wsArb)
  .map(([a, link, b]) => ({ raw: a + link + b, trimmed: link }));

const invalidLinkArb: fc.Arbitrary<string> = fc.oneof(
  wsArb, // blank
  fc.constant('http://confluence.bri.co.id/pages/viewpage.action?pageId=1'),
  fc.constant('https://evil.example.com/pages/viewpage.action?pageId=1'),
  fc.constant('https://confluence.bri.co.id.evil.com/pages/viewpage.action?pageId=1'),
  fc.constant('https://user:pw@confluence.bri.co.id/pages/viewpage.action?pageId=1'),
  fc.constant('https://confluence.bri.co.id/somewhere/else'),
  fc.string({ maxLength: 20 }).filter((s) => !/^\s*https:\/\/[^/?#]*bri\.co\.id/i.test(s)),
);

const productArb = fc.constantFrom('brimo', 'qita');

function approvedFixture(productId: string, others: Record<string, string>): { state: AppState; project: Project } {
  const base: AppState = { ...createSeedData(NOW), lastFolderUrlByProduct: { ...others } };
  const created = createProject(
    base,
    { title: 'Login', productId, mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
    NOW,
    SEED,
  );
  if (!created.result.ok) throw new Error('fixture project failed');
  const approved = setProjectStatus(created.state, created.result.value.id, 'Approved');
  if (!approved.result.ok) throw new Error('fixture approve failed');
  return { state: approved.state, project: approved.result.value };
}

describe('Property 11: Confirmation atomicity', () => {
  it('confirms an Approved project with a valid link in one consistent state', () => {
    fc.assert(
      fc.property(
        productArb,
        validLinkArb,
        fc.dictionary(fc.constantFrom('other1', 'other2', 'brimo', 'qita'), bareLinkArb, { maxKeys: 3 }),
        fc.integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 11, 31) }),
        (productId, link, others, confirmedMs) => {
          const { state, project } = approvedFixture(productId, others);
          const confirmedAt = new Date(confirmedMs);
          const out = confirmProjectRun(state, project.id, [], confirmedAt, confirmedAt, TESTER, link.raw, SEED);
          expect(out.result.ok).toBe(true);
          const s = out.state;

          expect(s.projectRuns.length).toBe(state.projectRuns.length + 1);
          const added = s.projectRuns.filter((r) => !state.projectRuns.includes(r));
          expect(added.length).toBe(1);
          expect(added[0].projectId).toBe(project.id);
          expect(added[0].confirmedAt).toBe(confirmedAt.toISOString());
          expect(added[0].confluence.status).toBe('not_sent');

          const updated = s.projects.find((p) => p.id === project.id)!;
          // Konfirmasi run tidak lagi menandai project Completed (Phase 9 task 36.1).
          expect(updated.status).toBe('Approved');
          expect(updated.confluenceFolderUrl).toBe(link.trimmed);

          expect(s.lastFolderUrlByProduct[productId]).toBe(link.trimmed);
          for (const key of Object.keys(others)) {
            if (key !== productId) expect(s.lastFolderUrlByProduct[key]).toBe(others[key]);
          }

          expect(s.activities.length).toBe(state.activities.length + 1);

          for (const key of Object.keys(state) as (keyof AppState)[]) {
            if (key === 'activities' || key === 'projects' || key === 'projectRuns' || key === 'lastFolderUrlByProduct') continue;
            expect(s[key]).toStrictEqual(state[key]);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('returns the unchanged state for a blank, malformed or non-allowlisted link', () => {
    fc.assert(
      fc.property(productArb, invalidLinkArb, (productId, link) => {
        const { state, project } = approvedFixture(productId, {});
        const out = confirmProjectRun(state, project.id, [], NOW, NOW, TESTER, link, SEED);
        expect(out.result.ok).toBe(false);
        expect(out.state).toBe(state);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('returns the unchanged state for a project that is not Approved', () => {
    fc.assert(
      fc.property(
        productArb,
        validLinkArb,
        fc.constantFrom<ProjectStatus>('Draft', 'Completed'),
        (productId, link, status) => {
          const { state, project } = approvedFixture(productId, {});
          const forced: AppState = {
            ...state,
            projects: state.projects.map((p) => (p.id === project.id ? { ...p, status } : p)),
          };
          const out = confirmProjectRun(forced, project.id, [], NOW, NOW, TESTER, link.raw, SEED);
          expect(out.result.ok).toBe(false);
          expect(out.state).toBe(forced);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
