import { DICT } from '../locales';
import authLocale from '../locales/auth';

const KEY = 'auth.session.expired';

describe('session expired message', () => {
  it('kunci ada di id dan en dengan teks sesuai', () => {
    expect(DICT.id[KEY]).toBe('Sesi habis, silakan login kembali');
    expect(DICT.en[KEY]).toBe('Session expired, please log in again');
  });

  it('berbeda dari pesan logout', () => {
    expect(DICT.id[KEY]).not.toBe(DICT.id['auth.logout.success']);
  });

  it('jumlah kunci id dan en di locales/auth.ts sama', () => {
    expect(Object.keys(authLocale.en).length).toBe(Object.keys(authLocale.id).length);
  });
});
