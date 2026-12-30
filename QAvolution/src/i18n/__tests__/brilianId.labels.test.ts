import { DICT } from '../locales';

// Phase 13 BRIlian ID (Requirement 109): teks "BRIAM" yang terlihat pengguna diganti "BRIlian ID".
// Nama kode (BRIAM_BASE_URL, USE_MOCK_BRIAM, BriamError) tidak ikut diganti.
const EXPECTED: Record<string, { id: string; en: string }> = {
  'auth.subtitle': { id: 'Masuk dengan BRIlian ID Anda.', en: 'Sign in with your BRIlian ID.' },
  'auth.demo.title': { id: 'Mode demo (tanpa BRIlian ID)', en: 'Demo mode (no BRIlian ID)' },
  'prof.defaultName': { id: 'Pengguna BRIlian ID', en: 'BRIlian ID user' },
  'prof.sessionActive': { id: 'Aktif (BRIlian ID)', en: 'Active (BRIlian ID)' },
  'logout.message': { id: 'Anda akan keluar dari BRIlian ID.', en: 'You will be signed out of your BRIlian ID.' },
  'gate.title': { id: 'Verifikasi BRIlian ID', en: 'BRIlian ID verification' },
  'gate.askPassword': { id: 'Masukkan password BRIlian ID {purpose}.', en: 'Enter your password {purpose}.' },
  'gate.password': { id: 'Password BRIlian ID', en: 'Password' },
  'help.start.1.h': { id: 'Login BRIlian ID', en: 'BRIlian ID login' },
  'help.start.1.b': {
    id: 'Masuk dengan Personal Number (PN) dan kata sandi BRIlian ID. Sesi login dipakai untuk semua fitur di aplikasi.',
    en: 'Sign in with your Personal Number (PN) and password. The login session is used by every feature in the app.',
  },
};

describe('label BRIlian ID (Requirement 109.1)', () => {
  for (const [key, value] of Object.entries(EXPECTED)) {
    it(`${key} memakai teks baru di id dan en`, () => {
      expect(DICT.id[key]).toBe(value.id);
      expect(DICT.en[key]).toBe(value.en);
    });
  }

  it('label password en tanpa nama produk', () => {
    expect(DICT.en['gate.password']).toBe('Password');
    expect(DICT.en['gate.askPassword']).not.toContain('BRIlian ID');
  });

  it('placeholder {purpose} tetap ada di gate.askPassword kedua bahasa', () => {
    expect(DICT.id['gate.askPassword']).toContain('{purpose}');
    expect(DICT.en['gate.askPassword']).toContain('{purpose}');
  });
});

describe('coachmark Bantuan (Requirement 109.2)', () => {
  it('coach.screen.help.1.body menyebut BRIlian ID', () => {
    expect(DICT.id['coach.screen.help.1.body']).toContain('login BRIlian ID');
    expect(DICT.en['coach.screen.help.1.body']).toContain('BRIlian ID login');
    expect(DICT.id['coach.screen.help.1.body']).not.toContain('BRIAM');
    expect(DICT.en['coach.screen.help.1.body']).not.toContain('BRIAM');
  });
});

describe('kamus tanpa BRIAM (Requirement 109.3, 109.4)', () => {
  it('tidak ada nilai id atau en yang memuat "BRIAM"', () => {
    for (const lang of ['id', 'en'] as const) {
      const hits = Object.entries(DICT[lang]).filter(([, v]) => v.includes('BRIAM'));
      expect(hits).toEqual([]);
    }
  });

  it('set kunci id dan en identik untuk prefiks yang diubah', () => {
    for (const prefix of ['auth.', 'prof.', 'logout.', 'gate.', 'help.', 'coach.']) {
      const id = Object.keys(DICT.id).filter((k) => k.startsWith(prefix)).sort();
      const en = Object.keys(DICT.en).filter((k) => k.startsWith(prefix)).sort();
      expect(en).toEqual(id);
    }
  });
});
