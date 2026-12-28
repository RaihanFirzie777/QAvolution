// src/utils/confluenceBody.ts
// Phase 4: pure builder for the Confluence storage-format body (one two-column table per test case).
// Tanpa React dan tanpa modul native.
import type { Project, ProjectRun, RunResult, ScenarioTestCase } from '../types/scenario';
import { DEVICE_LABELS } from '../constants/config';

// ---------- Teks dan escaping ----------

// Membuang karakter yang tidak boleh ada di XML 1.0 (termasuk surrogate yatim).
export function stripInvalidXmlChars(s: string): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0) as number;
    const ok =
      cp === 0x9 ||
      cp === 0xa ||
      cp === 0xd ||
      (cp >= 0x20 && cp <= 0xd7ff) ||
      (cp >= 0xe000 && cp <= 0xfffd) ||
      (cp >= 0x10000 && cp <= 0x10ffff);
    if (ok) out += ch;
  }
  return out;
}

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Kebalikan persis dari escapeXml (satu lintasan agar "&amp;lt;" kembali menjadi "&lt;").
export function unescapeXml(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos);/g, (_m, name: string) => {
    switch (name) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      default:
        return "'";
    }
  });
}

// Buang karakter ilegal, escape, lalu newline menjadi <br/>.
export function textToStorage(s: string): string {
  return escapeXml(stripInvalidXmlChars(s)).replace(/\r\n|\r|\n/g, '<br/>');
}

// ---------- Penomoran, nama, hasil ----------

export function tcNumber(n: number): string {
  return 'TC' + String(n).padStart(2, '0');
}

const JIRA_BROWSE_MARKER = '/browse/';

/**
 * Kunci Jira dari nilai jiraKey untuk parameter macro Jira (Requirement 88.2).
 * Link https://jira.bri.co.id/browse/<kunci> menghasilkan <kunci> saja. Kunci bentuk lama dipakai apa adanya.
 * Query, fragmen, dan garis miring di belakang kunci dibuang. Karakter tidak valid untuk XML dibuang.
 * Nilai kosong, atau yang kosong setelah dibersihkan, menghasilkan string kosong.
 */
