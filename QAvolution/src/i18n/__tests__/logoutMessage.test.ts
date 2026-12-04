import { DICT } from '../locales';
import authLocale from '../locales/auth';

const KEY = 'auth.logout.success';

describe('logout message', () => {
  it('kunci ada di id dan en dengan teks sesuai dan tidak kosong', () => {
    expect(DICT.id[KEY]).toBe('Berhasil logout');
    expect(DICT.en[KEY]).toBe('Logged out successfully');
    expect(DICT.id[KEY]?.trim()).toBeTruthy();
    expect(DICT.en[KEY]?.trim()).toBeTruthy();
  });

  it('nilai en berbeda dari id', () => {
    expect(DICT.en[KEY]).not.toBe(DICT.id[KEY]);
  });

  it('jumlah kunci id dan en di locales/auth.ts sama', () => {
    expect(Object.keys(authLocale.en).length).toBe(Object.keys(authLocale.id).length);
  });
});
