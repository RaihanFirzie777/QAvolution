import { translateMessage } from '../messages';
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';
import { JIRA_EPIC_LINK_MESSAGES } from '../../utils/jiraEpicLink';

// phase13-cleanup task 110.1: asersi terjemahan pesan Jira dipindah persis dari
// i18n/__tests__/jiraDiscoveryI18n.test.ts (tes itu dihapus bersama components/JiraDiscoveryCard.tsx).

describe('terjemahan pesan galat Jira', () => {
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
