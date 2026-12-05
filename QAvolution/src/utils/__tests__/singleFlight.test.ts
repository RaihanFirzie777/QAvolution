// Tes runOnce (Phase 8, task 14.4, Requirement 20.6 dan 20.7).
import { runOnce, type FlightRef } from '../singleFlight';

/** Promise yang diselesaikan dari luar, untuk menahan fn tetap berjalan. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('runOnce', () => {
  it('calls fn once and returns its result', async () => {
    const ref: FlightRef = { current: false };
    const fn = jest.fn(async () => 42);
    await expect(runOnce(ref, fn)).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(ref.current).toBe(false);
  });

  it('does not call fn again while the first call is still pending', async () => {
    const ref: FlightRef = { current: false };
    const gate = deferred<void>();
    const fn = jest.fn(() => gate.promise);

    const first = runOnce(ref, fn);
    const second = runOnce(ref, fn);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(ref.current).toBe(true);
    await expect(second).resolves.toBeUndefined();

    gate.resolve();
    await first;
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('sets the ref synchronously, before any await', () => {
    const ref: FlightRef = { current: false };
    void runOnce(ref, () => new Promise<void>(() => undefined));
    expect(ref.current).toBe(true);
  });

  it('releases the ref after success so a later call runs', async () => {
    const ref: FlightRef = { current: false };
    const fn = jest.fn(async () => 'ok');
    await runOnce(ref, fn);
    await runOnce(ref, fn);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(ref.current).toBe(false);
  });

  it('releases the ref after an error and rethrows it', async () => {
    const ref: FlightRef = { current: false };
    const boom = new Error('boom');
    await expect(runOnce(ref, async () => Promise.reject(boom))).rejects.toBe(boom);
    expect(ref.current).toBe(false);

    const fn = jest.fn(async () => 'after');
    await expect(runOnce(ref, fn)).resolves.toBe('after');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not call fn when the ref is already true', async () => {
    const ref: FlightRef = { current: true };
    const fn = jest.fn(async () => 1);
    await expect(runOnce(ref, fn)).resolves.toBeUndefined();
    expect(fn).not.toHaveBeenCalled();
    expect(ref.current).toBe(true);
  });

  it('accepts a synchronous fn and releases the ref afterwards', async () => {
    const ref: FlightRef = { current: false };
    await expect(runOnce(ref, () => 'sync')).resolves.toBe('sync');
    expect(ref.current).toBe(false);
  });
});
