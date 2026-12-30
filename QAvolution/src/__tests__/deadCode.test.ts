// Phase 13 Cleanup, Requirement 112: Modul_Mati dan Locale_Wizard sudah dihapus dan tidak dirujuk lagi.
// Daftar path di bawah hanya data; pemindaian impor mengecualikan berkas tes ini.
import * as fs from 'fs';
import * as path from 'path';
import { DICT, MODULES } from '../i18n/locales';

const SRC = path.resolve(__dirname, '..');
const APP_TSX = path.resolve(SRC, '..', 'App.tsx');
const SELF = path.resolve(__filename);

// Path relatif terhadap src (dengan ekstensi).
const DELETED_FILES = [
  'components/defect/DefectWizard.tsx',
  'components/defect/DefectInfoStep.tsx',
  'components/defect/DefectReviewStep.tsx',
  'components/defect/DefectSendStep.tsx',
  'components/defect/DefectDraftList.tsx',
  'components/JiraDiscoveryCard.tsx',
  'utils/defectReview.ts',
  'utils/defectSend.ts',
  'utils/jiraFieldFilter.ts',
  'services/gateway.ts',
  'store/testCaseStatus.ts',
  'utils/csvWriter.ts',
  'types/index.ts',
  'i18n/locales/defectWizardInfo.ts',
  'i18n/locales/defectWizardList.ts',
  'i18n/locales/defectWizardReview.ts',
  'i18n/locales/defectWizardSend.ts',
  'i18n/locales/defectWizardShell.ts',
];

const WIZARD_LOCALES = [
  'defectWizardInfo',
  'defectWizardList',
  'defectWizardReview',
  'defectWizardSend',
  'defectWizardShell',
];

const stripExt = (p: string): string => p.replace(/\.(tsx?|jsx?)$/, '');

// Target impor yang dilarang (tanpa ekstensi); `x/index` juga cocok dengan impor direktori `x`.
const FORBIDDEN = new Set<string>();
for (const f of DELETED_FILES) {
  const bare = stripExt(f);
  FORBIDDEN.add(bare);
  if (bare.endsWith('/index')) FORBIDDEN.add(bare.slice(0, -'/index'.length));
}

const SPECIFIER_PATTERNS: RegExp[] = [
  /\bfrom\s+['"]([^'"]+)['"]/g,
  /\bimport\s+['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
];

function collectSources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSources(full, out);
    else if (/\.tsx?$/.test(entry.name) && path.resolve(full) !== SELF) out.push(full);
  }
  return out;
}

function relativeSpecifiers(source: string): string[] {
  const specs: string[] = [];
  for (const re of SPECIFIER_PATTERNS) {
    for (const m of source.matchAll(re)) {
      if (m[1].startsWith('.')) specs.push(m[1]);
    }
  }
  return specs;
}

/** Resolve spesifier relatif terhadap direktori berkas pengimpor, hasilnya path relatif src tanpa ekstensi. */
function resolveSpecifier(importer: string, spec: string): string {
  const abs = path.resolve(path.dirname(importer), spec);
  return stripExt(path.relative(SRC, abs).split(path.sep).join('/'));
}

const FILES = [...collectSources(SRC), APP_TSX];

describe('dead code removal (Phase 13 Cleanup)', () => {
  it('scans a non-empty file list that includes App.tsx and excludes this test', () => {
    expect(FILES.length).toBeGreaterThan(10);
    expect(FILES).toContain(APP_TSX);
    expect(FILES.map((f) => path.resolve(f))).not.toContain(SELF);
  });

  it('resolver maps relative specifiers onto forbidden targets', () => {
    const importer = path.join(SRC, 'screens', 'Example.tsx');
    expect(FORBIDDEN.has(resolveSpecifier(importer, '../types'))).toBe(true);
    expect(FORBIDDEN.has(resolveSpecifier(importer, '../types/index'))).toBe(true);
    expect(FORBIDDEN.has(resolveSpecifier(APP_TSX, './src/utils/csvWriter'))).toBe(true);
    expect(FORBIDDEN.has(resolveSpecifier(importer, '../types/scenario'))).toBe(false);
  });

  it.each(DELETED_FILES)('%s does not exist on disk', (rel) => {
    expect(fs.existsSync(path.join(SRC, ...rel.split('/')))).toBe(false);
  });

  it('no source file in src or App.tsx imports a deleted module', () => {
    const offenders: string[] = [];
    for (const file of FILES) {
      const text = fs.readFileSync(file, 'utf8');
      for (const spec of relativeSpecifiers(text)) {
        const target = resolveSpecifier(file, spec);
        if (FORBIDDEN.has(target)) offenders.push(`${path.relative(SRC, file)} -> ${spec}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('MODULES has no wizard locale', () => {
    const keys = Object.keys(MODULES);
    for (const name of WIZARD_LOCALES) expect(keys).not.toContain(name);
  });

  it('DICT has no defect.wiz. keys in id or en', () => {
    expect(Object.keys(DICT.id).filter((k) => k.startsWith('defect.wiz.'))).toEqual([]);
    expect(Object.keys(DICT.en).filter((k) => k.startsWith('defect.wiz.'))).toEqual([]);
  });
});
