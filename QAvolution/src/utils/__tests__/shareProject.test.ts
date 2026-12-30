// Phase 11 task 10.1 (Requirement 7) dan Part 2 task 20.1 (Requirement 12.1, 12.5, 12.6): pesan Bagikan project,
// peran Pembuat atau tertaut, dan tombolnya di dua layar.
import * as fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../i18n/locales';
import { buildShareLink } from '../shareCode';
import { buildShareMessage, canShareAsCreator, canShareProject, shareFailureKey, shareRoleOf } from '../shareProject';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const SC_URL = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
const CODE = '123456';
const PN = '90187245';
const LINK = buildShareLink(SC_URL, CODE, PN);
const URL_RE = /https?:\/\/\S+/gi;

describe('buildShareMessage', () => {
  it('memuat judul, link berkode, instruksi, dan kode yang jelas (id dan en)', () => {
    const id = buildShareMessage({ title: 'Login Flow', link: `  ${LINK}  `, code: CODE, locale: 'id' });
    expect(id).toBe(
      `Bergabung ke project "Login Flow" di QAvolution: buka aplikasi > Dashboard > + New Project > Collab - Join Project, lalu tempel link ini dan masukkan kodenya bila diminta:\n${LINK}\nKode: ${CODE}`,
    );
    const en = buildShareMessage({ title: 'Login Flow', link: LINK, code: CODE, locale: 'en' });
    expect(en).toContain('"Login Flow"');
    expect(en).toContain(`\n${LINK}\n`);
    expect(en.endsWith(`Code: ${CODE}`)).toBe(true);
    expect(en).not.toBe(id);
  });

  it('link berkode memakai bentuk <link SC>#QAV<kode>.<PN>', () => {
    expect(LINK).toBe(`${SC_URL}#QAV${CODE}.${PN}`);
    expect(buildShareMessage({ title: 'T', link: LINK, code: CODE, locale: 'id' })).toContain(`${SC_URL}#QAV${CODE}.${PN}`);
  });

  it('tanpa kode atau kode tidak valid: tidak ada baris kode', () => {
    for (const code of [undefined, null, '', '12345', '1234567', 'abcdef']) {
      const msg = buildShareMessage({ title: 'T', link: LINK, code, locale: 'id' });
      expect(msg).not.toContain('Kode:');
      expect(msg.endsWith(LINK)).toBe(true);
    }
  });

  it('nama tombol import di pesan memakai istilah baru, bukan "Import dari Link"', () => {
    for (const locale of ['id', 'en'] as const) {
      const msg = buildShareMessage({ title: 'T', link: LINK, code: CODE, locale });
      expect(msg).toContain('Collab - Join Project');
      expect(msg).not.toMatch(/Import dari Link|Import from Link/);
    }
  });

  it('link bukan https atau kosong menghasilkan pesan kosong', () => {
    for (const url of ['', '   ', 'http://x.bri.co.id/p', 'ftp://x', 'https://', 'https://a b']) {
      expect(buildShareMessage({ title: 'T', link: url, code: CODE, locale: 'id' })).toBe('');
    }
  });

  /** **Validates: Requirements 12.1** (satu URL, fragmen #QAV bukan URL kedua, tanpa PAT atau token) */
  it('properti: pesan hanya memuat satu URL (link berkode), kode tertulis, dan tanpa PAT atau token', () => {
    const pat = 'PAT-SECRET-abc123XYZ';
    const token = 'TOKEN-SECRET-987';
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc
            .array(fc.constantFrom('https://', 'http://', '://', 'evil.example/x', ' ', '\n', '"', '{link}', '{title}', 'Login', 'h', 'ttp', '#QAV999999.X'))
            .map((parts) => parts.join('')),
        ),
        fc.constantFrom<'id' | 'en'>('id', 'en'),
        fc.integer({ min: 0, max: 999999 }).map((n) => String(n).padStart(6, '0')),
        (title, locale, code) => {
          const link = buildShareLink(SC_URL, code, PN);
          const msg = buildShareMessage({ title, link, code, locale });
          const urls = msg.match(URL_RE) ?? [];
          expect(urls).toEqual([link]);
          expect(msg).not.toContain(pat);
          expect(msg).not.toContain(token);
          expect(msg.endsWith(code)).toBe(true);
          expect(msg.split(code).length - 1).toBeGreaterThanOrEqual(2); // di fragmen link dan di baris kode
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('canShareProject', () => {
  it('true hanya untuk project dengan scPage.pageUrl https tak kosong', () => {
    expect(canShareProject({ scPage: { pageUrl: SC_URL } })).toBe(true);
    expect(canShareProject({ scPage: { pageUrl: `  ${SC_URL} ` } })).toBe(true);
  });

  it('false untuk Draft tanpa scPage, URL kosong, atau bukan https', () => {
    expect(canShareProject({})).toBe(false);
    expect(canShareProject(undefined)).toBe(false);
    expect(canShareProject(null)).toBe(false);
    expect(canShareProject({ scPage: null })).toBe(false);
    expect(canShareProject({ scPage: { pageUrl: '' } })).toBe(false);
    expect(canShareProject({ scPage: { pageUrl: '   ' } })).toBe(false);
    expect(canShareProject({ scPage: { pageUrl: 'http://confluence.bri.co.id/p?pageId=1' } })).toBe(false);
    expect(canShareProject({ scPage: { pageUrl: 'javascript:alert(1)' } })).toBe(false);
  });
});

describe('canShareAsCreator dan shareRoleOf (Requirement 12.5)', () => {
  const page = { pageUrl: SC_URL };

  it('Pembuat: punya scPage dan bukan scShared', () => {
    expect(canShareAsCreator({ scPage: page })).toBe(true);
    expect(canShareAsCreator({ scPage: page, scShared: false })).toBe(true);
    expect(shareRoleOf({ scPage: page })).toBe('creator');
    expect(shareRoleOf({ scPage: page, scShared: false })).toBe('creator');
  });

  it('Project tertaut (scShared) tidak dapat membagikan walau punya scPage', () => {
    expect(canShareAsCreator({ scPage: page, scShared: true })).toBe(false);
    expect(shareRoleOf({ scPage: page, scShared: true })).toBe('linked');
  });

  it('Draft tanpa scPage tidak dapat membagikan (peran none)', () => {
    for (const p of [{}, { scPage: null }, { scPage: { pageUrl: '' } }, undefined, null]) {
      expect(canShareAsCreator(p)).toBe(false);
      expect(shareRoleOf(p)).toBe('none');
    }
  });

  /** **Validates: Requirements 12.5** */
  it('properti: scShared true tidak pernah bisa membagikan, apa pun scPage-nya', () => {
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: undefined }), (url) => {
        expect(canShareAsCreator({ scPage: { pageUrl: url }, scShared: true })).toBe(false);
      }),
    );
  });
});

