import { createInactivityTracker } from '../inactivity';

describe('createInactivityTracker', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('memanggil onTimeout setelah batas waktu tanpa aktivitas', () => {
    const onTimeout = jest.fn();
    const t = createInactivityTracker(60_000, onTimeout);
    t.start();
    jest.advanceTimersByTime(59_999);
    expect(onTimeout).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('sentuhan memperpanjang waktu', () => {
    const onTimeout = jest.fn();
    const t = createInactivityTracker(60_000, onTimeout);
    t.start();
    jest.advanceTimersByTime(40_000);
    t.touch();
    jest.advanceTimersByTime(40_000);
    expect(onTimeout).not.toHaveBeenCalled();
    jest.advanceTimersByTime(20_000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('check() memicu logout bila waktu lewat saat timer dijeda (app di background)', () => {
    let clock = 0;
    const onTimeout = jest.fn();
    const t = createInactivityTracker(60_000, onTimeout, () => clock);
    t.start();
    clock = 90_000; // timer tidak berjalan, tetapi jam maju
    t.check();
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('tidak memicu setelah stop() dan hanya sekali', () => {
    const onTimeout = jest.fn();
    const t = createInactivityTracker(60_000, onTimeout);
    t.start();
    t.stop();
    jest.advanceTimersByTime(120_000);
    expect(onTimeout).not.toHaveBeenCalled();

    t.start();
    jest.advanceTimersByTime(120_000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});
