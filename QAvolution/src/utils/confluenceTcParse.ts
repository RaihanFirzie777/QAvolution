// Phase 11 Requirement 4.1 dan 4.5: pembaca halaman SC. Kebalikan dari buildConfluenceStorageBody
// (confluenceBody.ts), toleran terhadap variasi HTML hasil edit manual di Confluence.
// Fungsi murni, tanpa throw, tidak mengubah masukan. Tanpa React dan tanpa modul native.

export type ParsedScResult = 'Pass' | 'Fail' | 'Blocked';

export type ParsedScTc = {
  /** Urutan tabel TC di halaman, mulai dari 1 (sama dengan posisi di applyTcUpdates). */
  position: number;
  /** Nomor dari "TCxx" pada sel No. Test Case. null bila tidak terbaca. */
  testCaseNo: number | null;
  /** Key Jira dari macro Jira di sel No. Test Case. null bila tidak ada. */
  jiraKey: string | null;
  functionName: string;
  /** Isi baris Scenario. */
  name: string;
  /** Item Input Data digabung newline. Sel "-" atau kosong menjadi string kosong. */
  testData: string;
  steps: string[];
  /** Item Expected Result digabung newline. Sel "-" atau kosong menjadi string kosong. */
  expectedResult: string;
  /** null untuk NOT RUN atau kolom Result yang tidak terbaca. */
  result: ParsedScResult | null;
  /**
   * false bila baris wajib (Function, Scenario, Steps, Expected Result) tidak ada, kosong, atau tidak terbaca.
   * Pemanggil tidak boleh menimpa isi lokal dengan nilai kosong dari TC yang tidak lengkap (Requirement 4.5).
   */
  complete: boolean;
};

// Sama dengan MISSING_TEST_CASE di confluenceBody.ts (TC yang tidak ditemukan saat halaman dibuat).
const MISSING_TEST_CASE = '(test case tidak ditemukan)';

const TABLE = /<table\b[^>]*>[\s\S]*?<\/table>/gi;
const ROW = /<tr(?:\s[^>]*)?>([\s\S]*?)<\/tr>/gi;
const CELL = /<t[dh](?:\s[^>]*)?>([\s\S]*?)<\/t[dh]>/gi;
const LIST_ITEM = /<li(?:\s[^>]*)?>([\s\S]*?)<\/li>/gi;
const JIRA_MACRO = /<ac:structured-macro\b[^>]*\bac:name\s*=\s*["']jira["'][^>]*>([\s\S]*?)<\/ac:structured-macro>/i;
const KEY_PARAM = /<ac:parameter\b[^>]*\bac:name\s*=\s*["']key["'][^>]*>([\s\S]*?)<\/ac:parameter>/i;
const STRIKE =
  /<(s|del|strike)\b[^>]*>([\s\S]*?)<\/\1\s*>|<span\b[^>]*line-through[^>]*>([\s\S]*?)<\/span\s*>/gi;
const TC_NUMBER = /^tc\s*0*(\d+)(?!\d)/i;
const TC_JIRA_TEXT = /^tc\s*0*\d+\s*:\s*([A-Z][A-Z0-9_]*-\d+)/i;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

// Satu lintasan agar "&amp;lt;" kembali menjadi "&lt;". Entitas yang tidak dikenal dibiarkan.
function decodeEntities(s: string): string {
  return s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, dec?: string, hex?: string, name?: string) => {
    if (name !== undefined) return NAMED_ENTITIES[name.toLowerCase()] ?? m;
    const cp = dec !== undefined ? Number(dec) : parseInt(hex as string, 16);
    if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) return m;
    try {
      return String.fromCodePoint(cp);
    } catch {
      return m;
    }
  });
}

/**
 * Teks dari isi sel: kebalikan textToStorage. <br/> dan akhir blok menjadi newline, tag dibuang,
 * entitas dibuka, spasi tepi tiap baris dan tepi teks dipangkas.
 */
function cellText(html: string): string {
  const s = html
    .replace(/ *[\r\n\t][ \t\r\n]*/g, ' ') // pemformatan sumber, bukan isi
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|h[1-6]|li|ul|ol)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '');
  return decodeEntities(s)
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .join('\n')
    .trim();
}