describe('shareFailureKey', () => {
  it('memetakan alasan gagal ke teks yang jelas, selain itu ke teks umum', () => {
    expect(shareFailureKey('pat')).toBe('sc.share.err.pat');
    expect(shareFailureKey('forbidden')).toBe('sc.share.err.forbidden');
    expect(shareFailureKey('network')).toBe('sc.share.err.network');
    expect(shareFailureKey('notFound')).toBe('sc.share.err.notFound');
    expect(shareFailureKey('notCreator')).toBe('sc.share.creatorOnly');
    expect(shareFailureKey('noPage')).toBe('sc.share.disabledHint');
    expect(shareFailureKey('busy')).toBe('sc.share.err.busy');
    expect(shareFailureKey('error')).toBe('sc.share.err.generic');
    expect(shareFailureKey('apa-saja')).toBe('sc.share.err.generic');
    for (const r of ['pat', 'forbidden', 'network', 'notFound', 'notCreator', 'noPage', 'busy', 'error']) {
      expect(DICT.id[shareFailureKey(r)]?.trim()).toBeTruthy();
      expect(DICT.en[shareFailureKey(r)]?.trim()).toBeTruthy();
    }
  });
});

describe('kunci locale Bagikan project', () => {
  // Phase 13 (Requirement 78.4): tombol Bagikan dihapus; label tombol, teks menyiapkan, kode saat ini, dan label
  // "Buat kode baru" tidak dipakai lagi (aksi ada di Sheet_Aksi_Proyek dan header Collaborators).
  const REMOVED = ['sc.share.button', 'sc.share.preparing', 'sc.share.currentCode', 'sc.share.newCode'];
  const KEYS = [
    'sc.share.disabledHint',
    'sc.share.failed',
    'sc.share.message',
    'sc.share.codeLine',
    'sc.share.creatorOnly',
    'sc.share.linkCopied',
    'sc.share.newCode.title',
    'sc.share.newCode.message',
    'sc.share.newCode.confirm',
    'sc.share.newCode.cancel',
    'sc.share.newCode.done',
    'sc.share.err.pat',
    'sc.share.err.forbidden',
    'sc.share.err.network',
    'sc.share.err.notFound',
    'sc.share.err.busy',
    'sc.share.err.generic',
  ];

  it('ada di id dan en, dan teks tombol serta petunjuk sesuai spesifikasi', () => {
    for (const k of KEYS) {
      expect(DICT.id[k]?.trim()).toBeTruthy();
      expect(DICT.en[k]?.trim()).toBeTruthy();
    }
    for (const k of REMOVED) {
      expect(DICT.id[k]).toBeUndefined();
      expect(DICT.en[k]).toBeUndefined();
    }
    expect(DICT.id['sc.share.disabledHint']).toBe('Setujui project dulu agar bisa dibagikan');
    expect(DICT.en['sc.share.disabledHint']).toBe('Approve the project first to share it');
    expect(DICT.id['sc.share.creatorOnly']).toBe('Hanya pembuat project yang dapat membagikan');
    expect(DICT.en['sc.share.creatorOnly']).toBe('Only the project creator can share');
    expect(DICT.id['sc.share.newCode.confirm']).toBe('Buat kode baru');
    expect(DICT.id['sc.share.codeLine']).toBe('Kode: {code}');
    expect(Object.keys(DICT.id).sort()).toEqual(Object.keys(DICT.en).sort());
  });

  it('templat pesan memuat placeholder {title} dan {link}, baris kode memuat {code}, di kedua bahasa', () => {
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['sc.share.message']).toContain('{title}');
      expect(DICT[lang]['sc.share.message']).toContain('{link}');
      expect(DICT[lang]['sc.share.codeLine']).toContain('{code}');
    }
  });

  it('teks konfirmasi kode baru menjelaskan kode lama tidak berlaku dan collaborator tidak terpengaruh', () => {
    expect(DICT.id['sc.share.newCode.message']).toMatch(/Kode lama tidak berlaku/);
    expect(DICT.id['sc.share.newCode.message']).toMatch(/Collaborator yang sudah bergabung tidak terpengaruh/);
    expect(DICT.en['sc.share.newCode.message']).toMatch(/old code stops working/i);
    expect(DICT.en['sc.share.newCode.message']).toMatch(/already joined are not affected/i);
  });
});

