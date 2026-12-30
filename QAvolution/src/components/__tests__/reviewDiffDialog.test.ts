// Phase 11 task 6.1: dialog selisih TC saat Approve project tertaut (pemeriksaan sumber ringan dan kunci locale).
// Validates: Requirements 2.2, 2.3, 2.4
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const KEYS = [
  'sc.review.diff.title',
  'sc.review.diff.message',
  'sc.review.diff.followRemote',
  'sc.review.diff.keepLocal',
  'sc.review.diff.cancel',
] as const;

describe('kunci locale dialog selisih TC', () => {
  it.each(['id', 'en'] as const)('semua kunci ada dan tidak kosong di %s', (lang) => {
    for (const key of KEYS) {
      const value = (DICT[lang] as Record<string, string>)[key];
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('judul dan label aksi sesuai teks yang diminta (id)', () => {
    expect(DICT.id['sc.review.diff.title']).toBe('Daftar TC berbeda dengan halaman SC');
    expect(DICT.id['sc.review.diff.followRemote']).toBe('Ikuti Confluence');
    expect(DICT.id['sc.review.diff.keepLocal']).toBe('Tautkan tanpa mengubah TC');
  });

  it('ringkasan menyisipkan tiga jumlah di id dan en', () => {
    for (const lang of ['id', 'en'] as const) {
      const msg = (DICT[lang] as Record<string, string>)['sc.review.diff.message'];
      for (const placeholder of ['{nameDiffers}', '{localOnly}', '{remoteOnly}']) expect(msg).toContain(placeholder);
    }
  });

  it('kunci id dan en identik', () => {
    expect(Object.keys(DICT.id).sort()).toEqual(Object.keys(DICT.en).sort());
  });

  // Phase 13 Draft Redesign (Requirement 94.7): pemetaan alasan pindah dari layar Review ke hook useApproveDraft.
  it('pesan "SC sudah ada" (scDuplicate) tetap ada hanya untuk balapan create', () => {
    // Kunci dipakai useApproveDraft untuk reason duplicate; alasannya hanya dikirim createScSkeleton saat create ditolak.
    expect(read('hooks/useApproveDraft.ts')).toMatch(/case 'duplicate':\s*return t\('sc\.err\.scDuplicate'\)/);
    expect(read('store/scenarioApproval.ts')).not.toMatch(/reason: 'duplicate'/);
  });
});

// Phase 13 Draft Redesign (Requirement 94.4, 94.7): dialog selisih dirender editor Draft; logikanya di useApproveDraft.
describe('Editor Draft memakai dialog pilihan', () => {
  const screen = read('screens/scenario/ScenarioEditorScreen.tsx');
  const hook = read('hooks/useApproveDraft.ts');

  it('menampilkan ChoiceDialog dengan judul, ringkasan, dua aksi, dan Batal', () => {
    expect(screen).toMatch(/import ChoiceDialog from '..\/..\/components\/ChoiceDialog'/);
    expect(screen).toMatch(/<ChoiceDialog\s+visible=\{approve\.review !== null\}/);
    for (const key of KEYS) expect(screen).toContain(`'${key}'`);
  });

  it('needsReview membuka dialog dan tidak menampilkan galat', () => {
    expect(hook).toMatch(/res\.reason === 'needsReview'\) \{\s*haptic\.warning\(\);\s*setReview\(res\.review\);\s*return;/);
  });

  it('pilihan memanggil ulang approve dengan decision, Batal hanya menutup dialog', () => {
    expect(hook).toMatch(/approveProjectWithSc\(projectId, session, decision\)/);
    expect(hook).toMatch(/const decide = \(decision: ApprovalDecision\) => \{\s*setReview\(null\);\s*void run\(decision\);/);
    expect(screen).toMatch(/approve\.decide\('followRemote'\)/);
    expect(screen).toMatch(/approve\.decide\('keepLocal'\)/);
    expect(screen).toContain('onCancel={approve.dismissReview}');
    expect(hook).toContain('dismissReview: () => setReview(null)');
  });

  it('alur yang sama dengan approve biasa: onApproved dipanggil dengan scLinked', () => {
    expect(hook).toMatch(/onApproved\(approved\.message, approved\.scCreated, approved\.scLinked\)/);
    expect(read('screens/scenario/ScenarioFlow.tsx')).toMatch(/scLinked/);
  });
});

describe('ChoiceDialog', () => {
  const dialog = read('components/ChoiceDialog.tsx');

  it('bergaya sama dengan ConfirmDialog dan tidak tertutup lewat sentuhan di luar kartu', () => {
    const confirm = read('components/ConfirmDialog.tsx');
    for (const part of ['overlay: { flex: 1, justifyContent', 'borderRadius: radius.xl', 'statusBarTranslucent']) {
      expect(dialog).toContain(part);
      expect(confirm).toContain(part);
    }
    expect(dialog).toContain('onRequestClose');
  });
});
