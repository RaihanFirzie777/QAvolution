// Phase 9 Requirement 98.8, 98.9, 98.10: konversi langkah TC menjadi Gherkin untuk field
// Cucumber Scenario Xray (customfield_11402). Murni: tanpa React dan tanpa jaringan.
// Xray memvalidasi field itu sebagai Gherkin, jadi tiap baris harus diawali kata kunci.

export type GherkinLanguage = 'en' | 'id';

/**
 * Kata kunci per bahasa. Bahasa yang dipakai HARUS sama dengan bahasa di General Configuration
 * Xray. Bila berbeda, Jira menolak dengan "Cucumber scenario has invalid steps or its language
 * differs from the selected one".
 */
export const GHERKIN_KEYWORDS = {
  en: { given: 'Given', when: 'When', then: 'Then', and: 'And' },
  id: { given: 'Diketahui', when: 'Ketika', then: 'Maka', and: 'Dan' },
} as const satisfies Record<GherkinLanguage, { given: string; when: string; then: string; and: string }>;

/** Bahasa bawaan. Ubah hanya bila General Configuration Xray diubah ke bahasa lain. */
export const GHERKIN_LANGUAGE: GherkinLanguage = 'en';

/** Judul cadangan bila tidak ada langkah dan title kosong (Requirement 98.10). */
const FALLBACK_TITLE = 'test case';

const LEADING_MARKER = /^(?:\d+\s*[.)]|[-*\u2022])\s*/;

export type GherkinInput = {
  steps: string[] | string | null | undefined;
  expectedResult?: string | null;
  title?: string | null;
};

/** Memecah masukan jadi baris bersih: trim, buang penomoran atau bullet awal, lewati baris kosong. */
function cleanLines(value: string[] | string | null | undefined): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    for (const line of item.split(/\r?\n/)) {
      const cleaned = line.trim().replace(LEADING_MARKER, '').trim();
      if (cleaned !== '') out.push(cleaned);
    }
  }
  return out;
}

export function toGherkin(
  { steps, expectedResult, title }: GherkinInput,
  language: GherkinLanguage = GHERKIN_LANGUAGE,
): string {
  const kw = GHERKIN_KEYWORDS[language];
  const lines: string[] = [];

  cleanLines(steps).forEach((step, i) => {
    const keyword = i === 0 ? kw.given : i === 1 ? kw.when : kw.and;
    lines.push(`${keyword} ${step}`);
  });

  if (lines.length === 0) {
    const fallback = (title ?? '').trim();
    lines.push(`${kw.given} ${fallback !== '' ? fallback : FALLBACK_TITLE}`);
  }

  const expected = cleanLines(expectedResult).join('; ');
  if (expected !== '') lines.push(`${kw.then} ${expected}`);

  return lines.join('\n');
}
