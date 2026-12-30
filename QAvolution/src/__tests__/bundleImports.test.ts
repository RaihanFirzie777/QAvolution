// Phase 13 Cleanup, Requirement 113: ikon diimpor per keluarga (hanya Ionicons) dan font per bobot,
// agar Metro hanya membundel TTF yang dipakai. Pola dibangun dari potongan string dan berkas tes ini
// dikecualikan dari pemindaian, sehingga tes ini tidak pernah cocok dengan dirinya sendiri.
import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';

const SRC = path.resolve(__dirname, '..');
const APP_TSX = path.resolve(SRC, '..', 'App.tsx');
const SELF = path.resolve(__filename);

const ICONS = '@expo/' + 'vector-icons';
const SANS = '@expo-google-fonts/' + 'ibm-plex-sans';
const MONO = '@expo-google-fonts/' + 'ibm-plex-mono';
const Q = `['"]`;
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// Impor_Barrel: sumber persis tanpa subpath (kutip penutup langsung sesudah nama paket).
const BARREL_PATTERNS: RegExp[] = [ICONS, SANS, MONO].map(
  (mod) => new RegExp(`from\\s+${Q}${esc(mod)}${Q}`),
);
// Pernyataan impor keluarga ikon: grup 1 klausa impor, grup 2 nama keluarga.
const FAMILY_IMPORT = new RegExp(
  `import\\s+([^;'"]*?)\\s*from\\s+${Q}${esc(ICONS)}/([A-Za-z0-9_]+)${Q}`,
  'g',
);
// Sumber keluarga ikon dalam bentuk apa pun (termasuk `export ... from`), untuk memeriksa nama keluarga.
const FAMILY_SOURCE = new RegExp(`from\\s+${Q}${esc(ICONS)}/([A-Za-z0-9_]+)${Q}`, 'g');

const SIX_WEIGHTS: Array<[string, string]> = [
  ['IBMPlexSans_400Regular', `${SANS}/400Regular`],
  ['IBMPlexSans_500Medium', `${SANS}/500Medium`],
  ['IBMPlexSans_600SemiBold', `${SANS}/600SemiBold`],
  ['IBMPlexSans_700Bold', `${SANS}/700Bold`],
  ['IBMPlexMono_400Regular', `${MONO}/400Regular`],
  ['IBMPlexMono_500Medium', `${MONO}/500Medium`],
];
const WEIGHT_SOURCE = new RegExp(`from\\s+${Q}(?:${esc(SANS)}|${esc(MONO)})/[^'"]+${Q}`, 'g');

function collectSources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSources(full, out);
    else if (/\.tsx?$/.test(entry.name) && path.resolve(full) !== SELF) out.push(path.resolve(full));
  }
  return out;
}

const FILES = [...collectSources(SRC), APP_TSX];
const rel = (file: string): string => path.relative(SRC, file).split(path.sep).join('/');

/** Daftar pelanggaran Property 1 untuk satu berkas; kosong berarti berkas patuh. */
function violations(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  const out: string[] = [];
  for (const re of BARREL_PATTERNS) {
    const m = text.match(re);
    if (m) out.push(`${rel(file)}: barrel import "${m[0]}"`);
  }
  for (const m of text.matchAll(FAMILY_SOURCE)) {
    if (m[1] !== 'Ionicons') out.push(`${rel(file)}: icon family "${m[1]}"`);
  }
  for (const m of text.matchAll(FAMILY_IMPORT)) {
    if (m[2] === 'Ionicons' && m[1].trim() !== 'Ionicons') {
      out.push(`${rel(file)}: Ionicons must be a default import, got "import ${m[1].trim()}"`);
    }
  }
  return out;
}

describe('bundle imports (Phase 13 Cleanup)', () => {
  it('scans a non-empty file list that includes LoginScreen.tsx and App.tsx and excludes this test', () => {
    expect(FILES.length).toBeGreaterThan(10);
    expect(FILES).toContain(path.join(SRC, 'screens', 'LoginScreen.tsx'));
    expect(FILES).toContain(APP_TSX);
    expect(FILES).not.toContain(SELF);
  });

  it('no file imports an icon or font barrel', () => {
    const offenders = FILES.filter((f) => BARREL_PATTERNS.some((re) => re.test(fs.readFileSync(f, 'utf8'))));
    expect(offenders.map(rel)).toEqual([]);
  });

  it('every icon family import is a default Ionicons import', () => {
    const offenders = FILES.flatMap((f) => violations(f).filter((v) => !v.includes('barrel import')));
    expect(offenders).toEqual([]);
  });

  it('App.tsx imports exactly the six font weights from their subpaths and passes them to useFonts', () => {
    const app = fs.readFileSync(APP_TSX, 'utf8');
    for (const [name, source] of SIX_WEIGHTS) {
      const re = new RegExp(`import\\s*\\{\\s*${name}\\s*\\}\\s*from\\s+${Q}${esc(source)}${Q}`);
      expect({ name, imported: re.test(app) }).toEqual({ name, imported: true });
    }
    expect(app.match(WEIGHT_SOURCE) ?? []).toHaveLength(6);

    const fontsObject = app.match(/useFonts\(\{([\s\S]*?)\}\)/);
    expect(fontsObject).not.toBeNull();
    for (const [name] of SIX_WEIGHTS) {
      expect({ name, inUseFonts: new RegExp(`\\b${name}\\b`).test(fontsObject![1]) }).toEqual({
        name,
        inUseFonts: true,
      });
    }
  });

  // Feature: phase13-cleanup, Property 1: tidak ada impor barrel ikon atau font
  // **Validates: Requirements 113.1, 113.2, 113.3, 113.5**
  it('property: any source file has no barrel import and only default Ionicons family imports', () => {
    fc.assert(
      fc.property(fc.constantFrom(...FILES), (file) => {
        expect(violations(file)).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
