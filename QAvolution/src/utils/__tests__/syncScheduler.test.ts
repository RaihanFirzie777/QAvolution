// Phase 11 task 7.1: penjadwal pembacaan berkala halaman SC.
// Validates: Requirements 5.2, 5.6
import { createSyncScheduler, syncDelayMs, SYNC_INTERVALS_MS } from '../syncScheduler';

type Deferred = { promise: Promise<boolean>; resolve: (v: boolean) => void; reject: (e: unknown) => void };
function deferred(): Deferred {
  let resolve!: (v: boolean) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<boolean>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const tick = (ms: number) => jest.advanceTimersByTimeAsync(ms);

describe('syncDelayMs', () => {
  it('30, 60, 120, lalu 300 detik (maksimum) menurut jumlah kegagalan', () => {
    expect(SYNC_INTERVALS_MS).toEqual([30_000, 60_000, 120_000, 300_000]);
    expect([0, 1, 2, 3, 4, 50].map((n) => syncDelayMs(n))).toEqual([30_000, 60_000, 120_000, 300_000, 300_000, 300_000]);
    expect(syncDelayMs(-1)).toBe(30_000);
    expect(syncDelayMs(Number.NaN)).toBe(30_000);
  });
});

describe('createSyncScheduler', () => {
  it('membaca segera saat start, lalu tiap 30 detik', async () => {
    const run = jest.fn(async () => true);
    const s = createSyncScheduler({ run });
    s.start();
    await tick(0);
    expect(run).toHaveBeenCalledTimes(1);
    await tick(29_999);
    expect(run).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(run).toHaveBeenCalledTimes(2);
    await tick(30_000);
    expect(run).toHaveBeenCalledTimes(3);
    s.stop();
  });

  it('tidak ada permintaan tumpang tindih: jadwal berikutnya dihitung setelah permintaan selesai', async () => {
    const pending = deferred();
    const run = jest.fn(() => pending.promise);
    const s = createSyncScheduler({ run });
    s.start();
    await tick(120_000); // jauh melewati satu jeda, permintaan masih berjalan
    expect(run).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
    pending.resolve(true);
    await tick(0);
    expect(jest.getTimerCount()).toBe(1);
    await tick(29_999);
    expect(run).toHaveBeenCalledTimes(1);
    run.mockImplementation(async () => true);
    await tick(1);
    expect(run).toHaveBeenCalledTimes(2);
    s.stop();
  });

  it('checkNow saat berjalan mengembalikan promise yang sama dan tidak menambah permintaan', async () => {
    const pending = deferred();
    const run = jest.fn(() => pending.promise);
    const s = createSyncScheduler({ run });
    s.start();
    const a = s.checkNow();
    const b = s.checkNow();
    expect(a).toBe(b);
    expect(run).toHaveBeenCalledTimes(1);
    pending.resolve(true);
    await a;
    run.mockImplementation(async () => true);
    // Setelah selesai, checkNow membuat permintaan baru dan menjadwal ulang tepat satu timer.
    await s.checkNow();
    expect(run).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(1);
    s.stop();
  });

  it('jeda naik 60, 120, 300 detik saat gagal dan kembali 30 detik setelah sukses', async () => {
    let ok = false;
    const run = jest.fn(async () => ok);
    const s = createSyncScheduler({ run });
    s.start();
    await tick(0);
    expect(run).toHaveBeenCalledTimes(1); // gagal #1 -> jeda 60 detik
    expect(s.nextDelayMs()).toBe(60_000);
    await tick(59_999);
    expect(run).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(run).toHaveBeenCalledTimes(2); // gagal #2 -> 120
    expect(s.nextDelayMs()).toBe(120_000);
    await tick(120_000);
    expect(run).toHaveBeenCalledTimes(3); // gagal #3 -> 300
    expect(s.nextDelayMs()).toBe(300_000);
    await tick(299_999);
    expect(run).toHaveBeenCalledTimes(3);
    await tick(1);
    expect(run).toHaveBeenCalledTimes(4); // gagal #4 -> tetap 300
    expect(s.nextDelayMs()).toBe(300_000);
    ok = true;
    await tick(300_000);
    expect(run).toHaveBeenCalledTimes(5); // sukses -> kembali 30
    expect(s.nextDelayMs()).toBe(30_000);
    await tick(30_000);
    expect(run).toHaveBeenCalledTimes(6);
    s.stop();
  });

  it('run yang melempar (async atau sinkron) dihitung gagal tanpa menolak', async () => {
    const run = jest
      .fn<Promise<boolean>, []>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockImplementationOnce(() => {
        throw new Error('sync boom');
      })
      .mockResolvedValue(true);
    const s = createSyncScheduler({ run });
    s.start();
    await tick(0);
    expect(s.nextDelayMs()).toBe(60_000);
    await tick(60_000);
    expect(s.nextDelayMs()).toBe(120_000);
    await tick(120_000);
    expect(s.nextDelayMs()).toBe(30_000);
    expect(run).toHaveBeenCalledTimes(3);
    s.stop();
  });

  it('stop membersihkan timer; hasil permintaan yang masih berjalan tidak menjadwalkan ulang', async () => {
    const pending = deferred();
    const run = jest.fn(() => pending.promise);
    const s = createSyncScheduler({ run });
    s.start();
    s.stop();
    pending.resolve(true);
    await tick(0);
    expect(jest.getTimerCount()).toBe(0);
    await tick(600_000);
    expect(run).toHaveBeenCalledTimes(1);
    await s.checkNow(); // setelah stop tidak membaca lagi
    expect(run).toHaveBeenCalledTimes(1);

    const run2 = jest.fn(async () => true);
    const s2 = createSyncScheduler({ run: run2 });
    s2.start();
    await tick(0);
    expect(jest.getTimerCount()).toBe(1);
    s2.stop();
    expect(jest.getTimerCount()).toBe(0);
    await tick(600_000);
    expect(run2).toHaveBeenCalledTimes(1);
  });

  it('di latar belakang tidak membaca; kembali aktif membaca segera dan melanjutkan jadwal', async () => {
    const run = jest.fn(async () => true);
    const s = createSyncScheduler({ run });
    s.start();
    await tick(0);
    expect(run).toHaveBeenCalledTimes(1);
    s.setActive(false);
    expect(jest.getTimerCount()).toBe(0);
    await tick(300_000);
    expect(run).toHaveBeenCalledTimes(1);
    s.setActive(true);
    await tick(0);
    expect(run).toHaveBeenCalledTimes(2);
    await tick(30_000);
    expect(run).toHaveBeenCalledTimes(3);
    s.stop();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('start saat aplikasi sudah di latar belakang tidak membaca sampai aktif', async () => {
    const run = jest.fn(async () => true);
    const s = createSyncScheduler({ run });
    s.setActive(false);
    s.start();
    await tick(120_000);
    expect(run).not.toHaveBeenCalled();
    s.setActive(true);
    await tick(0);
    expect(run).toHaveBeenCalledTimes(1);
    s.stop();
  });

  it('pembacaan yang selesai saat di latar belakang tidak menjadwalkan timer', async () => {
    const pending = deferred();
    const run = jest.fn(() => pending.promise);
    const s = createSyncScheduler({ run });
    s.start();
    s.setActive(false);
    pending.resolve(true);
    await tick(0);
    expect(jest.getTimerCount()).toBe(0);
    s.stop();
  });

  it('start dua kali tidak menggandakan pembacaan', async () => {
    const run = jest.fn(async () => true);
    const s = createSyncScheduler({ run });
    s.start();
    s.start();
    await tick(0);
    expect(run).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(1);
    s.stop();
  });
});
