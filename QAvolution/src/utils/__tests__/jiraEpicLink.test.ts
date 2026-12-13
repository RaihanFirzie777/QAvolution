import { JIRA_EPIC_LINK_MESSAGES, parseJiraEpicLink } from '../jiraEpicLink';

const VALID = 'https://jira.bri.co.id/browse/SQABRIMO26-8976';

describe('parseJiraEpicLink (Requirement 92.1, 92.2)', () => {
  it('returns the key for a valid link', () => {
    expect(parseJiraEpicLink(VALID)).toEqual({ ok: true, key: 'SQABRIMO26-8976' });
  });

  it('trims spaces around the link', () => {
    expect(parseJiraEpicLink(`   ${VALID}\t `)).toEqual({ ok: true, key: 'SQABRIMO26-8976' });
  });

  it('ignores query and fragment after the key', () => {
    expect(parseJiraEpicLink(`${VALID}?filter=all#comments`)).toEqual({ ok: true, key: 'SQABRIMO26-8976' });
  });

  it('rejects a host other than jira.bri.co.id', () => {
    expect(parseJiraEpicLink('https://jira.example.com/browse/SQABRIMO26-8976')).toEqual({
      ok: false,
      message: JIRA_EPIC_LINK_MESSAGES.hostNotAllowed,
    });
  });

  it('rejects a host that only starts with jira.bri.co.id', () => {
    expect(parseJiraEpicLink('https://jira.bri.co.id.evil.com/browse/SQABRIMO26-8976')).toEqual({
      ok: false,
      message: JIRA_EPIC_LINK_MESSAGES.hostNotAllowed,
    });
  });

  it('rejects another port on the BRI host', () => {
    expect(parseJiraEpicLink('https://jira.bri.co.id:8443/browse/SQABRIMO26-8976')).toEqual({
      ok: false,
      message: JIRA_EPIC_LINK_MESSAGES.hostNotAllowed,
    });
  });

  it('rejects credentials in the URL', () => {
    expect(parseJiraEpicLink('https://user:pass@jira.bri.co.id/browse/SQABRIMO26-8976')).toEqual({
      ok: false,
      message: JIRA_EPIC_LINK_MESSAGES.credentialsInUrl,
    });
  });

  it('rejects http', () => {
    expect(parseJiraEpicLink('http://jira.bri.co.id/browse/SQABRIMO26-8976')).toEqual({
      ok: false,
      message: JIRA_EPIC_LINK_MESSAGES.notHttps,
    });
  });

  it.each(['', 'SQABRIMO26-', 'sqabrimo26-8976', '8976-SQABRIMO', 'SQABRIMO26_8976', 'SQABRIMO26-8976A'])(
    'rejects key format %s',
    (key) => {
      expect(parseJiraEpicLink(`https://jira.bri.co.id/browse/${key}`)).toEqual({
        ok: false,
        message: JIRA_EPIC_LINK_MESSAGES.keyInvalid,
      });
    },
  );

  it.each([
    'https://jira.bri.co.id/projects/SQABRIMO26-8976',
    'https://jira.bri.co.id/SQABRIMO26-8976',
    'https://jira.bri.co.id/browse/SQABRIMO26-8976/extra',
  ])('rejects a path that is not /browse/<KEY>: %s', (link) => {
    expect(parseJiraEpicLink(link)).toEqual({ ok: false, message: JIRA_EPIC_LINK_MESSAGES.notBrowse });
  });

  it('rejects an empty or blank link', () => {
    expect(parseJiraEpicLink('')).toEqual({ ok: false, message: JIRA_EPIC_LINK_MESSAGES.blank });
    expect(parseJiraEpicLink('   ')).toEqual({ ok: false, message: JIRA_EPIC_LINK_MESSAGES.blank });
  });

  it('writes the error messages in Indonesian', () => {
    expect(JIRA_EPIC_LINK_MESSAGES.blank).toBe('Link epic Jira wajib diisi');
    expect(JIRA_EPIC_LINK_MESSAGES.notHttps).toBe('Link Jira harus diawali https://');
  });
});
