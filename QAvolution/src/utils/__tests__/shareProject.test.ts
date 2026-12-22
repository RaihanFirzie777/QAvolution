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
  const KEYS = [
    'sc.share.button',
    'sc.share.disabledHint',
    'sc.share.failed',
    'sc.share.message',
    'sc.share.codeLine',
    'sc.share.creatorOnly',
    'sc.share.preparing',
    'sc.share.currentCode',
    'sc.share.linkCopied',
    'sc.share.newCode',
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
    expect(DICT.id['sc.share.button']).toBe('Bagikan project');
    expect(DICT.en['sc.share.button']).toBe('Share project');
    expect(DICT.id['sc.share.disabledHint']).toBe('Setujui project dulu agar bisa dibagikan');
    expect(DICT.en['sc.share.disabledHint']).toBe('Approve the project first to share it');
    expect(DICT.id['sc.share.creatorOnly']).toBe('Hanya pembuat project yang dapat membagikan');
    expect(DICT.en['sc.share.creatorOnly']).toBe('Only the project creator can share');
    expect(DICT.id['sc.share.newCode']).toBe('Buat kode baru');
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

describe('wiring tombol Bagikan project', () => {
  const button = read('components/ShareProjectButton.tsx');

  it('Pembuat: prepareShareLink lalu Share.share dengan pesan dari buildShareMessage, galat ditangani, tanpa paket baru', () => {
    expect(button).toMatch(/import \{ Share, View \} from 'react-native'/);
    expect(button).toMatch(/prepareShareLink\(projectId, session as Session, displayName\)/);
    expect(button).toMatch(/buildShareMessage\(\{ title, link: out\.link, code: out\.code, locale: lang \}\)/);
    expect(button).toMatch(/Share\.share\(\{ message \}\)/);
    expect(button).toMatch(/catch \{/);
    expect(button).toMatch(/icon="share-social-outline"/);
    expect(button).toMatch(/t\('sc\.share\.button'\)/);
    expect(button).toMatch(/loading=\{busy === 'share'\}/);
  });

  it('hasil gagal menjadi snackbar lewat shareFailureKey, tanpa crash', () => {
    expect(button).toMatch(/snackbar\.show\(t\(shareFailureKey\(reason\)\)\)/);
    expect(button).toMatch(/if \(!out\.ok\) \{\s*showFailure\(out\.reason\)/);
  });

  it('salin link menyalin link berkode hasil prepareShareLink, bukan link SC polos', () => {
    expect(button).toMatch(/import CopyLinkButton from '\.\/CopyLinkButton'/);
    expect(button).toMatch(/showCopy && canShare \? <CopyLinkButton/);
    expect(button).toMatch(/copyText\(out\.link\)/);
    expect(button).not.toMatch(/copyText\(url\)/);
  });

  it('"Buat kode baru": konfirmasi bernada bahaya sebelum rotateShareLink', () => {
    expect(button).toMatch(/useConfirmDialog\(\)/);
    expect(button).toMatch(/tone: 'danger'/);
    expect(button).toMatch(/onConfirm: \(\) => void rotate\(\)/);
    expect(button).toMatch(/rotateShareLink\(projectId, session as Session, displayName\)/);
    expect(button).toMatch(/t\('sc\.share\.newCode'\)/);
    expect(button).toMatch(/\{dialog\}/);
  });

  it('project tertaut diganti petunjuk, Draft nonaktif dengan petunjuk', () => {
    expect(button).toMatch(/shareRoleOf\(\{ scPage: \{ pageUrl: url \}, scShared: project\?\.scShared \}\)/);
    expect(button).toMatch(/if \(role === 'linked'\) \{\s*return <Txt variant="small">\{t\('sc\.share\.creatorOnly'\)\}<\/Txt>;/);
    expect(button).toMatch(/const canShare = role === 'creator'/);
    expect(button).toMatch(/!canShare \? <Txt variant="small">\{t\('sc\.share\.disabledHint'\)\}<\/Txt> : null/);
    expect(button).toMatch(/disabled=\{!enabled \|\|/);
  });

  it('Detail project memakai tombol dengan projectId, sesi, salin link, dan scPage project', () => {
    const detail = read('screens/ProjectDetailScreen.tsx');
    expect(detail).toMatch(/import ShareProjectButton from '\.\.\/components\/ShareProjectButton'/);
    expect(detail).toMatch(
      /<ShareProjectButton\s+projectId=\{projectId\}\s+title=\{project\.title\}\s+scPageUrl=\{project\.scPage\?\.pageUrl\}\s+session=\{session\}\s+showCopy\s*\/>/,
    );
  });

  it('halaman testing memakai tombol dengan projectId, sesi, dan link SC (salin link SC polos tetap ada)', () => {
    const run = read('screens/scenario/ScenarioRunScreen.tsx');
    expect(run).toMatch(/import ShareProjectButton from '\.\.\/\.\.\/components\/ShareProjectButton'/);
    expect(run).toMatch(
      /<ShareProjectButton\s+projectId=\{project\.id\}\s+title=\{project\.title\}\s+scPageUrl=\{scPageUrl\}\s+session=\{session\}/,
    );
    expect(run).toMatch(/<CopyLinkButton label=\{t\('sc\.run\.copyLink'\)\}/);
  });
});
