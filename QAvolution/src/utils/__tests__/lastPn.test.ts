import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearLastPn, loadLastPn, normalizeLastPn, saveLastPn } from '../lastPn';

describe('normalizeLastPn', () => {
  it('trims surrounding whitespace', () => {
    expect(normalizeLastPn('  12345678 \n')).toBe('12345678');
  });

  it('returns empty string for null, undefined, empty or whitespace-only input', () => {
    expect(normalizeLastPn(null)).toBe('');
    expect(normalizeLastPn(undefined)).toBe('');
    expect(normalizeLastPn('')).toBe('');
    expect(normalizeLastPn('   ')).toBe('');
  });

  it('rejects values longer than 64 characters and keeps values of exactly 64', () => {
    expect(normalizeLastPn('1'.repeat(64))).toBe('1'.repeat(64));
    expect(normalizeLastPn('1'.repeat(65))).toBe('');
  });
});

describe('loadLastPn / saveLastPn', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('returns empty string when nothing has been saved yet', async () => {
    expect(await loadLastPn()).toBe('');
  });

  it('round-trips the saved PN, trimmed', async () => {
    await saveLastPn(' 12345678 ');
    expect(await loadLastPn()).toBe('12345678');
  });

  it('does not overwrite the stored PN with an empty value', async () => {
    await saveLastPn('12345678');
    await saveLastPn('   ');
    expect(await loadLastPn()).toBe('12345678');
  });
});

describe('clearLastPn', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('removes the stored PN so loadLastPn returns empty string', async () => {
    await saveLastPn('12345678');
    await clearLastPn();
    expect(await loadLastPn()).toBe('');
  });

  it('does nothing when no PN is stored', async () => {
    await expect(clearLastPn()).resolves.toBeUndefined();
    expect(await loadLastPn()).toBe('');
  });
});
