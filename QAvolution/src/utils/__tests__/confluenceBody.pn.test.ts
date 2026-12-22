// Phase 11 task 9.1 (Requirement 6): nama lampiran evidence memuat PN tester agar dua user tidak bentrok.
import fc from 'fast-check';
import { attachmentPlan, buildConfluenceStorageBody, evidenceFilename, sanitizePn } from '../confluenceBody';
import type { EvidenceItem, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

function ev(id: string, tcId: string, device: string, uri = 'file:///d/a.png'): EvidenceItem {
  return { id, testCaseId: tcId, type: 'image', uri, device, capturedAt: '2025-01-01T00:00:00.000Z' };
}

function tc(n: number): ScenarioTestCase {
  return {
    id: `t${n}`,
    projectId: 'p',
    functionName: 'F',
    name: `N${n}`,
    testData: '',
    steps: ['s'],
    expectedResult: 'E',
    order: n,
  };
}

const RESULTS: RunTestCaseResult[] = [{ scenarioTestCaseId: 't1', result: 'Pass', evidence: [ev('e1', 't1', 'Android')] }];

describe('sanitizePn', () => {
  it('membuang karakter selain huruf dan angka', () => {
    expect(sanitizePn('9018-7245')).toBe('90187245');
    expect(sanitizePn(' ab 12_c ')).toBe('ab12c');
  });

  it('kosong, null, undefined, atau tanpa karakter valid menghasilkan string kosong', () => {
    expect(sanitizePn('')).toBe('');
    expect(sanitizePn(null)).toBe('');
    expect(sanitizePn(undefined)).toBe('');
    expect(sanitizePn('--- ')).toBe('');
  });
});

describe('nama lampiran dengan PN', () => {
  it('bentuk TCxx_<Device>_<n>_<PN>.<ext>', () => {
    expect(attachmentPlan({ results: RESULTS }, '90187245')[0].filename).toBe('TC01_Android_1_90187245.png');
  });

  it('PN dibersihkan sebelum dipakai (9018-7245 menjadi 90187245)', () => {
    expect(attachmentPlan({ results: RESULTS }, '9018-7245')[0].filename).toBe('TC01_Android_1_90187245.png');
  });

  it('tanpa PN, PN kosong, atau PN tidak valid: nama bentuk lama', () => {
    expect(attachmentPlan({ results: RESULTS })[0].filename).toBe('TC01_Android_1.png');
    expect(attachmentPlan({ results: RESULTS }, '')[0].filename).toBe('TC01_Android_1.png');
    expect(attachmentPlan({ results: RESULTS }, '-- --')[0].filename).toBe('TC01_Android_1.png');
    expect(attachmentPlan({ results: RESULTS }, null)[0].filename).toBe('TC01_Android_1.png');
  });

  it('dua PN berbeda dengan TC dan device sama menghasilkan nama berbeda', () => {
    const a = attachmentPlan({ results: RESULTS }, '11111111')[0].filename;
    const b = attachmentPlan({ results: RESULTS }, '22222222')[0].filename;
    expect(a).not.toBe(b);
  });

  it('body memuat nama berbeda untuk dua PN dan tiap body hanya merujuk nama PN-nya', () => {
    const input = { run: { results: RESULTS }, testCases: [tc(1)], deviceLabels: ['Android'] };
    const bodyA = buildConfluenceStorageBody({ ...input, testerPn: '11111111' });
    const bodyB = buildConfluenceStorageBody({ ...input, testerPn: '22222222' });
    expect(bodyA).toContain('ri:filename="TC01_Android_1_11111111.png"');
    expect(bodyA).not.toContain('22222222');
    expect(bodyB).toContain('ri:filename="TC01_Android_1_22222222.png"');
  });

  it('body tanpa PN merujuk nama lama', () => {
    const body = buildConfluenceStorageBody({ run: { results: RESULTS }, testCases: [tc(1)], deviceLabels: ['Android'] });
    expect(body).toContain('ri:filename="TC01_Android_1.png"');
  });
});

describe('Phase 11 Property: plan dan body memakai satu sumber nama', () => {
  // **Validates: Requirements 6.1, 6.2, 6.3**
  const deviceArb = fc.constantFrom('Android', 'iOS', 'Huawei', 'Pixel 7', 'a-b');
  const pnArb = fc.oneof(
    fc.constant(''),
    fc.constant(undefined),
    fc.string({ unit: fc.constantFrom(...'0123456789-_ abXY'.split('')), maxLength: 12 }),
  );
  const seedsArb = fc.array(
    fc.array(fc.record({ device: deviceArb, ext: fc.constantFrom('png', 'jpg', 'mp4') }), { maxLength: 5 }),
    { minLength: 1, maxLength: 4 },
  );

  function build(seeds: { device: string; ext: string }[][]) {
    const testCases = seeds.map((_, i) => tc(i + 1));
    const results: RunTestCaseResult[] = seeds.map((list, i) => ({
      scenarioTestCaseId: `t${i + 1}`,
      result: null,
      evidence: list.map((s, k) => ev(`e${i}_${k}`, `t${i + 1}`, s.device, `file:///d/x${k}.${s.ext}`)),
    }));
    return { testCases, results };
  }

  it('setiap nama di plan muncul tepat satu kali di body, untuk PN apa pun', () => {
    fc.assert(
      fc.property(seedsArb, pnArb, (seeds, pn) => {
        const { testCases, results } = build(seeds);
        const plan = attachmentPlan({ results }, pn);
        const body = buildConfluenceStorageBody({
          run: { results },
          testCases,
          deviceLabels: ['Huawei', 'Android', 'iOS'],
          testerPn: pn,
        });
        const names = plan.map((p) => p.filename);
        expect(new Set(names).size).toBe(names.length);
        for (const n of names) expect(body.split(`ri:filename="${n}"`).length - 1).toBe(1);
        expect(body.match(/ri:filename=/g)?.length ?? 0).toBe(names.length);
        // Deterministik.
        expect(attachmentPlan({ results }, pn).map((p) => p.filename)).toEqual(names);
      }),
      { numRuns: 100 },
    );
  });

  it('dua PN berbeda (setelah dibersihkan) tidak pernah menghasilkan nama yang sama', () => {
    const pnA = fc.stringMatching(/^[0-9]{4,8}$/);
    fc.assert(
      fc.property(seedsArb, pnA, pnA, (seeds, a, b) => {
        fc.pre(a !== b);
        const { results } = build(seeds);
        const namesA = new Set(attachmentPlan({ results }, a).map((p) => p.filename));
        for (const p of attachmentPlan({ results }, b)) expect(namesA.has(p.filename)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('evidenceFilename tanpa PN sama dengan bentuk lama dan dengan PN menambah sufiks _<PN>', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), deviceArb, fc.integer({ min: 1, max: 9 }), pnArb, (no, dev, n, pn) => {
        const clean = sanitizePn(pn);
        const name = evidenceFilename(no, dev, n, 'png', pn);
        const legacy = evidenceFilename(no, dev, n, 'png');
        expect(name).toBe(clean === '' ? legacy : legacy.replace(/\.png$/, `_${clean}.png`));
      }),
      { numRuns: 100 },
    );
  });
});
