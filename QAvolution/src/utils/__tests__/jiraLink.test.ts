import { isJiraLink, isLegacyJiraKey } from '../jiraLink';

describe('isJiraLink (Requirement 88.1)', () => {
  it('accepts an https link that contains /browse/', () => {
    expect(isJiraLink('https://jira.bri.co.id/browse/SQABRIMO26-8934')).toBe(true);
  });

  it('rejects a link without https://, a plain key, and a link without /browse/', () => {
    expect(isJiraLink('http://jira.bri.co.id/browse/SQABRIMO26-8934')).toBe(false);
    expect(isJiraLink('SQABRIMO26-8934')).toBe(false);
    expect(isJiraLink('https://jira.bri.co.id/projects/SQABRIMO26')).toBe(false);
    expect(isJiraLink('')).toBe(false);
  });
});

describe('isLegacyJiraKey (Phase 4 keys still read from storage)', () => {
  it('accepts the uppercase key form and rejects a link or lowercase text', () => {
    expect(isLegacyJiraKey('SQABRIMO26-7385')).toBe(true);
    expect(isLegacyJiraKey('https://jira.bri.co.id/browse/SQABRIMO26-7385')).toBe(false);
    expect(isLegacyJiraKey('abc')).toBe(false);
  });
});
