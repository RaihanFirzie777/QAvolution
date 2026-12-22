// Phase 11 Part 2 task 21.1 (Requirement 13.1 sampai 13.4): tes sumber untuk dropdown Collaborator, kamus id dan en, dan
// penyambungan ke Detail project, halaman testing, StoreProvider, alur import, dan putaran sinkronisasi.
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../i18n/locales';
import collab from '../../i18n/locales/collab';

const SRC = path.resolve(__dirname, '..', '..');
const read = (...parts: string[]): string => fs.readFileSync(path.join(SRC, ...parts), 'utf8');

const list = read('components', 'CollaboratorList.tsx');
const detail = read('screens', 'ProjectDetailScreen.tsx');
const run = read('screens', 'scenario', 'ScenarioRunScreen.tsx');
const importScreen = read('screens', 'scenario', 'ScenarioShareImportScreen.tsx');
const store = read('store', 'StoreProvider.tsx');
const engine = read('store', 'sharedSyncEngine.ts');
const hook = read('hooks', 'useCollaboratorRefresh.ts');
const shareStore = read('store', 'scenarioShare.ts');

const placeholders = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();

describe('kamus Collaborator (id dan en)', () => {
  it('kunci id dan en identik, tidak kosong, dengan placeholder yang sama', () => {
    expect(Object.keys(collab.id).sort()).toEqual(Object.keys(collab.en).sort());
    for (const key of Object.keys(collab.id) as Array<keyof typeof collab.id>) {
      expect(collab.id[key].trim()).not.toBe('');
      expect(collab.en[key].trim()).not.toBe('');
      expect(placeholders(collab.id[key])).toEqual(placeholders(collab.en[key]));
    }
  });

  it('terdaftar di kamus gabungan', () => {
    for (const key of Object.keys(collab.id)) {
      expect(DICT.id[key]).toBe((collab.id as Record<string, string>)[key]);
      expect(DICT.en[key]).toBe((collab.en as Record<string, string>)[key]);
    }
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });

  it('judul dan teks utama sesuai kebutuhan', () => {
    expect(DICT.id['collab.title']).toBe('Collaborator');
    expect(DICT.en['collab.title']).toBe('Collaborators');
    expect(DICT.id['collab.empty']).toBe('Belum ada collaborator');
    expect(DICT.id['collab.noEdits']).toBe('Belum ada perubahan');
    expect(DICT.id['collab.joined']).toBe('Bergabung {time}');
    expect(DICT.id['collab.lastEdit']).toBe('Terakhir mengubah SC Page: {time}');
    expect(DICT.id['collab.edits.many']).toBe('{n} perubahan');
    expect(DICT.id['collab.role.creator']).toBe('Pembuat');
    expect(DICT.id['collab.others']).toBe('Lainnya');
  });
});

