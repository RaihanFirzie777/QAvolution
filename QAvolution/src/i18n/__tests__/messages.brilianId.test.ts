import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';
import { KNOWN_MESSAGES, localizeId, translateMessage } from '../messages';
import { CONFLUENCE_MESSAGES } from '../../services/confluence';
import { PUBLISH_MESSAGES } from '../../services/confluencePublish';

// Phase 13 BRIlian ID (Requirement 110). services/briam.ts terkunci (hash preservation),
// jadi tiga pesannya tetap menyebut BRIAM di sumber dan diganti nama saat tampil lewat tm().
const SRC = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const BRIAM_MESSAGES: [string, string, string][] = [
  [
    'Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.',
    'Tidak dapat terhubung ke BRIlian ID. Periksa koneksi/VPN Anda.',
    'Cannot reach BRIlian ID. Check your connection/VPN.',
  ],
  ['Respons BRIAM tidak dikenali.', 'Respons BRIlian ID tidak dikenali.', 'Unrecognised BRIlian ID response.'],
  [
    'Sesi BRIAM sebelumnya masih aktif. Silakan coba lagi.',
    'Sesi BRIlian ID sebelumnya masih aktif. Silakan coba lagi.',
    'A previous BRIlian ID session is still active. Please try again.',
  ],
];

describe('pesan services/briam.ts saat tampil (Requirement 110.1, 110.3)', () => {
  it.each(BRIAM_MESSAGES)('%s', (source, id, en) => {
    expect(localizeId(source)).toBe(id);
    expect(translateMessage(source)).toBe(en);
  });

  it('sumber services/briam.ts tidak berubah dan masih memuat teks BRIAM', () => {
    const briam = read('services/briam.ts');
    for (const [source] of BRIAM_MESSAGES) expect(briam).toContain(`'${source}'`);
  });
});

describe('pesan Confluence (Requirement 110.5, 110.6)', () => {
  it('ssoRejected dan ssoRejectedHint memakai BRIlian ID', () => {
    expect(CONFLUENCE_MESSAGES.ssoRejected).toBe('SSO BRIlian ID tidak diterima Confluence');
    expect(PUBLISH_MESSAGES.ssoRejectedHint).toBe('SSO BRIlian ID tidak diterima Confluence. Atur token cadangan di menu Profil.');
    for (const m of [CONFLUENCE_MESSAGES.ssoRejected, PUBLISH_MESSAGES.ssoRejectedHint]) expect(m).not.toContain('BRIAM');
  });

  it('terjemahan en pesan SSO memakai BRIlian ID', () => {
    expect(translateMessage(CONFLUENCE_MESSAGES.ssoRejected)).toBe('Confluence did not accept BRIlian ID SSO');
    expect(translateMessage(PUBLISH_MESSAGES.ssoRejectedHint)).toBe(
      'Confluence did not accept BRIlian ID SSO. Set a backup token in Profile.',
    );
  });

  it('detail izin bawaan publish menyebut sesi BRIlian ID', () => {
    const publish = read('services/confluencePublish.ts');
    expect(publish).toContain("'Periksa sesi BRIlian ID, token cadangan, dan izin halaman.'");
    expect(publish).not.toContain('Periksa sesi BRIAM');
  });

  it('tidak ada terjemahan en pesan service yang memuat BRIAM', () => {
    expect(KNOWN_MESSAGES.map(translateMessage).filter((m) => m.includes('BRIAM'))).toEqual([]);
  });
});

describe('tm memakai localizeId (Requirement 110.4)', () => {
  it('provider dan nilai bawaan konteks memanggil localizeId', () => {
    const provider = read('i18n/I18nProvider.tsx');
    expect(provider).toContain("import { localizeId, translateMessage } from './messages';");
    expect(provider).toContain("tm: (m) => (m ? localizeId(m) : ''),");
    expect(provider).toContain("tm: (m) => (m ? (lang === 'en' ? translateMessage(m) : localizeId(m)) : ''),");
  });
});

describe('localizeId', () => {
  // Feature: phase13-brilian-id, Property 1: localizeId identitas untuk teks tanpa BRIAM
  it('Property 1: teks tanpa BRIAM tidak berubah, pesan BRIAM dikenal diganti BRIlian ID', () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => !s.includes('BRIAM')),
        fc.constantFrom(...BRIAM_MESSAGES.map(([source]) => source)),
        (s, known) => {
          expect(localizeId(s)).toBe(s);
          const out = localizeId(known);
          expect(out).not.toContain('BRIAM');
          expect(out).toContain('BRIlian ID');
        },
      ),
      { numRuns: 200 },
    );
  });

  it('teks yang tidak dikenal (termasuk yang memuat BRIAM) dikembalikan persis', () => {
    expect(localizeId('Personal Number atau Password salah.')).toBe('Personal Number atau Password salah.');
    expect(localizeId('BRIAM lain')).toBe('BRIAM lain');
    expect(localizeId('')).toBe('');
    expect(localizeId('toString')).toBe('toString');
  });
});
