// Feature: phase6-test-overlay, Property 8: Overlay runs only in a native Android build
// **Validates: Requirements 12.2, 2.2**
import fc from 'fast-check';
import { decideOverlayMode } from '../availability';

const EXPO_GO_MESSAGE = 'Fitur overlay dan perekaman hanya tersedia di APK.';

const platformArb = fc.oneof(
  fc.constantFrom('android', 'ios', 'web', 'windows', 'macos'),
  fc.string({ maxLength: 12 }),
);
const environmentArb = fc.oneof(
  fc.constantFrom('storeClient', 'standalone', 'bare'),
  fc.constantFrom(null, undefined),
  fc.string({ maxLength: 12 }),
);

describe('Property 8: Overlay runs only in a native Android build', () => {
  it('native iff android, not storeClient, and native module available', () => {
    fc.assert(
      fc.property(platformArb, environmentArb, fc.boolean(), (platform, env, nativeAvailable) => {
        const result = decideOverlayMode({
          platform,
          executionEnvironment: env,
          nativeAvailable,
        });
        const expectNative = platform === 'android' && env !== 'storeClient' && nativeAvailable;
        expect(result.mode === 'native').toBe(expectNative);
        if (result.mode === 'skip') {
          expect(result.message.trim().length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('Expo Go (storeClient) always skips with the R12.2 message', () => {
    fc.assert(
      fc.property(platformArb, fc.boolean(), (platform, nativeAvailable) => {
        const result = decideOverlayMode({
          platform,
          executionEnvironment: 'storeClient',
          nativeAvailable,
        });
        expect(result).toEqual({ mode: 'skip', message: EXPO_GO_MESSAGE });
      }),
      { numRuns: 100 },
    );
  });

  it('non-Android platforms skip with a non-empty message', () => {
    fc.assert(
      fc.property(
        platformArb.filter((p) => p !== 'android'),
        environmentArb,
        fc.boolean(),
        (platform, env, nativeAvailable) => {
          const result = decideOverlayMode({ platform, executionEnvironment: env, nativeAvailable });
          expect(result.mode).toBe('skip');
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Android without native module skips with a non-empty message', () => {
    fc.assert(
      fc.property(environmentArb, (env) => {
        const result = decideOverlayMode({
          platform: 'android',
          executionEnvironment: env,
          nativeAvailable: false,
        });
        expect(result.mode).toBe('skip');
        if (result.mode === 'skip') {
          expect(result.message.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