describe('CollaboratorList', () => {
  it('header berupa tombol dengan keadaan expanded, tertutup bawaan, dan memuat jumlah', () => {
    expect(list).toMatch(/useState\(false\)/);
    expect(list).toMatch(/accessibilityRole="button"/);
    expect(list).toMatch(/accessibilityState=\{\{ expanded \}\}/);
    expect(list).toMatch(/t\('collab\.header', \{ n: summary\.count \}\)/);
    expect(list).toMatch(/t\('collab\.toggleA11y'/);
  });

  it('hanya tampil untuk project yang punya halaman SC, dan memakai fungsi murni tampilan', () => {
    expect(list).toMatch(/if \(!summary\.visible\) return null;/);
    expect(list).toMatch(/collaboratorSummary\(project\)/);
    expect(list).toMatch(/collaboratorRows\(project\)/);
  });

  it('isi: nama, PN, peran, bergabung, terakhir mengubah dengan jumlah, belum ada perubahan, Lainnya, kosong, pengubah terakhir', () => {
    for (const key of [
      'collab.pn',
      'collab.joined',
      'collab.lastEdit',
      'collab.noEdits',
      'collab.others',
      'collab.empty',
      'collab.lastEditor',
      'collab.lastEditorAt',
    ]) {
      expect(list).toContain(`'${key}'`);
    }
    expect(list).toMatch(/collab\.role\.\$\{row\.role\}/);
    expect(list).toMatch(/editCountKey\(row\.editCount\)/);
    expect(list).toMatch(/row\.editState === 'edited'/);
    expect(list).toMatch(/row\.editState === 'none'/);
  });

  it('satu elemen akar dan tidak membungkus CoachTarget sendiri (pembungkus dipasang pemanggil, task 25.1)', () => {
    expect(list).not.toMatch(/<CoachTarget|import .*CoachTarget/);
    // Satu <View style={s.wrap}> sebagai akar, dikembalikan langsung dari komponen.
    expect(list.match(/<View style=\{s\.wrap\}>/g)).toHaveLength(1);
    expect(list).toMatch(/return \(\s*<View style=\{s\.wrap\}>/);
  });

  it('tidak memuat teks tetap dan tidak mengubah berkas terkunci', () => {
    expect(list).not.toMatch(/>\s*(Collaborator|Belum ada)/);
    expect(list).not.toMatch(/constants\/theme/);
  });
});

describe('penyambungan layar', () => {
  it('Detail project: dropdown setelah tombol Bagikan, penyegaran satu kali saat dibuka, dibungkus CoachTarget pd.collab', () => {
    expect(detail).toMatch(/import CollaboratorList from '\.\.\/components\/CollaboratorList'/);
    expect(detail).toMatch(/import \{ useCollaboratorRefresh \} from '\.\.\/hooks\/useCollaboratorRefresh'/);
    expect(detail).toMatch(/useCollaboratorRefresh\(projectId, session\)/);
    expect(detail).toMatch(/<CollaboratorList projectId=\{projectId\} \/>/);
    expect(detail.indexOf('<CollaboratorList')).toBeGreaterThan(detail.indexOf('<ShareProjectButton'));
    expect(detail).toMatch(/<CoachTarget id="pd\.collab">\s*<CollaboratorList projectId=\{projectId\} \/>\s*<\/CoachTarget>/);
    // Hook dipanggil sebelum return awal (aturan hook).
    expect(detail.indexOf('useCollaboratorRefresh(projectId, session)')).toBeLessThan(detail.indexOf('if (!project) {'));
  });

  it('halaman testing: dropdown tepat setelah tombol Bagikan di kartu yang sama', () => {
    expect(run).toMatch(/import CollaboratorList from '\.\.\/\.\.\/components\/CollaboratorList'/);
    expect(run).toMatch(/displayName=\{testerDisplayName \?\? undefined\}\s*\/>\s*<CollaboratorList projectId=\{project\.id\} \/>/);
  });

  it('hook penyegaran: hanya Pembuat (shouldRefreshCollaboratorsOnOpen), satu pembacaan, tanpa timer', () => {
    expect(hook).toMatch(/shouldRefreshCollaboratorsOnOpen\(project\)/);
    expect(hook).toMatch(/refresh\(projectId, current\)/);
    expect(hook).not.toMatch(/setInterval|setTimeout|createSyncScheduler/);
  });
});

describe('StoreProvider: aksi collaborator', () => {
  it('tipe aksi', () => {
    expect(store).toMatch(
      /setProjectCollaborators: \(\s*projectId: string,\s*list: ProjectCollaborator\[\],\s*at: string,\s*extra\?: CollaboratorCacheExtra,?\s*\) => void/,
    );
    expect(store).toMatch(
      /registerSelfCollaborator: \(\s*projectId: string,\s*session: Session,\s*displayName\?: string \| null,?\s*(?:asCreator\?: boolean,?\s*)?\) => Promise<RecordSelfOutcome>/,
    );
    expect(store).toMatch(/refreshCollaborators: \(projectId: string, session: Session\) => Promise<CollabRefreshOutcome>/);
  });

  it('terdaftar di value dan dependensi useMemo', () => {
    for (const name of ['setProjectCollaborators', 'registerSelfCollaborator', 'refreshCollaborators']) {
      expect(store.match(new RegExp(`^\\s+${name},$`, 'gm'))).toHaveLength(2);
    }
  });

  it('memakai fungsi murni store, satu pembacaan per project, dan nama dari BRIAM hanya bila tidak diberikan', () => {
    expect(store).toMatch(/setProjectCollaboratorsCommand\(s, projectId, list, at, extra\)/);
    expect(store).toMatch(/refreshingCollabRef\.current\.get\(projectId\)/);
    expect(store).toMatch(/refreshProjectCollaborators\(projectId, \{/);
    expect(store).toMatch(/recordSelfAsCollaborator\(\s*projectId,\s*\{ pn: session\.personalNumber, name(?:, \.\.\.\(asCreator === true && \{ asCreator: true \}\))? \}/);
    expect(store).toMatch(/if \(displayName === undefined\) \{\s*try \{\s*name = \(\(await fetchDisplayName\(session\.tokenId\)\)/);
  });

  it('putaran sinkronisasi dan bagikan menerima penyimpan cache', () => {
    expect(store).toMatch(/setCollaborators: setProjectCollaborators,\s*self: collabSelfOf\(session\),\s*\}\)\.finally/);
    expect(store).toMatch(/fetchDisplayName: \(\) => fetchDisplayName\(session\.tokenId\),\s*setCollaborators: setProjectCollaborators,/);
    expect(store).toMatch(/syncSharedProjectCore\(projectId,/);
  });
});

describe('alur import dan bagikan', () => {
  it('import: pencatatan setelah project terbuat, hanya untuk project baru, di latar belakang, kegagalan ditelan', () => {
    const createAt = importScreen.indexOf('createProjectFromSharedPage({');
    const registerAt = importScreen.search(/registerSelfCollaborator\(\s*created\.projectId,\s*session,/);
    const openedAt = importScreen.indexOf('onOpened(created.projectId, created.existing)');
    expect(createAt).toBeGreaterThan(-1);
    expect(registerAt).toBeGreaterThan(createAt);
    expect(openedAt).toBeGreaterThan(registerAt);
    expect(importScreen).toMatch(/if \(!created\.existing\) void registerSelfCollaborator\(\s*created\.projectId,\s*session,[^;]*?\)\.catch\(\(\) => undefined\)/);
    // Setelah penolakan project (created.ok false) tidak ada pencatatan.
    expect(importScreen.indexOf('if (!created.ok)')).toBeLessThan(registerAt);
    expect(importScreen.match(/createProjectFromSharedPage\(/g)).toHaveLength(1);
  });

  it('bagikan: Pembuat dicatat setelah kode tersimpan dan sebelum qav.meta, hanya mode ensure, hasil diabaikan', () => {
    const codeAt = shareStore.indexOf('deps.setShareCode(projectId, code)');
    const recordAt = shareStore.indexOf('await recordSelfAsCollaborator(projectId, creator,');
    const metaAt = shareStore.indexOf('await writeMeta(');
    expect(codeAt).toBeGreaterThan(-1);
    expect(recordAt).toBeGreaterThan(codeAt);
    expect(metaAt).toBeGreaterThan(recordAt);
    expect(shareStore).toMatch(/if \(mode === 'ensure' && !\(latest\.collaborators \?\? \[\]\)\.some\(\(c\) => c\.pn === pn\)\)/);
    expect(shareStore).not.toMatch(/const \w+ = await recordSelfAsCollaborator/);
  });

  it('sinkronisasi: collaborator disegarkan sekali per putaran, opsional, dan tidak mengubah status changed', () => {
    expect(engine).toMatch(/setCollaborators\?: CollabSink/);
    expect(engine).toMatch(/collab\?: CollabRefreshOutcome/);
    expect(engine.match(/refreshProjectCollaborators\(/g)).toHaveLength(1);
    expect(engine).toMatch(/if \(deps\.setCollaborators\) \{/);
    expect(engine).toMatch(/changed: toApply\.length > 0 \|\| contentApplied > 0 \|\| conflicts\.length > 0 \|\| contentDiffs\.length > 0/);
  });
});
