/**
 * Property 1: Bug Condition - Missing Product Catalog and Open-App Logic
 * **Validates: Requirements 1.3, 1.4, 2.4, 2.5, 2.6, 2.7, 2.8, 2.10**
 *
 * Expected to FAIL on unfixed code (module/export missing).
 */
import * as fc from 'fast-check';
import { PRODUCT_APPS } from '../constants/config';
import type { ProductApp } from '../constants/config';
import { openProductApp } from '../services/openApp';

type Outcome = 'resolve' | 'reject' | 'throw';

const maybeStr = fc.oneof(
  fc.constant<string | null>(null),
  fc.constant<string | null>(''),
  fc.stringMatching(/^[a-z][a-z0-9.]{0,12}$/) as fc.Arbitrary<string | null>,
);

const appArb: fc.Arbitrary<ProductApp> = fc.record({
  id: fc.constant('x'),
  name: fc.stringMatching(/^[A-Z][A-Za-z]{2,10}$/),
  androidPackage: fc.oneof(fc.constant(''), fc.stringMatching(/^[a-z]{2,6}\.[a-z]{2,6}$/)),
  iosScheme: fc.oneof(fc.constant<string | null>(null), fc.constant<string | null>(''), fc.constant<string | null>('app://')),
  playStoreUrl: fc.oneof(fc.constant<string | null>(null), fc.constant<string | null>(''), fc.constant<string | null>('https://play.google.com/x')),
  appStoreUrl: fc.oneof(fc.constant<string | null>(null), fc.constant<string | null>(''), fc.constant<string | null>('https://apps.apple.com/x')),
});

const platformArb = fc.constantFrom('android', 'ios');
const outcomesArb = fc.array(fc.constantFrom<Outcome>('resolve', 'reject', 'throw'), { maxLength: 6 });

function makeLinking(outcomes: Outcome[]) {
  const calls: string[] = [];
  const launcher = {
    openApplication: (pkg: string) => {
      const o = outcomes[calls.length] ?? 'reject';
      calls.push(`launch:${pkg}`);
      if (o !== 'resolve') throw new Error('not installed');
    },
  };
  const canOpenURL = jest.fn(() => {
    throw new Error('canOpenURL must not be called');
  });
  const linking = {
    canOpenURL,
    openURL: (url: string): Promise<unknown> => {
      const o = outcomes[calls.length] ?? 'reject';
      calls.push(url);
      if (o === 'throw') throw new Error('sync fail');
      return o === 'resolve' ? Promise.resolve(true) : Promise.reject(new Error('fail'));
    },
  };
  return { calls, linking, canOpenURL, launcher };
}

function expectedTargets(app: ProductApp, platform: string): string[] {
  const t: (string | null)[] =
    platform === 'android'
      ? [
          app.androidPackage ? `launch:${app.androidPackage}` : null,
          app.androidPackage ? `market://details?id=${app.androidPackage}` : null,
          app.playStoreUrl,
        ]
      : [app.iosScheme, app.appStoreUrl];
  return t.filter((x): x is string => !!x);
}

const run = (app: ProductApp, platform: string, outcomes: Outcome[]) => {
  const m = makeLinking(outcomes);
  return { m, p: openProductApp(app, platform as any, m.linking as any, () => m.launcher) };
};

describe('PRODUCT_APPS catalog', () => {
  it('includes BRImo and Qita by BRI', () => {
    const brimo = PRODUCT_APPS.find((a) => a.name === 'BRImo');
    expect(brimo?.androidPackage).toBe('id.co.bri.brimo');
    expect(PRODUCT_APPS.some((a) => a.name === 'Qita by BRI')).toBe(true);
  });
});

describe('openProductApp', () => {
  it('never throws and never calls canOpenURL', async () => {
    await fc.assert(
      fc.asyncProperty(appArb, platformArb, outcomesArb, async (app, platform, outcomes) => {
        const { m, p } = run(app, platform, outcomes);
        await expect(p).resolves.toBeDefined();
        expect(m.canOpenURL).not.toHaveBeenCalled();
      }),
    );
  });

  it('ok is true iff some openURL resolved', async () => {
    await fc.assert(
      fc.asyncProperty(appArb, platformArb, outcomesArb, async (app, platform, outcomes) => {
        const { m, p } = run(app, platform, outcomes);
        const res = await p;
        const n = expectedTargets(app, platform).length;
        const anySuccess = outcomes.slice(0, n).some((o) => o === 'resolve');
        expect(res.ok).toBe(anySuccess);
        void m;
      }),
    );
  });

  it('follows fallback order, skips empty targets, stops after first success', async () => {
    await fc.assert(
      fc.asyncProperty(appArb, platformArb, outcomesArb, async (app, platform, outcomes) => {
        const { m, p } = run(app, platform, outcomes);
        await p;
        const targets = expectedTargets(app, platform);
        const firstOk = outcomes.slice(0, targets.length).findIndex((o) => o === 'resolve');
        const expected = firstOk >= 0 ? targets.slice(0, firstOk + 1) : targets;
        expect(m.calls).toEqual(expected);
      }),
    );
  });

  it('returns store-unavailable message when all targets are empty', async () => {
    await fc.assert(
      fc.asyncProperty(platformArb, outcomesArb, fc.stringMatching(/^[A-Z][a-z]{2,8}$/), async (platform, outcomes, name) => {
        const app: ProductApp = { id: 'x', name, androidPackage: '', iosScheme: null, playStoreUrl: null, appStoreUrl: null };
        const { p } = run(app, platform, outcomes);
        expect(await p).toEqual({ ok: false, message: `Tautan toko untuk ${name} belum tersedia.` });
      }),
    );
  });

  it('returns cannot-open message when targets exist but all fail', async () => {
    await fc.assert(
      fc.asyncProperty(
        appArb.filter((a) => a.name.length > 0),
        platformArb,
        fc.constantFrom<Outcome>('reject', 'throw'),
        async (app, platform, o) => {
          fc.pre(expectedTargets(app, platform).length > 0);
          const { p } = run(app, platform, Array(6).fill(o));
          expect(await p).toEqual({ ok: false, message: `Tidak dapat membuka ${app.name}.` });
        },
      ),
    );
  });
});
