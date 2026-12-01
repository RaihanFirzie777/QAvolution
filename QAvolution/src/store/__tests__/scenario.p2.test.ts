import fc from 'fast-check';
import { createProject, SCENARIO_MESSAGES } from '../scenario';
import { parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { STATE_VERSION } from '../seed';
import type { ProjectInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const EMPTY: AppState = {
  version: STATE_VERSION,
  activeProductId: null,
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
  projects: [],
  scenarioTestCases: [],
  projectRuns: [],
  lastFolderUrlByProduct: {},
};

const NOW = new Date('2025-01-02T03:04:05.000Z');
const SEED = { counter: 0, now: 1735787045000 };

const wsArb = fc
  .array(fc.constantFrom(' ', '\t', '\n', '\r'), { maxLength: 6 })
  .map((a) => a.join(''));
const nonBlankArb = fc
  .tuple(wsArb, fc.string({ maxLength: 30 }), fc.constantFrom('a', 'Z', '7', 'é'), fc.string({ maxLength: 30 }), wsArb)
  .map(([l, a, c, b, r]) => `${l}${a}${c}${b}${r}`);
const anyTextArb = fc.oneof(wsArb, nonBlankArb);

const validUrlArb = fc
  .tuple(
    fc.constantFrom('', 'a.', 'wiki-x.', 'conf.'),
    fc.constantFrom('', '/confluence', '/wiki'),
    fc.integer({ min: 1, max: 999999 }),
  )
  .map(([label, ctx, id]) => `https://${label}bri.co.id${ctx}/pages/viewpage.action?pageId=${id}`);
const badUrlArb = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.constantFrom(
    'http://confluence.bri.co.id/pages/viewpage.action?pageId=1',
    'https://evilbri.co.id/pages/viewpage.action?pageId=1',
    'https://bri.co.id.evil.com/pages/viewpage.action?pageId=1',
    'https://user:pw@bri.co.id/pages/viewpage.action?pageId=1',
    'https://10.0.0.1/pages/viewpage.action?pageId=1',
    'https://example.com/spaces/AB/pages/12',
  ),
);
const folderArb = fc.oneof(
  wsArb,
  fc.tuple(wsArb, fc.oneof(validUrlArb, badUrlArb), wsArb).map(([l, u, r]) => `${l}${u}${r}`),
);

const inputArb = fc.record({
  title: anyTextArb,
  productId: fc.oneof(fc.constantFrom('brimo', 'qita'), fc.constantFrom('', 'nope', 'BRIMO')),
  mode: fc.constantFrom('manual' as const, 'ai' as const, null),
  frdText: anyTextArb,
  trdText: anyTextArb,
  confluenceFolderUrl: folderArb,
});

const KNOWN = ['brimo', 'qita'];

describe('Property 2: Project validation per mode', () => {
  // Feature: phase4-scenario-testing, Property 2: Project validation per mode
  // **Validates: Requirements 1.5, 1.7, 1.8, 1.9, 1.11, 1.12, 1.13, 1.16**
  it('rejects invalid inputs without creating anything and normalizes valid ones per mode', () => {
    fc.assert(
      fc.property(inputArb, (raw) => {
        const input = raw as unknown as ProjectInput;
        const { state, result } = createProject(EMPTY, input, NOW, SEED);

        const titleBlank = raw.title.trim() === '';
        const productBad = !KNOWN.includes(raw.productId);
        const modeBad = raw.mode === null;
        const frdBlank = raw.mode === 'ai' && raw.frdText.trim() === '';
        const folder = raw.confluenceFolderUrl.trim();
        const parsed = folder === '' ? null : parseConfluenceFolderUrl(folder);
        const folderBad = parsed !== null && !parsed.ok;

        const shouldFail = titleBlank || productBad || modeBad || frdBlank || folderBad;

        if (shouldFail) {
          expect(result.ok).toBe(false);
          expect(state).toBe(EMPTY);
          expect(state.projects).toHaveLength(0);
          if (result.ok) return;
          if (titleBlank) expect(result.errors.title).toBe(SCENARIO_MESSAGES.titleBlank);
          if (titleBlank) expect(result.errors.title).toBe('Judul project wajib diisi');
          if (frdBlank) expect(result.errors.frdText).toBe('Dokumen FRD wajib diisi');
          if (folderBad && parsed && !parsed.ok) {
            expect(result.errors.confluenceFolderUrl).toBe(parsed.message);
          }
          return;
        }

        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const p = result.value;
        expect(state.projects).toEqual([p]);
        expect(p.title).toBe(raw.title.trim());
        expect(p.status).toBe('Draft');
        expect(p.productId).toBe(raw.productId);
        expect(p.mode).toBe(raw.mode);
        expect(p.confluenceFolderUrl).toBe(folder === '' ? null : folder);
        if (raw.mode === 'manual') {
          expect(p.frdText).toBeNull();
          expect(p.trdText).toBeNull();
        } else {
          expect(p.frdText).toBe(raw.frdText.trim());
          const trd = raw.trdText.trim();
          expect(p.trdText).toBe(trd === '' ? null : trd);
        }
      }),
      { numRuns: 300 },
    );
  });
});