function listItems(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(LIST_ITEM)) out.push(cellText(m[1]));
  return out.filter((t) => t !== '');
}

function nonEmptyLines(text: string): string[] {
  return text.split('\n').filter((l) => l !== '');
}

/** Input Data dan Expected Result: item <li> digabung newline. "-" tanpa list berarti kosong. */
function bulletText(html: string): string {
  const items = listItems(html);
  const lines = items.length > 0 ? items : nonEmptyLines(cellText(html));
  const joined = lines.join('\n');
  if (items.length === 0 && joined === '-') return '';
  return joined === MISSING_TEST_CASE ? '' : joined;
}

function stepsOf(html: string): string[] {
  const items = listItems(html);
  const steps = items.length > 0 ? items : nonEmptyLines(cellText(html));
  if (items.length === 0 && steps.length === 1 && (steps[0] === '-' || steps[0] === MISSING_TEST_CASE)) return [];
  return steps;
}

function singleText(html: string): string {
  const t = cellText(html);
  return t === MISSING_TEST_CASE ? '' : t;
}

function resultOf(html: string): ParsedScResult | null {
  const text = cellText(html).toUpperCase();
  if (!/\bPASS\b/.test(text) || !/\bFAIL(?:ED)?\b/.test(text)) return null;
  let passStruck = false;
  let failStruck = false;
  for (const m of html.matchAll(STRIKE)) {
    const struck = cellText(m[2] ?? m[3] ?? '').toUpperCase();
    if (/\bPASS\b/.test(struck)) passStruck = true;
    if (/\bFAIL(?:ED)?\b/.test(struck)) failStruck = true;
  }
  if (!passStruck && failStruck) return 'Pass';
  if (passStruck && !failStruck) return 'Fail';
  if (passStruck && failStruck && !/NOT\s*RUN/.test(text) && /\bBLOCKED\b/.test(text)) return 'Blocked';
  return null;
}

function jiraKeyOf(html: string, text: string): string | null {
  const macro = JIRA_MACRO.exec(html);
  const param = macro ? KEY_PARAM.exec(macro[1]) : null;
  const key = param ? cellText(param[1]) : '';
  if (key !== '') return key;
  const fromText = TC_JIRA_TEXT.exec(text);
  return fromText ? fromText[1] : null;
}

type Label = 'no' | 'function' | 'scenario' | 'input' | 'steps' | 'expected' | 'result';

function labelOf(html: string): Label | null {
  const t = cellText(html).toLowerCase().replace(/\s+/g, ' ').replace(/\s*:$/, '');
  if (/^no\.?\s*test\s*case$/.test(t)) return 'no';
  switch (t) {
    case 'function':
      return 'function';
    case 'scenario':
      return 'scenario';
    case 'input data':
      return 'input';
    case 'steps':
      return 'steps';
    case 'expected result':
      return 'expected';
    case 'result':
      return 'result';
    default:
      return null;
  }
}

function parseTable(table: string, position: number): ParsedScTc | null {
  const cells = new Map<Label, string>();
  for (const row of table.matchAll(ROW)) {
    const tds = [...row[1].matchAll(CELL)].map((m) => m[1]);
    if (tds.length < 2) continue;
    const label = labelOf(tds[0]);
    if (label !== null && !cells.has(label)) cells.set(label, tds[1]);
  }
  const noCell = cells.get('no');
  if (noCell === undefined) return null;

  const noText = cellText(noCell);
  const no = TC_NUMBER.exec(noText);
  const fn = cells.has('function') ? singleText(cells.get('function') as string) : '';
  const name = cells.has('scenario') ? singleText(cells.get('scenario') as string) : '';
  const steps = cells.has('steps') ? stepsOf(cells.get('steps') as string) : [];
  const expectedResult = cells.has('expected') ? bulletText(cells.get('expected') as string) : '';
  const testData = cells.has('input') ? bulletText(cells.get('input') as string) : '';
  const result = cells.has('result') ? resultOf(cells.get('result') as string) : null;

  return {
    position,
    testCaseNo: no ? Number(no[1]) : null,
    jiraKey: jiraKeyOf(noCell, noText),
    functionName: fn,
    name,
    testData,
    steps,
    expectedResult,
    result,
    complete: fn !== '' && name !== '' && steps.length > 0 && expectedResult !== '',
  };
}

