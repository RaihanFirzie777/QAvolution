// src/store/ids.ts
// Pure unique id generation for store records (Req 7.4).
//
// The id is built from the prefix, the seed timestamp and the seed counter:
//   `${prefix}-${now in base 36}-${counter in base 36}` (upper case)
// For a fixed prefix the mapping (now, counter) -> id is injective, so ids are
// unique as long as the caller never reuses a (now, counter) pair. nextId does
// not mutate the seed: the caller advances `counter` after each call.

export type IdSeed = { counter: number; now: number };

function assertNonNegativeInteger(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`IdSeed.${name} harus bilangan bulat non-negatif`);
  }
}

export function nextId(prefix: string, seed: IdSeed): string {
  assertNonNegativeInteger('counter', seed.counter);
  assertNonNegativeInteger('now', seed.now);
  const time = seed.now.toString(36).toUpperCase();
  const count = seed.counter.toString(36).toUpperCase();
  return `${prefix}-${time}-${count}`;
}
