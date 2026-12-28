import { readFileSync } from 'fs';
import { join } from 'path';
import fc from 'fast-check';
import type { ProjectStatus } from '../../types/scenario';
import type { ProjectTaskOption } from '../defectScope';
import {
  SUGGEST_DELAY_MS,
  SUGGEST_LIMIT,
  SUGGEST_PATTERN,
  localSuggestions,
  mergeSuggestions,
  needsRemote,
  shouldSuggest,
  type TaskKeySuggestion,
} from '../taskKeySuggest';

const REFERENCE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*-\d{3,}$/;

const STATUSES: readonly ProjectStatus[] = ['Draft', 'Approved', 'Completed'];

function option(taskKey: string, taskTitle: string, projectTitle = 'Project'): ProjectTaskOption {
  return { projectId: `p-${taskKey}`, projectTitle, status: STATUSES[0], taskKey, taskTitle };
}

// ---------- Generator ----------

const letter = fc.constantFrom(...'ABCXYZabcxyz'.split(''));
const codeChar = fc.constantFrom(...'ABZabz0129_'.split(''));
const code = fc
  .tuple(letter, fc.array(codeChar, { minLength: 0, maxLength: 6 }))
  .map(([h, t]) => h + t.join(''));
const digits = fc.array(fc.constantFrom(...'0123456789'.split('')), { minLength: 0, maxLength: 6 }).map((d) => d.join(''));
const edge = fc.constantFrom('', ' ', '  ', '\t', '\n', ' \t ');
const noise = fc.constantFrom('', '', '', '/', ' ', '#', '.', 'x', '-', '9');

/** String mirip Pola_Saran: kode, '-', 0 sampai 6 digit, spasi tepi, dan karakter lain di posisi acak. */
const keyLike = fc
  .tuple(edge, noise, code, fc.constantFrom('-', '-', '-', '', '_', ' - '), digits, noise, edge)
  .map(([a, n1, c, dash, d, n2, b]) => `${a}${n1}${c}${dash}${d}${n2}${b}`);

const anyInput: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 6, arbitrary: keyLike },
  { weight: 2, arbitrary: fc.string({ maxLength: 20 }) },
  {
    weight: 2,
    arbitrary: fc.oneof(
      fc.constant(null),
      fc.constant(undefined),
      fc.integer(),
      fc.boolean(),
      fc.constant({ key: 'BRIMO25-123' }),
      fc.constant(['BRIMO25-123']),
    ),
  },
);

const KEY_CODES = ['BRIMO25', 'brimo25', 'BriMo25', 'BRIMO', 'QA'] as const;
const taskKeyArb = fc
  .tuple(fc.constantFrom(...KEY_CODES), fc.integer({ min: 1, max: 1299 }))
  .map(([c, n]) => `${c}-${n}`);
const taskTitleArb = fc.constantFrom('', '   ', 'Login', ' Transfer ', 'Judul Task');
const optionArb = fc
  .tuple(taskKeyArb, taskTitleArb, fc.constantFrom('Project A', 'Project B', 'Rilis 1'), fc.constantFrom(...STATUSES))
  .map(([taskKey, taskTitle, projectTitle, status]) => ({
    projectId: `p-${taskKey}-${projectTitle}`,
    projectTitle,
    status,
    taskKey,
    taskTitle,
  }));

function randomCase(s: string, mask: readonly boolean[]): string {
  return s
    .split('')
    .map((ch, i) => (mask[i % Math.max(1, mask.length)] ? ch.toLowerCase() : ch.toUpperCase()))
    .join('');
}

/** Input: potongan awal key yang ada (huruf acak, spasi tepi), atau string acak. */
function inputArb(options: readonly ProjectTaskOption[]): fc.Arbitrary<string> {
  const fromKey =
    options.length === 0
      ? fc.constant('')
      : fc
          .tuple(
            fc.constantFrom(...options.map((o) => o.taskKey)),
            fc.integer({ min: 0, max: 12 }),
            fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }),
            edge,
            edge,
          )
          .map(([k, len, mask, a, b]) => `${a}${randomCase(k.slice(0, len), mask)}${b}`);
  return fc.oneof({ weight: 4, arbitrary: fromKey }, { weight: 1, arbitrary: fc.string({ maxLength: 8 }) }, {
    weight: 1,
    arbitrary: edge,
  });
}

