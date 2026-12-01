import { parseEnv } from '../src/config/env';

const BASE = {
  JWT_SECRET: 'test-secret-test-secret-test-secret-123456',
  NODE_ENV: 'development',
};

describe('konfigurasi logging (env)', () => {
  it('memakai default saat variabel log tidak diisi di development', () => {
    const e = parseEnv({ ...BASE });
    expect(e.LOG_DIR).toBe('./logs');
    expect(e.LOG_RETENTION_DAYS).toBe(14);
    expect(e.LOG_TZ).toBe('Asia/Jakarta');
    expect(e.LOG_TO_CONSOLE).toBe(true);
    expect(e.LOG_ENABLED).toBe(true);
  });

  it('LOG_TO_CONSOLE dan LOG_ENABLED mengikuti NODE_ENV bila tidak diisi', () => {
    const prod = parseEnv({ ...BASE, NODE_ENV: 'production' });
    expect(prod.LOG_TO_CONSOLE).toBe(false);
    expect(prod.LOG_ENABLED).toBe(true);

    const test = parseEnv({ ...BASE, NODE_ENV: 'test' });
    expect(test.LOG_ENABLED).toBe(false);
  });

  it('nilai eksplisit mengalahkan default NODE_ENV', () => {
    const e = parseEnv({ ...BASE, NODE_ENV: 'test', LOG_ENABLED: 'true', LOG_TO_CONSOLE: 'false' });
    expect(e.LOG_ENABLED).toBe(true);
    expect(e.LOG_TO_CONSOLE).toBe(false);
  });

  it('menerima LOG_RETENTION_DAYS di rentang 1-365', () => {
    expect(parseEnv({ ...BASE, LOG_RETENTION_DAYS: '1' }).LOG_RETENTION_DAYS).toBe(1);
    expect(parseEnv({ ...BASE, LOG_RETENTION_DAYS: '365' }).LOG_RETENTION_DAYS).toBe(365);
  });

  it.each(['0', '366', '-3', 'abc', '1.5'])('menolak LOG_RETENTION_DAYS=%s', (value) => {
    expect(() => parseEnv({ ...BASE, LOG_RETENTION_DAYS: value })).toThrow(/LOG_RETENTION_DAYS/);
  });

  it('menolak zona waktu yang tidak dikenal', () => {
    expect(() => parseEnv({ ...BASE, LOG_TZ: 'Mars/Olympus' })).toThrow(/LOG_TZ/);
  });
});
