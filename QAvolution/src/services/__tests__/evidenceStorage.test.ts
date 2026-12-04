import {
  createEvidenceStorage,
  EVIDENCE_MESSAGES,
  type EvidenceFs,
} from '../evidenceStorage';

export interface FakeFs extends EvidenceFs {
  files: Set<string>;
  dirs: Set<string>;
}

export function makeFakeFs(
  documentDirectory: string | null,
  opts: { failMakeDir?: boolean; failCopy?: boolean; failExists?: boolean; failDelete?: boolean } = {},
): FakeFs {
  const files = new Set<string>();
  const dirs = new Set<string>();
  return {
    files,
    dirs,
    documentDirectory,
    async makeDirectory(uri) {
      if (opts.failMakeDir) throw new Error('mkdir');
      dirs.add(uri);
    },
    async copy(_from, to) {
      if (opts.failCopy) throw new Error('copy');
      files.add(to);
    },
    async delete(uri) {
      if (opts.failDelete) throw new Error('delete');
      files.delete(uri);
    },
    async exists(uri) {
      if (opts.failExists) throw new Error('exists');
      return files.has(uri);
    },
  };
}

describe('evidenceStorage', () => {
  it('copies media into documentDirectory/evidence/<id>.<ext>', async () => {
    const fs = makeFakeFs('file:///docs/');
    const storage = createEvidenceStorage(fs, () => 'EV1');
    const res = await storage.importMedia('file:///cache/photo.PNG?x=1', 'image');
    expect(res).toEqual({ ok: true, uri: 'file:///docs/evidence/EV1.png' });
    expect(fs.files.has('file:///docs/evidence/EV1.png')).toBe(true);
    expect(fs.dirs.has('file:///docs/evidence/')).toBe(true);
  });

  it('falls back to jpg for images and mp4 for videos without a usable extension', async () => {
    const fs = makeFakeFs('file:///docs');
    const storage = createEvidenceStorage(fs, () => 'E');
    const a = await storage.importMedia('file:///cache/noext', 'image');
    const b = await storage.importMedia('file:///cache/clip.toolongext', 'video');
    expect(a).toEqual({ ok: true, uri: 'file:///docs/evidence/E.jpg' });
    expect(b).toEqual({ ok: true, uri: 'file:///docs/evidence/E.mp4' });
  });

  it('fails with the storage message when documentDirectory is null', async () => {
    const fs = makeFakeFs(null);
    const storage = createEvidenceStorage(fs, () => 'EV1');
    const res = await storage.importMedia('file:///cache/a.jpg', 'image');
    expect(res).toEqual({ ok: false, message: 'Penyimpanan perangkat tidak tersedia.' });
    expect(fs.files.size).toBe(0);
  });

  it('stores nothing and reports an Indonesian message when copy throws', async () => {
    const fs = makeFakeFs('file:///docs/', { failCopy: true });
    const storage = createEvidenceStorage(fs, () => 'EV1');
    const res = await storage.importMedia('file:///cache/a.jpg', 'image');
    expect(res).toEqual({ ok: false, message: EVIDENCE_MESSAGES.saveFailed });
    expect(fs.files.size).toBe(0);
  });

  it('reports a failure when makeDirectory throws', async () => {
    const fs = makeFakeFs('file:///docs/', { failMakeDir: true });
    const storage = createEvidenceStorage(fs, () => 'EV1');
    const res = await storage.importMedia('file:///cache/a.jpg', 'image');
    expect(res.ok).toBe(false);
    expect(fs.files.size).toBe(0);
  });

  it('remove of a missing file does not throw, and remove deletes an existing file', async () => {
    const fs = makeFakeFs('file:///docs/');
    const storage = createEvidenceStorage(fs, () => 'EV1');
    await expect(storage.remove('file:///docs/evidence/none.jpg')).resolves.toBeUndefined();
    const res = await storage.importMedia('file:///cache/a.jpg', 'image');
    if (!res.ok) throw new Error('unexpected');
    await storage.remove(res.uri);
    expect(await storage.exists(res.uri)).toBe(false);
  });

  it('remove swallows a throwing delete', async () => {
    const fs = makeFakeFs('file:///docs/', { failDelete: true });
    const storage = createEvidenceStorage(fs, () => 'EV1');
    await expect(storage.remove('x')).resolves.toBeUndefined();
  });

  it('exists returns false when the fs throws', async () => {
    const fs = makeFakeFs('file:///docs/', { failExists: true });
    const storage = createEvidenceStorage(fs, () => 'EV1');
    await expect(storage.exists('x')).resolves.toBe(false);
  });
});

describe('evidenceStorage.size', () => {
  it('returns the port size, null without the port, and null when the port throws', async () => {
    const base = makeFakeFs('file:///docs/');
    const withSize = createEvidenceStorage(
      { ...base, size: async (uri) => (uri.endsWith('empty.jpg') ? 0 : 614_400) },
      () => 'E',
    );
    expect(await withSize.size('file:///docs/evidence/a.jpg')).toBe(614_400);
    expect(await withSize.size('file:///docs/evidence/empty.jpg')).toBe(0);
    expect(await createEvidenceStorage(base, () => 'E').size('file:///docs/evidence/a.jpg')).toBeNull();
    const failing = createEvidenceStorage(
      {
        ...base,
        size: async () => {
          throw new Error('info');
        },
      },
      () => 'E',
    );
    expect(await failing.size('file:///docs/evidence/a.jpg')).toBeNull();
  });
});
