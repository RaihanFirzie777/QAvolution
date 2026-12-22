import fc from 'fast-check';
import { pickMedia } from '../mediaPicker';
import type { PickerPort, PickSource } from '../mediaPicker';

// Feature: phase4-scenario-testing, Property 17: Media picker with a fake port
// **Validates: Requirements 6.7, 6.8, 6.9**

const DENIED_MESSAGE = 'Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence.';

type LaunchResult = Awaited<ReturnType<PickerPort['launch']>>;

function makePort(granted: boolean, launchResult: LaunchResult) {
  const calls: string[] = [];
  const port: PickerPort = {
    async requestPermission(source) {
      calls.push(`permission:${source}`);
      return granted;
    },
    async launch(source) {
      calls.push(`launch:${source}`);
      return launchResult;
    },
  };
  return { port, calls };
}

const sourceArb = fc.constantFrom<PickSource>('camera', 'gallery');
const assetArb = fc.record({
  uri: fc.string({ minLength: 1 }),
  type: fc.oneof(
    fc.constant<string | null | undefined>('video'),
    fc.constant<string | null | undefined>('image'),
    fc.constant<string | null | undefined>(null),
    fc.constant<string | null | undefined>(undefined),
  ),
});
const launchArb: fc.Arbitrary<LaunchResult> = fc.record(
  {
    canceled: fc.boolean(),
    assets: fc.array(assetArb, { maxLength: 3 }),
  },
  { requiredKeys: ['canceled'] },
);

describe('Property 17: media picker with a fake port', () => {
  it('denied permission returns the exact message and never launches', async () => {
    await fc.assert(
      fc.asyncProperty(sourceArb, launchArb, async (source, launchResult) => {
        const { port, calls } = makePort(false, launchResult);
        const result = await pickMedia(port, source);
        expect(result).toEqual({ status: 'denied', message: DENIED_MESSAGE });
        expect(calls).toEqual([`permission:${source}`]);
      }),
      { numRuns: 100 },
    );
  });

  it('granted permission: cancelled when canceled or no asset, else picked with the mapped type', async () => {
    await fc.assert(
      fc.asyncProperty(sourceArb, launchArb, async (source, launchResult) => {
        const { port, calls } = makePort(true, launchResult);
        const result = await pickMedia(port, source);
        expect(calls).toEqual([`permission:${source}`, `launch:${source}`]);
        const asset = launchResult.assets?.find((a) => a.type !== 'video');
        if (launchResult.canceled || !launchResult.assets?.length) {
          expect(result).toEqual({ status: 'cancelled' });
        } else if (!asset) {
          expect(result).toEqual({ status: 'rejected' });
        } else {
          expect(result).toEqual({
            status: 'picked',
            type: 'image',
            uri: asset.uri,
          });
        }
      }),
      { numRuns: 100 },
    );
  });
});

