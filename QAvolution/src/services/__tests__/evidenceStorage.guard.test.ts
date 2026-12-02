import { createEvidenceStorage, type EvidenceFs } from '../evidenceStorage';

// Feature: phase7-workspace-defect-navigation, Decision D6: remove hanya menghapus file di folder evidence.
// Fake EvidenceFs memakai jest.fn agar panggilan delete bisa dihitung.

const DOCS = 'file:///docs/';

function makeFs(
  documentDirectory: string | null,
  deleteImpl: (uri: string) => Promise<void> = async () => undefined,
): { fs: EvidenceFs; del: jest.Mock<Promise<void>, [string]> } {
  const del = jest.fn<Promise<void>, [string]>(deleteImpl);
  const fs: EvidenceFs = {
    documentDirectory,
    makeDirectory: jest.fn(async () => undefined),
    copy: jest.fn(async () => undefined),
    delete: del,
    exists: jest.fn(async () => true),
  };
  return { fs, del };
}

describe('createEvidenceStorage.remove guard (D6)', () => {
  it('uri di luar folder evidence tidak memicu delete', async () => {
    const { fs, del } = makeFs(DOCS);
    const storage = createEvidenceStorage(fs, () => 'x');

    await storage.remove('file:///docs/other.jpg');
    await storage.remove('file:///cache/a.jpg');
    await storage.remove('file:///docs/evidencex/a.jpg');

    expect(del).not.toHaveBeenCalled();
  });

  it('uri di dalam folder evidence memicu tepat satu delete dengan uri yang sama', async () => {
    const { fs, del } = makeFs(DOCS);
    const storage = createEvidenceStorage(fs, () => 'x');
    const uri = 'file:///docs/evidence/EV1.jpg';

    await storage.remove(uri);

    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith(uri);
  });

  it('documentDirectory null tidak memicu delete', async () => {
    const { fs, del } = makeFs(null);
    const storage = createEvidenceStorage(fs, () => 'x');

    await storage.remove('file:///docs/evidence/EV1.jpg');

    expect(del).not.toHaveBeenCalled();
  });

  it('uri dengan segmen ".." tidak memicu delete', async () => {
    const { fs, del } = makeFs(DOCS);
    const storage = createEvidenceStorage(fs, () => 'x');

    await storage.remove('file:///docs/evidence/../secret.jpg');
    await storage.remove('file:///docs/evidence/sub/../../other.jpg');

    expect(del).not.toHaveBeenCalled();
  });

  it('remove tidak melempar bila delete melempar', async () => {
    const { fs, del } = makeFs(DOCS, async () => {
      throw new Error('disk error');
    });
    const storage = createEvidenceStorage(fs, () => 'x');

    await expect(storage.remove('file:///docs/evidence/EV1.jpg')).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledTimes(1);
  });
});