export function jiraKeyFromValue(jiraKey: string | undefined): string {
  const value = (jiraKey ?? '').trim();
  const marker = value.indexOf(JIRA_BROWSE_MARKER);
  const raw = marker >= 0 ? value.slice(marker + JIRA_BROWSE_MARKER.length) : value;
  const key = raw.split(/[?#/]/)[0] ?? '';
  return stripInvalidXmlChars(key).trim();
}

/** Macro Jira Confluence dengan parameter key. Kunci di-escape untuk XML. */
export function jiraMacro(key: string): string {
  return `<ac:structured-macro ac:name="jira" ac:schema-version="1"><ac:parameter ac:name="key">${escapeXml(stripInvalidXmlChars(key))}</ac:parameter></ac:structured-macro>`;
}

export function sanitizeDevice(device: string): string {
  const cleaned = device.replace(/[^A-Za-z0-9]/g, '');
  return cleaned === '' ? 'Device' : cleaned;
}

// Tampilan Blocked dan Not run sesuai Daftar_Device (Android, iOS, Huawei).
export function resultCell(result: RunResult | null): string {
  switch (result) {
    case 'Pass':
      return 'PASS | <s>FAILED</s>';
    case 'Fail':
      return '<s>PASS</s> | FAILED';
    case 'Blocked':
      return '<s>PASS</s> | <s>FAILED</s> \u2014 BLOCKED';
    default:
      return '<s>PASS</s> | <s>FAILED</s> \u2014 NOT RUN';
  }
}

// ---------- Rencana lampiran ----------

export type AttachmentPlanItem = {
  testCaseNo: number;
  evidenceId: string;
  uri: string;
  device: string;
  kind: 'image' | 'video';
  filename: string;
  contentType: string;
};

function extensionFor(uri: string, kind: 'image' | 'video'): string {
  const lastSegment = uri.split(/[\\/]/).pop() ?? '';
  const dot = lastSegment.lastIndexOf('.');
  if (dot >= 0) {
    const ext = lastSegment.slice(dot + 1).toLowerCase();
    if (/^[a-z0-9]{1,5}$/.test(ext)) return ext;
  }
  return kind === 'image' ? 'jpg' : 'mp4';
}

// Lebar tampil gambar di halaman Confluence (piksel); tinggi mengikuti rasio. Hanya mengatur tampilan; berkas asli tidak diubah.
export const CONFLUENCE_IMAGE_WIDTH = 225;

// Tipe konten harus sesuai ekstensi berkas yang diunggah. Tipe yang tidak cocok dengan isi/nama
// berkas membuat Confluence tidak mengenali lampiran sebagai gambar.
function contentTypeFor(ext: string, kind: 'image' | 'video'): string {
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'gif':
      return 'image/gif';
    case 'bmp':
      return 'image/bmp';
    case 'webp':
      return 'image/webp';
    case 'heic':
      return 'image/heic';
    case 'heif':
      return 'image/heif';
    case 'mp4':
      return 'video/mp4';
    case 'mov':
      return 'video/quicktime';
    default:
      return kind === 'image' ? 'image/jpeg' : 'video/mp4';
  }
}

/**
 * Personal Number untuk sufiks nama lampiran: hanya huruf dan angka (`9018-7245` menjadi `90187245`).
 * Kosong, null, atau tidak menyisakan karakter valid menghasilkan string kosong (tanpa sufiks PN).
 */
export function sanitizePn(pn: string | null | undefined): string {
  return typeof pn === 'string' ? pn.replace(/[^A-Za-z0-9]/g, '') : '';
}

/**
 * Nama lampiran evidence: `TCxx_<Device>_<n>_<PN>.<ext>`. Tanpa PN valid: `TCxx_<Device>_<n>.<ext>` (bentuk lama).
 * Sufiks PN mencegah dua user yang mengirim TC dan device yang sama saling bentrok di halaman SC yang sama.
 */
export function evidenceFilename(
  tcNo: number,
  device: string,
  n: number,
  ext: string,
  testerPn?: string | null,
): string {
  const pn = sanitizePn(testerPn);
  return `${tcNumber(tcNo)}_${sanitizeDevice(device)}_${n}${pn === '' ? '' : `_${pn}`}.${ext}`;
}

/**
 * Nama berkas yang sudah terunggah, per id evidence (project.sentFilenames). Evidence yang punya nama di sini
 * selalu memakai nama itu; evidence lain mendapat indeks bebas terkecil (lihat planFor).
 */
export type ExistingFilenames = Readonly<Record<string, string>>;

// Memecah nama `TCxx_<Device>_<n>[_<PN>].<ext>` menjadi awalan `TCxx_<Device>` dan indeks n.
// Device dan PN hanya huruf/angka, sehingga garis bawah pertama setelah device memisahkan indeksnya.
const EVIDENCE_NAME_PATTERN = /^(TC\d+_[A-Za-z0-9]+)_(\d+)(?:_[A-Za-z0-9]+)?\.[A-Za-z0-9]+$/;

/** true bila `name` berbentuk nama berkas evidence `TCxx_<Device>_<n>[_<PN>].<ext>` (Pola_Nama_Evidence). */
export function isEvidenceFilename(name: string): boolean {
  return typeof name === 'string' && EVIDENCE_NAME_PATTERN.test(name);
}

function parseEvidenceName(name: string): { prefix: string; n: number } | null {
  const m = EVIDENCE_NAME_PATTERN.exec(name);
  return m ? { prefix: m[1], n: Number(m[2]) } : null;
}

function storedName(existing: ExistingFilenames | undefined, evidenceId: string): string | undefined {
  if (!existing || !Object.prototype.hasOwnProperty.call(existing, evidenceId)) return undefined;
  const name = existing[evidenceId];
  return typeof name === 'string' && name !== '' ? name : undefined;
}

// Satu sumber nama berkas, dipakai attachmentPlan dan builder body.
// Hanya `results` yang dipakai, sehingga draft run di layar run (sebelum disimpan) juga bisa dipakai.
// Tanpa `existing`: indeks = posisi evidence di TC (perilaku lama). Dengan `existing`: nama tersimpan dipakai
// apa adanya, dan evidence lain memakai indeks bebas terkecil per TC dan device yang belum dipakai nama mana pun
// di `existing` atau rencana ini, sehingga tidak ada nama ganda dan nama terkirim tidak bergeser.
function planFor(
  run: Pick<ProjectRun, 'results'>,
  testerPn?: string | null,
  existing?: ExistingFilenames,
): AttachmentPlanItem[][] {
  const used = new Map<string, Set<number>>();
  if (existing) {
    for (const name of Object.values(existing)) {
      const parsed = typeof name === 'string' ? parseEvidenceName(name) : null;
      if (!parsed) continue;
      const set = used.get(parsed.prefix) ?? new Set<number>();
      set.add(parsed.n);
      used.set(parsed.prefix, set);
    }
  }
  return run.results.map((r, i) =>
    r.evidence.map((e, idx) => {
      const ext = extensionFor(e.uri, e.type);
      let filename = storedName(existing, e.id);
      if (filename === undefined) {
        let n = idx + 1;
        if (existing) {
          const prefix = `${tcNumber(i + 1)}_${sanitizeDevice(e.device)}`;
          const taken = used.get(prefix) ?? new Set<number>();
          n = 1;
          while (taken.has(n)) n++;
          taken.add(n);
          used.set(prefix, taken);
        }
        filename = evidenceFilename(i + 1, e.device, n, ext, testerPn);
      }
      return {
        testCaseNo: i + 1,
        evidenceId: e.id,
        uri: e.uri,
        device: e.device,
        kind: e.type,
        filename,
        contentType: contentTypeFor(ext, e.type),
      };
    }),
  );
}

/**
 * `testerPn` opsional: PN tester untuk sufiks nama berkas. Tanpa PN, nama berbentuk lama.
 * `existing` opsional: nama berkas evidence terkirim (project.sentFilenames). Tanpa `existing`, nama berbentuk lama.
 */
export function attachmentPlan(
  run: Pick<ProjectRun, 'results'>,
  testerPn?: string | null,
  existing?: ExistingFilenames,
): AttachmentPlanItem[] {
  return planFor(run, testerPn, existing).flat();
}

/**
 * Nama `existing` untuk sebuah project. Undefined bila project belum punya sentFilenames (penamaan lama).
 * Evidence terkirim yang belum punya nama tersimpan (data lama) memakai nama turunan dari rencana lama,
 * sehingga tidak ikut bergeser dan tidak bentrok dengan evidence baru.
 */
export function existingNamesOf(
  project: Pick<Project, 'sentFilenames' | 'sentEvidenceIds'> | undefined,
  results: Pick<ProjectRun, 'results'>['results'],
  testerPn?: string | null,
): Record<string, string> | undefined {
  const stored = project?.sentFilenames;
  if (!project || !stored) return undefined;
  const out: Record<string, string> = { ...stored };
  const sent = new Set(project.sentEvidenceIds ?? []);
  if (sent.size === 0) return out;
  for (const p of planFor({ results }, testerPn).flat()) {
    if (sent.has(p.evidenceId) && storedName(out, p.evidenceId) === undefined) out[p.evidenceId] = p.filename;
  }
  return out;
}

// ---------- Judul dan tanggal halaman ----------

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

// 'dd MMM yyyy HH:mm', waktu lokal perangkat, tanpa Intl.
export function formatPageDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${pad2(d.getDate())} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function pageTitle(projectTitle: string): string {
  return 'SC - ' + projectTitle.trim();
}

export function datedPageTitle(projectTitle: string, confirmedAt: string): string {
  return `${pageTitle(projectTitle)} (${formatPageDate(confirmedAt)})`;
}

// ---------- Device_Terpakai ----------

/**
 * Label device yang dipakai evidence run, untuk baris "Screen Capture (<device>)".
 * Label dari katalog Daftar_Device (Android, iOS, Huawei) muncul lebih dulu sesuai urutan katalog.
 * Run tanpa evidence menghasilkan daftar kosong.
 */
export function deviceRowLabels(
  run: Pick<ProjectRun, 'results'>,
  catalog: readonly string[] = DEVICE_LABELS,
): string[] {
  const used = new Set<string>();
  for (const r of run.results) for (const e of r.evidence) used.add(e.device);

  const seen = new Set<string>();
  const labels: string[] = [];
  for (const label of catalog) {
    if (used.has(label) && !seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  for (const r of run.results) {
    for (const e of r.evidence) {
      if (!seen.has(e.device)) {
        seen.add(e.device);
        labels.push(e.device);
      }
    }
  }
  return labels;
}

// ---------- Body ----------

export type BodyInput = {
  /** Hanya `results` yang dipakai. Skeleton SC saat persetujuan memakai results tanpa evidence. */
  run: Pick<ProjectRun, 'results'>;
  testCases: ScenarioTestCase[];
  /** Katalog Daftar_Device. Builder hanya membuat baris untuk device yang dipakai run (lihat deviceRowLabels). */
  deviceLabels: readonly string[];
  /**
   * Opsional. Key issue Test Jira per TC: tcId -> key (project.jiraTestKeys, Requirement 95.1).
   * Bila ada key untuk TC, sel No. Test Case memakai macro Jira dengan key itu (Requirement 94.1).
   * Tanpa key, sel hanya berisi "TCxx : " (Requirement 94.2). Link Jira milik TC tidak dipakai di sini.
   */
  jiraTestKeys?: Readonly<Record<string, string>>;
  /** Opsional. PN tester untuk sufiks nama lampiran; harus sama dengan PN pada attachmentPlan. Tanpa PN, nama bentuk lama. */
  testerPn?: string | null;
  /** Opsional. Nama berkas evidence terkirim; harus sama dengan `existing` pada attachmentPlan (satu sumber nama). */
  existingFilenames?: ExistingFilenames;
};

export const MISSING_TEST_CASE = '(test case tidak ditemukan)';
const EXPAND_OPEN =
  '<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Click here to expand...</ac:parameter><ac:rich-text-body>';
export const EXPAND_CLOSE = '</ac:rich-text-body></ac:structured-macro>';
// Heading halaman SC. Ditulis sekali di atas TC 01 (Requirement 27).
export const SCREEN_CAPTURE_HEADING = '<p><strong>TEST SCENARIO DETAIL &amp; SCREEN CAPTURE</strong></p>';

export function row(label: string, value: string): string {
  return `<tr><td><strong>${label}</strong></td><td>${value}</td></tr>`;
}

// Satu capture sebagai fragmen inline (tanpa <p>). Semua capture satu device dibungkus satu paragraf
// oleh expandBody, sehingga tampil berderet ke kanan dan turun baris hanya saat lebar sel habis (Requirement 51).
export function evidenceInline(item: AttachmentPlanItem): string {
  const name = escapeXml(item.filename);
  return item.kind === 'image'
    ? `<ac:image ac:width="${CONFLUENCE_IMAGE_WIDTH}"><ri:attachment ri:filename="${name}"/></ac:image>`
    : `<ac:link><ri:attachment ri:filename="${name}"/></ac:link>`;
}

// Pemisah antar capture dalam satu paragraf. Tanpa spasi, gambar akan menempel satu sama lain.
export const EVIDENCE_SEPARATOR = ' ';

export function expandBody(items: string[]): string {
  return (
    EXPAND_OPEN +
    (items.length === 0 ? '<p>-</p>' : `<p>${items.join(EVIDENCE_SEPARATOR)}</p>`) +
    EXPAND_CLOSE
  );
}

// Satu <li> per baris tidak kosong. Tanpa baris isi, hasilnya "-". Dipakai Input Data dan Expected Result (Requirement 59.1).
export function bulletList(text: string): string {
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim() !== '');
  return lines.length === 0 ? '-' : `<ul>${lines.map((l) => `<li>${textToStorage(l)}</li>`).join('')}</ul>`;
}

export function buildConfluenceStorageBody(input: BodyInput): string {
  const { run, testCases } = input;
  // Baris Screen Capture hanya untuk Device_Terpakai dalam run (Requirement 14.5 dan 14.6).
  const rowLabels = deviceRowLabels(run, input.deviceLabels);
  const byId = new Map<string, ScenarioTestCase>();
  for (const tc of testCases) byId.set(tc.id, tc);
  const plans = planFor(run, input.testerPn, input.existingFilenames);

  // Heading ditulis satu kali di atas TC 01 (Requirement 27.1 dan 27.3). Tanpa TC, body kosong dan heading tidak ditulis.
  // Tiap TC adalah satu section layout single column (seperti "Add section" di editor Confluence).
  // Isinya: "--copy begin--", tabel TC, lalu "--copy end--" di luar tabel (Requirement 27.2).
  const parts: string[] = run.results.length > 0 ? [SCREEN_CAPTURE_HEADING] : [];

  run.results.forEach((res, i) => {
    const tc = byId.get(res.scenarioTestCaseId);
    const no = tcNumber(i + 1);

    let noValue: string;
    let fn: string;
    let scenario: string;
    let inputData: string;
    let steps: string;
    let expected: string;
    if (tc) {
      // Requirement 58.1: sel No. Test Case berisi "TCxx : " (tanpa judul scenario).
      // Requirement 94.1 dan 94.2: dengan key Test di jiraTestKeys, sel berisi "TCxx : " diikuti macro Jira. Tanpa key, hanya "TCxx : ".
      const key = jiraKeyFromValue(input.jiraTestKeys?.[tc.id]);
      noValue = key === '' ? `${no} : ` : `${no} : ${jiraMacro(key)}`;
      fn = textToStorage(tc.functionName);
      scenario = textToStorage(tc.name);
      // Input Data dan Expected Result memakai pola yang sama: satu <li> per baris, baris kosong dilewati (Requirement 59.1).
      inputData = bulletList(tc.testData);
      steps = `<ol>${tc.steps.map((s) => `<li>${textToStorage(s)}</li>`).join('')}</ol>`;
      expected = bulletList(tc.expectedResult);
    } else {
      noValue = `${no} : `;
      fn = scenario = inputData = steps = expected = MISSING_TEST_CASE;
    }

    // Setiap device evidence sudah ada di rowLabels, sehingga evidence selalu masuk barisnya sendiri.
    const perDevice: string[][] = rowLabels.map(() => []);
    for (const item of plans[i]) {
      const idx = rowLabels.indexOf(item.device);
      if (idx >= 0) perDevice[idx].push(evidenceInline(item));
    }

    const rows = [
      row('No. Test Case', noValue),
      row('Function', fn),
      row('Scenario', scenario),
      row('Input Data', inputData),
      row('Steps', steps),
      row('Expected Result', expected),
      row('Result', resultCell(res.result)),
      ...rowLabels.map((label, d) => row(`Screen Capture (${textToStorage(label)})`, expandBody(perDevice[d]))),
    ];
    parts.push(
      '<ac:layout><ac:layout-section ac:type="single"><ac:layout-cell>',
      '<p><em>--copy begin--</em></p>',
      `<table><tbody>${rows.join('')}</tbody></table>`,
      '<p><em>--copy end--</em></p>',
      '</ac:layout-cell></ac:layout-section></ac:layout>',
    );
  });

  return parts.join('');
}
