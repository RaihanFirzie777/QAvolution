import { BriamAuthError, BriamUnavailableError } from '../src/services/briamClient';
import { extractDisplayName, HttpBriamClient } from '../src/services/httpBriamClient';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const step = (authId: string, labels: string[]) => ({
  authId,
  callbacks: [
    ...labels.map((l, i) => ({ type: l, output: [], input: [{ name: `IDToken${i + 1}`, value: '' }] })),
    { type: 'ConfirmationCallback', input: [{ name: 'IDToken3', value: 0 }] },
  ],
});

function client(responses: Response[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const impl = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const r = responses.shift();
    if (!r) throw new Error('no more responses');
    return r;
  };
  return { c: new HttpBriamClient('https://am.test/openam', 'root', impl), calls };
}

describe('HttpBriamClient', () => {
  it('fills Name/Password callbacks in order and returns the OTP step', async () => {
    const { c, calls } = client([
      json(step('a1', ['NameCallback', 'PasswordCallback'])),
      json(step('a2', ['PasswordCallback'])),
      json({ tokenId: 'T' }),
    ]);
    const pending = await c.startLogin('0001', 'pw');
    expect(calls[0].url).toBe('https://am.test/openam/json/realms/root/authenticate');
    expect((calls[0].init!.headers as any)['Accept-API-Version']).toBe('resource=2.0, protocol=1.0');
    const sent = JSON.parse(calls[1].init!.body as string);
    expect(sent.callbacks[0].input[0].value).toBe('0001');
    expect(sent.callbacks[1].input[0].value).toBe('pw');
    expect(sent.callbacks[2].input[0].value).toBe(0); // ConfirmationCallback dibiarkan
    expect(await c.completeOtp(pending, '123456')).toBe('T');
  });

  it('does not accept a stale session token from the first step: logs it out and restarts', async () => {
    const { c, calls } = client([
      json({ tokenId: 'STALE' }),
      json({}), // logout
      json(step('a1', ['NameCallback', 'PasswordCallback'])),
      json(step('a2', ['PasswordCallback'])),
    ]);
    const pending = await c.startLogin('0001', 'pw');
    expect((pending as any).authId).toBe('a2');
    expect(calls[1].url).toBe('https://am.test/openam/json/realms/root/sessions?_action=logout');
    expect((calls[1].init!.headers as any).iPlanetDirectoryPro).toBe('STALE');
    expect((calls[1].init!.headers as any)['Accept-API-Version']).toBe('resource=3.1, protocol=1.0');
  });

  it('fails when the stale session persists after logout', async () => {
    const { c } = client([json({ tokenId: 'S1' }), json({}), json({ tokenId: 'S2' }), json({})]);
    await expect(c.startLogin('0001', 'pw')).rejects.toBeInstanceOf(BriamUnavailableError);
  });

  it('maps 401 to BriamAuthError and a wrong OTP step to BriamAuthError', async () => {
    const a = client([json(step('a1', ['NameCallback', 'PasswordCallback'])), json({ code: 401 }, 401)]);
    await expect(a.c.startLogin('0001', 'bad')).rejects.toBeInstanceOf(BriamAuthError);
    const b = client([json(step('a3', ['PasswordCallback']))]);
    await expect(b.c.completeOtp(step('a2', ['PasswordCallback']), '000000')).rejects.toBeInstanceOf(BriamAuthError);
  });

  it('fetches the display name via idFromSession', async () => {
    const { c, calls } = client([json({ id: 'user/1' }), json({ givenName: ['Budi'], sn: ['Santoso'] })]);
    expect(await c.fetchDisplayName('T')).toBe('Budi Santoso');
    expect(calls[0].url).toContain('/users?_action=idFromSession');
    expect(calls[1].url).toBe('https://am.test/openam/json/realms/root/users/user%2F1');
  });

  it('extractDisplayName precedence', () => {
    expect(extractDisplayName({ cn: ['A'], displayName: 'B' })).toBe('A');
    expect(extractDisplayName({ cn: ' ', displayName: ['B'] })).toBe('B');
    expect(extractDisplayName({})).toBeNull();
  });
});
