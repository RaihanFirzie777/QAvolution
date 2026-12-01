import fc from 'fast-check';
import { createEvidenceStorage, EVIDENCE_MESSAGES, type EvidenceFs } from '../evidenceStorage';

function makeFs(
  documentDirectory: string,
  fail: { makeDir: boolean; copy: boolean; exists: boolean; del: boolean },
) {
  const files = new Set<string>();
  const fs: EvidenceFs = {
    documentDirectory,
    async makeDirectory() {
      if (fail.makeDir) throw new Error('mkdir');
    },
    async copy(_from, to) {
      if (fail.copy) throw new Error('copy');
      files.add(to);
    },
    async delete(uri) {
      if (fail.del) throw new Error('delete');
      files.delete(uri);
    },
    async exists(uri) {
      if (fail.exists) throw new Error('exists');
      return files.has(uri);
    },
  };
  return { fs, files };
}

const dirArb = fc
  .stringMatching(/^[a-z0-9]{1,8}$/)
  .map((s) => `file:///data/${s}/`);
const sourceArb = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.tuple(fc.stringMatching(/^[a-z0-9]{1,8}$/), fc.stringMatching(/^[a-zA-Z0-9]{0,7}$/)).map(
    ([n, e]) => `file:///cache/${n}.${e}`,
  ),
);
const idArb = fc.stringMatching(/^[A-Za-z0-9]{1,12}$/);
const typeArb = fc.constantFrom<'image' | 'video'>('image', 'video');
const noFail = { makeDir: false, copy: false, exists: false, del: false };

describe('Property 16: Evidence storage with a fake file system', () => {
  // Feature: phase4-scenario-testing, Property 16: Evidence storage with a fake file system
  // **Validates: Requirements 6.5, 6.6, 6.10, 10.6**
  it('success yields a uri under documentDirectory/evidence/ and the fs holds the copy', async () => {
    await fc.assert(
      fc.asyncProperty(dirArb, sourceArb, idArb, typeArb, async (dir, src, id, type) => {
        const { fs, files } = makeFs(dir, noFail);
        const res = await createEvidenceStorage(fs, () => id).importMedia(src, type);
        expect(res.ok).toBe(true);
        if (res.ok) {
          expect(res.uri.startsWith(`${dir}evidence/`)).toBe(true);
          expect(files.has(res.uri)).toBe(true);
          expect(files.size).toBe(1);
          expect(await createEvidenceStorage(fs, () => id).exists(res.uri)).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase4-scenario-testing, Property 16: Evidence storage with a fake file system
  it('a throwing copy or makeDirectory gives ok:false with the message and leaves no file', async () => {
    await fc.assert(
      fc.asyncProperty(
        dirArb,
        sourceArb,
        idArb,
        typeArb,
        fc.constantFrom('makeDir', 'copy'),
        async (dir, src, id, type, which) => {
          const { fs, files } = makeFs(dir, {
            ...noFail,
            makeDir: which === 'makeDir',
            copy: which === 'copy',
          });
          const res = await createEvidenceStorage(fs, () => id).importMedia(src, type);
          expect(res).toEqual({ ok: false, message: EVIDENCE_MESSAGES.saveFailed });
          expect(files.size).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: phase4-scenario-testing, Property 16: Evidence storage with a fake file system
  it('remove and exists never throw, even when the fs throws', async () => {
    await fc.assert(
      fc.asyncProperty(
        dirArb,
        fc.string({ maxLength: 40 }),
        fc.boolean(),
        fc.boolean(),
        async (dir, uri, failExists, failDel) => {
          const { fs } = makeFs(dir, { ...noFail, exists: failExists, del: failDel });
          const storage = createEvidenceStorage(fs, () => 'x');
          await expect(storage.remove(uri)).resolves.toBeUndefined();
          const e = await storage.exists(uri);
          expect(typeof e).toBe('boolean');
          if (failExists) expect(e).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
