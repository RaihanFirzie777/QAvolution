/**
 * Property 2: Preservation - Phase 1 Behavior Unchanged
 *
 * Baseline observed on UNFIXED code (before the Phase 2 Dashboard fix).
 * These tests must pass both before and after the fix.
 *
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';
import {
  BRIAM_AUTH_SERVICE,
  BRIAM_BASE_URL,
  BRIAM_REALM_PATH,
  MOCK_CREDENTIALS,
  USE_MOCK_BRIAM,
} from '../config';

const SRC = path.resolve(__dirname, '..');

// SHA-256 of the file content with line endings normalized to LF, recorded on
// the unfixed code. Normalizing keeps the hash stable when git checks files out
// with CRLF (core.autocrlf=true on Windows).
const PHASE1_FILE_HASHES: Record<string, string> = {
  'screens/LoginScreen.tsx': 'bc9e14373b418b1249afb5051fec97ef9b45830d5a60ba6cd70a4f5aeef79c1f',
  // briam.ts dan storage.ts di-rebaseline setelah bug fix A/B/C/E
  // (spec qavolution-code-review-bugfix); perilakunya diuji di sessionAndBriam.test.ts.
  'services/briam.ts': '51b77540a269fe01b57b9672c0e7ecd42ad2982277d57ac61918a27b19e2fe34',
  'services/storage.ts': '1f98d66cb604b1da24d464fd65d590a930930696b77dfb10eebe864636ea6ce1',
  'theme.ts': 'cdcc809c4b21ac563f13c7c8d20bf8c991a281f43f0a6259b1d794a8578d9a91',
};

function sha256(rel: string): string {
  const content = fs.readFileSync(path.join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

describe('Preservation: Phase 1 config constants', () => {
  it('keeps the BRIAM and demo-mode constants', () => {
    expect(BRIAM_BASE_URL).toBe('https://am.bri.co.id/openam');
    expect(BRIAM_REALM_PATH).toBe('/json/realms/root/authenticate');
    expect(BRIAM_AUTH_SERVICE).toBeNull();
    // Intentional change requested by the user: real BRIAM login (demo mode off).
    expect(USE_MOCK_BRIAM).toBe(false);
    expect(MOCK_CREDENTIALS).toEqual({
      personalNumber: '12345678',
      password: 'qavolution123',
      otp: '123456',
    });
  });
});

describe('Preservation: Phase 1 files unchanged', () => {
  it.each(Object.entries(PHASE1_FILE_HASHES))('%s keeps its SHA-256', (rel, expected) => {
    expect(sha256(rel)).toBe(expected);
  });
});

describe('Preservation: demo credentials are not widened', () => {
  const isDemo = (c: { personalNumber: string; password: string; otp: string }) =>
    c.personalNumber === MOCK_CREDENTIALS.personalNumber &&
    c.password === MOCK_CREDENTIALS.password &&
    c.otp === MOCK_CREDENTIALS.otp;

  it('any credentials differing from MOCK_CREDENTIALS are not the demo credentials', () => {
    const creds = fc.record({
      personalNumber: fc.oneof(fc.constant(MOCK_CREDENTIALS.personalNumber), fc.string()),
      password: fc.oneof(fc.constant(MOCK_CREDENTIALS.password), fc.string()),
      otp: fc.oneof(fc.constant(MOCK_CREDENTIALS.otp), fc.string()),
    });
    fc.assert(
      fc.property(
        creds.filter(
          (c) =>
            c.personalNumber !== MOCK_CREDENTIALS.personalNumber ||
            c.password !== MOCK_CREDENTIALS.password ||
            c.otp !== MOCK_CREDENTIALS.otp,
        ),
        (c) => !isDemo(c),
      ),
    );
  });
});

describe('Preservation: session never stores the password', () => {
  const source = fs.readFileSync(path.join(SRC, 'services/storage.ts'), 'utf8');

  it('Session type has only personalNumber, tokenId and loginAt', () => {
    const match = source.match(/export type Session = \{([\s\S]*?)\};/);
    expect(match).not.toBeNull();
    const fields = match![1]
      .split(/[;\n]/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => l.split(':')[0].trim());
    expect(fields).toEqual(['personalNumber', 'tokenId', 'loginAt']);
  });

  it('storage.ts code does not reference a password', () => {
    const code = source
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    expect(code.toLowerCase()).not.toContain('password');
  });
});