/**
 * Membaca halaman SC (storage format) menjadi daftar TC, satu entri per tabel yang memuat baris "No. Test Case",
 * berurutan sesuai halaman. Tidak pernah throw; masukan bukan string atau tanpa TC menghasilkan [].
 */
export function parseScPage(storageBody: string): ParsedScTc[] {
  try {
    if (typeof storageBody !== 'string') return [];
    const out: ParsedScTc[] = [];
    for (const m of storageBody.matchAll(TABLE)) {
      const parsed = parseTable(m[0], out.length + 1);
      if (parsed !== null) out.push(parsed);
    }
    return out;
  } catch {
    return [];
  }
}

// ---------- Evidence (Phase 12 Requirement 33.3 dan 33.12) ----------

export type ParsedScCaptureItem = { filename: string; kind: 'image' | 'video' };

export type ParsedScCapture = { device: string; items: ParsedScCaptureItem[] };

export type ParsedScEvidence = {
  /** Sama dengan ParsedScTc.position untuk tabel TC yang sama (aturan tabel TC sama dengan parseScPage). */
  position: number;
  /** Satu entri per baris "Screen Capture (<device>)", berurutan sesuai tabel. */
  captures: ParsedScCapture[];
};

const SCREEN_CAPTURE_LABEL = /^screen\s*capture\s*\(([\s\S]*)\)\s*:?$/i;
// Gambar (<ac:image>) dan video (<ac:link>), berurutan sesuai dokumen.
const EVIDENCE_MACRO = /<ac:(image|link)\b[^>]*>([\s\S]*?)<\/ac:\1\s*>/gi;
const ATTACHMENT_FILENAME = /<ri:attachment\b[^>]*?\bri:filename\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

function captureItems(html: string): ParsedScCaptureItem[] {
  const out: ParsedScCaptureItem[] = [];
  for (const m of html.matchAll(EVIDENCE_MACRO)) {
    const att = ATTACHMENT_FILENAME.exec(m[2]);
    if (!att) continue; // <ac:link> ke halaman atau gambar eksternal, bukan lampiran
    const filename = decodeEntities(att[1] ?? att[2] ?? '').trim();
    if (filename === '') continue;
    out.push({ filename, kind: m[1].toLowerCase() === 'image' ? 'image' : 'video' });
  }
  return out;
}

function parseEvidenceTable(table: string): ParsedScCapture[] | null {
  let isTc = false;
  const captures: ParsedScCapture[] = [];
  for (const row of table.matchAll(ROW)) {
    const tds = [...row[1].matchAll(CELL)].map((m) => m[1]);
    if (tds.length < 2) continue;
    if (labelOf(tds[0]) === 'no') {
      isTc = true;
      continue;
    }
    const label = SCREEN_CAPTURE_LABEL.exec(cellText(tds[0]));
    if (label) captures.push({ device: label[1].trim(), items: captureItems(tds[1]) });
  }
  return isTc ? captures : null;
}

/**
 * Membaca lampiran evidence halaman SC per tabel TC: satu ParsedScCapture per baris "Screen Capture (<device>)",
 * <ac:image> dengan ri:attachment menjadi image dan <ac:link> dengan ri:attachment menjadi video, berurutan.
 * Label device dan nama berkas dibuka entitasnya. Tabel TC tanpa baris Screen Capture menghasilkan captures [].
 * Tidak pernah throw; masukan bukan string menghasilkan [].
 */
export function parseScEvidence(storageBody: string): ParsedScEvidence[] {
  try {
    if (typeof storageBody !== 'string') return [];
    const out: ParsedScEvidence[] = [];
    for (const m of storageBody.matchAll(TABLE)) {
      const captures = parseEvidenceTable(m[0]);
      if (captures !== null) out.push({ position: out.length + 1, captures });
    }
    return out;
  } catch {
    return [];
  }
}
