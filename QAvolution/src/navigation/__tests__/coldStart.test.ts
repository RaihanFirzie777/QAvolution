import { shouldClearSessionOnColdStart } from '../coldStart';

describe('shouldClearSessionOnColdStart', () => {
  it('biometrik aktif: sesi tidak dihapus', () => {
    expect(shouldClearSessionOnColdStart(true)).toBe(false);
  });

  it('biometrik tidak aktif: sesi dihapus (perilaku lama)', () => {
    expect(shouldClearSessionOnColdStart(false)).toBe(true);
  });
});
