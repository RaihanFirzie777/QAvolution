import fc from 'fast-check';
import {
  LOG_FIELDS,
  logFileName,
  pickAllowed,
  sanitizeText,
  sessionRef,
} from '../src/logging/logEntry';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// Zones with a fixed UTC offset (no DST), so the expected local date can be computed independently.
const FIXED_OFFSET_ZONES = [
  { tz: 'Asia/Jakarta', offsetMin: 7 * 60 },
  { tz: 'Asia/Tokyo', offsetMin: 9 * 60 },
  { tz: 'Asia/Kolkata', offsetMin: 5 * 60 + 30 },
  { tz: 'UTC', offsetMin: 0 },
];

const localDateOf = (ms: number, offsetMin: number): string =>
  new Date(ms + offsetMin * MINUTE_MS).toISOString().slice(0, 10);

describe('logFileName', () => {
  it('uses the Jakarta date at the 23:59:59 and 00:00:00 boundaries', () => {
    // 16:59:59 UTC is 23:59:59 in Asia/Jakarta (UTC+7) on 2025-01-31.
    expect(logFileName(new Date(Date.UTC(2025, 0, 31, 16, 59, 59)), 'Asia/Jakarta')).toBe(
      'log-2025-01-31.log',
    );
    // 17:00:00 UTC is 00:00:00 in Asia/Jakarta on 2025-02-01.
    expect(logFileName(new Date(Date.UTC(2025, 0, 31, 17, 0, 0)), 'Asia/Jakarta')).toBe(
      'log-2025-02-01.log',
    );
  });

  // Feature: phase5-api-gateway, Property 1: file name matches the local date in the timezone
  it('matches the local calendar date in the timezone for any instant', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2035, 11, 31, 23, 59, 59) }),
        fc.constantFrom(...FIXED_OFFSET_ZONES),
        (ms, zone) => {
          const name = logFileName(new Date(ms), zone.tz);
          expect(name).toMatch(/^log-\d{4}-\d{2}-\d{2}\.log$/);
          expect(name).toBe(`log-${localDateOf(ms, zone.offsetMin)}.log`);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: phase5-api-gateway, Property 1: file name matches the local date at midnight boundaries
  it('switches file exactly at local midnight, within a few seconds on either side', () => {
    const jakartaOffset = 7 * 60;
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 365 * 5 }),
        fc.integer({ min: -5_000, max: 5_000 }),
        (dayIndex, deltaMs) => {
          const localMidnightUtc = Date.UTC(2024, 0, 1) + dayIndex * DAY_MS - jakartaOffset * MINUTE_MS;
          const ms = localMidnightUtc + deltaMs;
          expect(logFileName(new Date(ms), 'Asia/Jakarta')).toBe(
            `log-${localDateOf(ms, jakartaOffset)}.log`,
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('pickAllowed', () => {
  // Feature: phase5-api-gateway, Property 3: only allowlisted fields survive
  it('keeps only allowlisted fields and their values', () => {
    fc.assert(
      fc.property(
        fc.dictionary(
          fc.oneof(fc.constantFrom(...LOG_FIELDS), fc.string()),
          fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null)),
        ),
        (input) => {
          const out = pickAllowed(input) as Record<string, unknown>;
          const allowed: readonly string[] = LOG_FIELDS;
          for (const key of Object.keys(out)) {
            expect(allowed).toContain(key);
          }
          for (const key of LOG_FIELDS) {
            if (Object.prototype.hasOwnProperty.call(input, key)) {
              expect(out[key]).toEqual(input[key]);
            } else {
              expect(Object.prototype.hasOwnProperty.call(out, key)).toBe(false);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('drops secret-looking fields such as password and tokenId', () => {
    const out = pickAllowed({
      event: 'login_failed',
      password: 'hunter2',
      tokenId: 'abc',
      message: 'ok',
    });
    expect(out).toEqual({ event: 'login_failed', message: 'ok' });
  });
});

describe('sanitizeText and log line shape', () => {
  const controlChar = fc.constantFrom(
    '\n',
    '\r',
    '\t',
    '\u0000',
    '\u001b',
    '\u007f',
    '\u0085',
    '\u2028',
    '\u2029',
  );

  // Feature: phase5-api-gateway, Property 4: a message with control characters serializes to one line
  it('serializes a message containing any control characters to exactly one line', () => {
    fc.assert(
      fc.property(
        fc
          .array(fc.oneof(fc.string({ unit: 'binary', maxLength: 10 }), controlChar), {
            maxLength: 30,
          })
          .map((parts) => parts.join('')),
        (message) => {
          const entry = pickAllowed({
            ts: new Date(0).toISOString(),
            level: 'warn',
            source: 'FE',
            event: 'login_failed',
            message: sanitizeText(message),
          });
          const line = JSON.stringify(entry);
          expect(line).not.toMatch(/[\r\n\u2028\u2029\u0085\u0000-\u001F\u007F-\u009F]/);
          expect(line.split('\n')).toHaveLength(1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('removes \\r and \\n and truncates to the given length', () => {
    expect(sanitizeText('abc\r\ndef')).toBe('abcdef');
    expect(sanitizeText('x'.repeat(600))).toHaveLength(500);
    expect(sanitizeText('abcdef', 3)).toBe('abc');
  });
});

describe('sessionRef', () => {
  it('returns the first 8 hex characters of SHA-256 of the session id', () => {
    // sha256("abc") starts with ba7816bf.
    expect(sessionRef('abc')).toBe('ba7816bf');
    expect(sessionRef('any-session-id')).toMatch(/^[0-9a-f]{8}$/);
  });
});