describe('wiring Bagikan project', () => {
  // Phase 13 (Requirement 78): logika share, salin, dan buat kode baru ada di hook useShareProject; tombol
  // ShareProjectButton dihapus. Detail Project memakai hook untuk Sheet_Aksi_Proyek dan header Collaborators.
  const hook = read('hooks/useShareProject.ts');
  // Phase 13 Part 2 (Requirement 83.4): tombol Copy dan New pindah ke kartu kode di sheet Collaborators.
  const collab = read('components/project/CollaboratorsSheet.tsx');

  it('ShareProjectButton dihapus dan tidak dirujuk lagi', () => {
    expect(fs.existsSync(path.join(SRC, 'components/ShareProjectButton.tsx'))).toBe(false);
  });

  it('Pembuat: prepareShareLink lalu Share.share dengan pesan dari buildShareMessage, galat ditangani, tanpa paket baru', () => {
    expect(hook).toMatch(/import \{ Share \} from 'react-native'/);
    expect(hook).toMatch(/prepareShareLink\(projectId, session as Session, displayName\)/);
    expect(hook).toMatch(/buildShareMessage\(\{ title, link: out\.link, code: out\.code, locale: lang \}\)/);
    expect(hook).toMatch(/Share\.share\(\{ message \}\)/);
    expect(hook).toMatch(/catch \{/);
    expect(hook).toMatch(/if \(busyRef\.current \|\| !session\) return null;/);
    expect(hook).toMatch(/setBusy\(kind\)/);
  });

  it('hasil gagal menjadi snackbar lewat shareFailureKey, tanpa crash', () => {
    expect(hook).toMatch(/snackbar\.show\(t\(shareFailureKey\(reason\)\)\)/);
    expect(hook).toMatch(/if \(!out\.ok\) \{\s*showFailure\(out\.reason\)/);
  });

  it('salin link menyalin link berkode hasil prepareShareLink, bukan link SC polos (tombol salin di Collaborators)', () => {
    expect(hook).toMatch(/copyText\(out\.link\)/);
    expect(hook).not.toMatch(/copyText\(url\)/);
    expect(collab).toContain('onPress={shareTools.onCopy}');
  });

  it('"Buat kode baru": konfirmasi bernada bahaya sebelum rotateShareLink (tombol di Collaborators)', () => {
    expect(hook).toMatch(/useConfirmDialog\(\)/);
    expect(hook).toMatch(/tone: 'danger'/);
    expect(hook).toMatch(/onConfirm: \(\) => void rotate\(\)/);
    expect(hook).toMatch(/rotateShareLink\(projectId, session as Session, displayName\)/);
    expect(hook).toMatch(/if \(busyRef\.current\) return;\s*confirm\(\{/);
    expect(collab).toContain('onPress={shareTools.onRotate}');
  });

  it('project tertaut dan Draft: aksi Share nonaktif dengan petunjuk di Sheet_Aksi_Proyek', () => {
    expect(hook).toMatch(/shareRoleOf\(\{ scPage: \{ pageUrl: url \}, scShared: project\?\.scShared \}\)/);
    expect(hook).toMatch(/const canShare = role === 'creator'/);
    expect(hook).toMatch(/const enabled = canShare && session !== null/);
    const actions = read('utils/projectActions.ts');
    // Phase 13 Part 2 (Requirement 84.3): alasan singkat lewat reasonKey.
    expect(actions).toContain("share = off('sc.share.creatorOnly')");
    expect(actions).toContain("share = off('sc.share.disabledHint')");
  });

  it('hook tanpa Alert', () => {
    expect(hook).not.toMatch(/\bAlert\b/);
  });

  it('Detail project memakai useShareProject dengan projectId, sesi, dan scPage project; Share lewat Sheet_Aksi_Proyek', () => {
    const detail = read('screens/ProjectDetailScreen.tsx');
    // Phase 13 (Requirement 75.8, 78.3): tombol Share terpisah diganti aksi di sheet; dialog hook dirender.
    expect(detail).not.toMatch(/ShareProjectButton/);
    expect(detail).toMatch(/import \{ useShareProject \} from '\.\.\/hooks\/useShareProject'/);
    expect(detail).toMatch(
      /useShareProject\(\{\s*projectId,\s*title: project\?\.title \?\? '',\s*scPageUrl: project\?\.scPage\?\.pageUrl,\s*session,\s*\}\)/,
    );
    expect(detail).toContain('onShare={() => void share.share()}');
    expect(detail).toContain('{share.dialog}');
    expect(detail).toContain('shareRole: share.role,');
    // Phase 13 Part 2 (Requirement 83.1, 83.4): kode saat ini tampil di chip dan sheet Collaborators, bukan di sheet aksi.
    expect(detail).toContain('code: share.canShare ? share.currentCode : null');
    expect(detail).toContain('code: share.currentCode,');
  });

  it('halaman testing tidak lagi memuat tombol Bagikan dan salin link (Phase 13, Requirement 79.1)', () => {
    const run = read('screens/scenario/ScenarioRunScreen.tsx');
    expect(run).not.toMatch(/ShareProjectButton|useShareProject|CopyLinkButton/);
  });
});
