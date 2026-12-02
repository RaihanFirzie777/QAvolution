import fc from 'fast-check';
import {
  createEvidenceStorage,
  EVIDENCE_MESSAGES,
  isEvidencePath,
  type EvidenceFs,
} from '../evidenceStorage';

// Feature: phase6-test-overlay, Property 6: Evidence paths stay inside the evidence folder
// **Validates: Requirements 5.4, 6.2**

const dirArb = fc.stringMatching(/^[a-z0-9]{1,8}$/).map((s) => `file:///data/${s}/`);
const segArb = fc.stringMatching(/^[A-Za-z0-9_.-]{1,8}$/).filter((s) => s !== '..');
const restArb = fc.array(segArb, { minLength: 1, maxLength: 4 }).map((a) => a.join('/'));
const sepArb = fc.constantFrom('/', '\\');

function makeSpyFs(documentDirectory: string | null, existing: boolean) {
  const calls: string[] = [];
  const fs: EvidenceFs = {
    documentDirectory,
    async makeDirectory() {
      calls.push('makeDirectory');
    },
    async copy() {
      calls.push('copy');
    },
    async delete() {
      calls.push('delete');
    },
    async exists() {
      calls.push('exists');
      return existing;
    },
  };
  return { fs, calls };
}

describe('Property 6: Evidence paths stay inside the evidence folder', () => {
  it('accepts any path under <documentDirectory>/evidence/ without a ".." segment', () => {
    fc.assert(
      fc.property(dirArb, restArb, (dir, rest) => {
        expect(isEvidencePath(`${dir}evidence/${rest}`, dir)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects paths outside the evidence folder', () => {
    fc.assert(
      fc.property(dirArb, restArb, fc.string({ maxLength: 30 }), (dir, rest, other) => {
        // di documentDirectory tetapi bukan di evidence/
        expect(isEvidencePath(`${dir}other/${rest}`, dir)).toBe(false);
        // folder lain dengan awalan mirip
        expect(isEvidencePath(`${dir}evidence-x/${rest}`, dir)).toBe(false);
        expect(isEvidencePath(`file:///elsewhere/evidence/${rest}`, dir)).toBe(false);
        // tanpa documentDirectory
        expect(isEvidencePath(`${dir}evidence/${rest}`, null)).toBe(false);
        // string bebas: true hanya bila memenuhi aturan referensi
        const expected = other.startsWith(`${dir}evidence/`) && !other.split(/[\\/]/).includes('..');
        expect(isEvidencePath(other, dir)).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects paths that contain a ".." segment anywhere after evidence/', () => {
    fc.assert(
      fc.property(dirArb, fc.array(segArb, { maxLength: 2 }), fc.array(segArb, { maxLength: 2 }), sepArb, (dir, pre, post, sep) => {
        const uri = `${dir}evidence/${[...pre, '..', ...post].join(sep)}`;
        expect(isEvidencePath(uri, dir)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('registerExisting rejects invalid uris without calling the file system', async () => {
    const invalidArb = fc.oneof(
      fc.tuple(dirArb, restArb).map(([d, r]) => ({ dir: d, uri: `${d}other/${r}` })),
      fc.tuple(dirArb, restArb).map(([d, r]) => ({ dir: d, uri: `file:///elsewhere/evidence/${r}` })),
      fc.tuple(dirArb, restArb, sepArb).map(([d, r, s]) => ({ dir: d, uri: `${d}evidence/${r}${s}..${s}x` })),
      fc.tuple(dirArb, fc.string({ maxLength: 30 })).filter(([d, u]) => !isEvidencePath(u, d)).map(([d, u]) => ({ dir: d, uri: u })),
    );
    await fc.assert(
      fc.asyncProperty(invalidArb, fc.boolean(), async ({ dir, uri }, existing) => {
        const { fs, calls } = makeSpyFs(dir, existing);
        const res = await createEvidenceStorage(fs, () => 'id').registerExisting(uri);
        expect(res).toEqual({ ok: false, message: EVIDENCE_MESSAGES.invalidPath });
        expect(calls).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  it('registerExisting with a null documentDirectory rejects without touching the file system', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 40 }), async (uri) => {
        const { fs, calls } = makeSpyFs(null, true);
        const res = await createEvidenceStorage(fs, () => 'id').registerExisting(uri);
        expect(res.ok).toBe(false);
        expect(calls).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  it('registerExisting accepts valid existing paths without copying', async () => {
    await fc.assert(
      fc.asyncProperty(dirArb, restArb, async (dir, rest) => {
        const uri = `${dir}evidence/${rest}`;
        const { fs, calls } = makeSpyFs(dir, true);
        const res = await createEvidenceStorage(fs, () => 'id').registerExisting(uri);
        expect(res).toEqual({ ok: true, uri });
        expect(calls).not.toContain('copy');
        expect(calls).not.toContain('makeDirectory');
      }),
      { numRuns: 100 },
    );
  });
});