const SUGGEST_KEYS = ['A-100', 'a-100', 'B-200', 'b-200', 'C-300', 'D-400', 'E-500', 'e-500'] as const;
const suggestionArb: fc.Arbitrary<TaskKeySuggestion> = fc
  .tuple(fc.constantFrom(...SUGGEST_KEYS), fc.constantFrom('', 'Judul', 'Lain'))
  .map(([key, title]) => ({ key, title }));
const suggestionsArb = fc.array(suggestionArb, { minLength: 0, maxLength: 6 });

function uniqueByUpper(items: readonly TaskKeySuggestion[]): TaskKeySuggestion[] {
  const seen = new Set<string>();
  const out: TaskKeySuggestion[] = [];
  for (const item of items) {
    const k = item.key.toUpperCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

// ---------- Properti ----------

describe('taskKeySuggest properti', () => {
  // Feature: phase12-enhancement-2, Property 4: Deteksi Pola_Saran
  it('Property 4: shouldSuggest sama dengan Pola_Saran pada input yang di-trim', () => {
    // **Validates: Requirements 67.1**
    fc.assert(
      fc.property(anyInput, (x) => {
        const expected = typeof x === 'string' && REFERENCE_PATTERN.test(x.trim());
        expect(shouldSuggest(x)).toBe(expected);
      }),
      { numRuns: 300 },
    );
  });

  // Feature: phase12-enhancement-2, Property 5: Saran_Lokal berawalan input
  it('Property 5: localSuggestions berawalan input, unik, urut options, lengkap, dengan title benar', () => {
    // **Validates: Requirements 67.2**
    const scenario = fc
      .array(optionArb, { minLength: 0, maxLength: 10 })
      .chain((options) => fc.tuple(fc.constant(options), inputArb(options)));
    fc.assert(
      fc.property(scenario, ([options, input]) => {
        const result = localSuggestions(options, input);
        const prefix = input.trim().toUpperCase();
        if (prefix === '') {
          expect(result).toEqual([]);
          return;
        }
        for (const item of result) expect(item.key.toUpperCase().startsWith(prefix)).toBe(true);
        const keys = result.map((s) => s.key);
        expect(new Set(keys).size).toBe(keys.length);

        const firstByKey = new Map<string, ProjectTaskOption>();
        for (const o of options) {
          if (o.taskKey.toUpperCase().startsWith(prefix) && !firstByKey.has(o.taskKey)) firstByKey.set(o.taskKey, o);
        }
        // Urutan kemunculan pertama dan setiap option berawalan prefiks punya key di hasil.
        expect(keys).toEqual([...firstByKey.keys()]);
        for (const item of result) {
          const o = firstByKey.get(item.key) as ProjectTaskOption;
          const taskTitle = o.taskTitle.trim();
          expect(item.title).toBe(taskTitle !== '' ? taskTitle : o.projectTitle);
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: phase12-enhancement-2, Property 6: Penggabungan saran
  it('Property 6: mergeSuggestions lokal dulu, unik huruf besar, paling banyak limit', () => {
    // **Validates: Requirements 67.3, 67.23**
    fc.assert(
      fc.property(suggestionsArb, suggestionsArb, fc.integer({ min: 0, max: 5 }), (local, remote, limit) => {
        const m = mergeSuggestions(local, remote, limit);
        expect(m.length).toBeLessThanOrEqual(limit);
        const upper = m.map((s) => s.key.toUpperCase());
        expect(new Set(upper).size).toBe(upper.length);
        for (const item of m) expect(local.includes(item) || remote.includes(item)).toBe(true);

        const uniqueLocal = uniqueByUpper(local);
        const k = Math.min(limit, uniqueLocal.length);
        expect(m.length).toBeGreaterThanOrEqual(k);
        m.slice(0, k).forEach((item, i) => expect(item).toBe(uniqueLocal[i]));
        const localKeys = new Set(uniqueLocal.map((s) => s.key.toUpperCase()));
        for (const item of m.slice(k)) {
          expect(remote.includes(item)).toBe(true);
          expect(localKeys.has(item.key.toUpperCase())).toBe(false);
        }

        expect(mergeSuggestions(local, remote).length).toBeLessThanOrEqual(3);
      }),
      { numRuns: 200 },
    );
  });
});

// ---------- Contoh ----------

describe('taskKeySuggest contoh', () => {
  it('konstanta Batas_Saran, Jeda_Saran, dan Pola_Saran', () => {
    expect(SUGGEST_LIMIT).toBe(3);
    expect(SUGGEST_DELAY_MS).toBe(400);
    expect(SUGGEST_PATTERN.source).toBe('^[A-Za-z][A-Za-z0-9_]*-\\d{3,}$');
    expect(SUGGEST_PATTERN.flags).toBe('');
  });

  it('shouldSuggest', () => {
    expect(shouldSuggest('BRIMO25-123')).toBe(true);
    expect(shouldSuggest('brimo25-1234')).toBe(true);
    expect(shouldSuggest(' BRIMO25-123 ')).toBe(true);
    expect(shouldSuggest('BRIMO25-12')).toBe(false);
    expect(shouldSuggest('BRIMO25-')).toBe(false);
    expect(shouldSuggest('25-123')).toBe(false);
    expect(shouldSuggest('https://jira.bri.co.id/browse/BRIMO25-123')).toBe(false);
    expect(shouldSuggest(null)).toBe(false);
  });

  it('localSuggestions memakai projectTitle bila taskTitle kosong', () => {
    const options = [
      option('BRIMO25-123', '   ', 'Rilis Mobile'),
      option('BRIMO25-1234', ' Login ', 'Rilis Web'),
      option('QA-100', 'Lain'),
    ];
    expect(localSuggestions(options, ' brimo25-123 ')).toEqual([
      { key: 'BRIMO25-123', title: 'Rilis Mobile' },
      { key: 'BRIMO25-1234', title: 'Login' },
    ]);
    expect(localSuggestions(options, '   ')).toEqual([]);
  });

  it('mergeSuggestions tanpa limit paling banyak 3 dan limit 0 menghasilkan []', () => {
    const local = [
      { key: 'A-100', title: 'a' },
      { key: 'B-200', title: 'b' },
    ];
    const remote = [
      { key: 'a-100', title: 'dup' },
      { key: 'C-300', title: 'c' },
      { key: 'D-400', title: 'd' },
    ];
    expect(mergeSuggestions(local, remote)).toEqual([
      { key: 'A-100', title: 'a' },
      { key: 'B-200', title: 'b' },
      { key: 'C-300', title: 'c' },
    ]);
    expect(mergeSuggestions(local, remote, 0)).toEqual([]);
  });

  it('needsRemote', () => {
    const three = [
      { key: 'BRIMO25-123', title: '' },
      { key: 'BRIMO25-1230', title: '' },
      { key: 'BRIMO25-1231', title: '' },
    ];
    expect(needsRemote('BRIMO25-123', three)).toBe(false);
    expect(needsRemote('BRIMO25-123', three.slice(0, 2))).toBe(true);
    expect(needsRemote('BRIMO25-12', [])).toBe(false);
  });
});

describe('Tes_Sumber kemurnian taskKeySuggest.ts', () => {
  const raw = readFileSync(join(__dirname, '..', 'taskKeySuggest.ts'), 'utf8');
  // Komentar dibuang: komentar kepala menyebut React dan jaringan untuk menjelaskan kemurnian.
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  it('tanpa React, modul native, jaringan, AsyncStorage, dan SecureStore', () => {
    expect(code).not.toMatch(/from\s+['"]react['"]/);
    expect(code).not.toContain('react-native');
    expect(code).not.toMatch(/\bfetch\s*\(/);
    expect(code).not.toContain('AsyncStorage');
    expect(code).not.toContain('SecureStore');
  });
});
