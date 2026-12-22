import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../locales';
import { translateMessage } from '../messages';
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';
import { JIRA_EPIC_LINK_MESSAGES } from '../../utils/jiraEpicLink';

// Phase 9 task 119.2: teks kartu tes koneksi Jira (components/JiraDiscoveryCard.tsx).
const PREFIX = 'prof.disc.';
const SRC = path.resolve(__dirname, '..', '..');

const keysIn = (lang: 'id' | 'en') => Object.keys(DICT[lang]).filter((k) => k.startsWith(PREFIX)).sort();

describe('kamus tes koneksi Jira (task 119.2)', () => {
  it('kunci prof.disc.* id dan en sama persis dan tidak kosong', () => {
    expect(keysIn('id').length).toBeGreaterThan(0);
    expect(keysIn('id')).toEqual(keysIn('en'));
    for (const key of keysIn('id')) {
      expect(DICT.id[key].trim().length).toBeGreaterThan(0);
      expect(DICT.en[key].trim().length).toBeGreaterThan(0);
    }
  });

  it('setiap kunci prof.disc.* yang dipakai komponen ada di kamus', () => {
    const source = fs.readFileSync(path.join(SRC, 'components', 'JiraDiscoveryCard.tsx'), 'utf8');
    const used = [...source.matchAll(/'(prof\.disc\.[A-Za-z0-9_.]+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const key of used) {
      expect([key, key in DICT.id]).toEqual([key, true]);
      expect([key, key in DICT.en]).toEqual([key, true]);
    }
  });

  it('setiap pesan galat Jira yang bisa tampil punya terjemahan en', () => {
    const messages: string[] = [
      JIRA_CLIENT_MESSAGES.patMissing,
      JIRA_CLIENT_MESSAGES.unauthorized,
      JIRA_CLIENT_MESSAGES.forbidden,
      JIRA_CLIENT_MESSAGES.notFound,
      JIRA_CLIENT_MESSAGES.network,
      JIRA_CLIENT_MESSAGES.badResponse,
      JIRA_CLIENT_MESSAGES.invalidKey,
      JIRA_CLIENT_MESSAGES.httpStatus(500),
      ...Object.values(JIRA_EPIC_LINK_MESSAGES),
    ];
    for (const message of messages) {
      expect([message, translateMessage(message) !== message]).toEqual([message, true]);
    }
    expect(translateMessage(JIRA_CLIENT_MESSAGES.httpStatus(500))).toBe('Jira returned HTTP 500');
  });
});
