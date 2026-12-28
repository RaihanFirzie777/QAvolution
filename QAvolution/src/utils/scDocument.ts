// src/utils/scDocument.ts
// Phase 12: model murni isi SC_Page (ScDocument) untuk Preview dan PDF_Lokal.
// Tanpa React dan tanpa modul native. Fungsi di sini tidak mengubah masukannya (Requirement 31.9).
import type { Project, ProjectRun, ProjectStatus, ScenarioTestCase } from '../types/scenario';
import {
  MISSING_TEST_CASE,
  attachmentPlan,
  deviceRowLabels,
  existingNamesOf,
  jiraKeyFromValue,
  type AttachmentPlanItem,
} from './confluenceBody';
import type { ParsedScEvidence, ParsedScTc } from './confluenceTcParse';

// ---------- Tipe ----------

export type ScResult = 'Pass' | 'Fail' | 'Blocked' | null;

export type ScCaptureItem = { filename: string; kind: 'image' | 'video'; localUri?: string };

export type ScCapture = { device: string; items: ScCaptureItem[] };

export type ScDocTc = {
  /** 1-based, urutan hasil run. */
  no: number;
  /** Dari jiraKeyFromValue(project.jiraTestKeys[tcId]); kosong menjadi null. */
  jiraKey: string | null;
  functionName: string;
  /** Scenario. */
  name: string;
  testData: string;
  steps: string[];
  expectedResult: string;
  result: ScResult;
  /** true: semua kolom teks berisi MISSING_TEST_CASE. */
  missing: boolean;
  /** Satu entri per device di deviceRowLabels(run), boleh items kosong. */
  captures: ScCapture[];
};

export type ScSummary = { pass: number; fail: number; blocked: number; notYet: number; total: number };

export type ScDocumentMeta = {
  /** Judul project, atau judul halaman tanpa "SC - ". */
  title: string;
  productName: string | null;
  status: ProjectStatus | null;
  testerPn: string | null;
  /** ISO 8601. */
  exportedAt: string;
};

export type ScDocument = {
  source: 'local' | 'confluence';
  meta: ScDocumentMeta;
  summary: ScSummary;
  tcs: ScDocTc[];
};

// ---------- Ringkasan ----------

/** Jumlah Pass, Fail, Blocked, dan Not yet (hasil null atau tidak dikenal). Total sama dengan jumlah TC. */
export function scSummary(tcs: readonly Pick<ScDocTc, 'result'>[]): ScSummary {
  let pass = 0;
  let fail = 0;
  let blocked = 0;
  let notYet = 0;
  for (const tc of tcs) {
    switch (tc.result) {
      case 'Pass':
        pass++;
        break;
      case 'Fail':
        fail++;
        break;
      case 'Blocked':
        blocked++;
        break;
      default:
        notYet++;
    }
  }
  return { pass, fail, blocked, notYet, total: tcs.length };
}

// ---------- Dari data lokal ----------

export type ScDocumentFromProjectInput = {
  project: Pick<Project, 'title' | 'status' | 'jiraTestKeys' | 'sentFilenames' | 'sentEvidenceIds'>;
  testCases: readonly ScenarioTestCase[];
  run: Pick<ProjectRun, 'results'>;
  productName: string | null;
  testerPn: string | null;
  /** Katalog Daftar_Device; bawaan DEVICE_LABELS (lewat deviceRowLabels). */
  deviceLabels?: readonly string[];
  now: Date;
};

function captureItemOf(p: AttachmentPlanItem): ScCaptureItem {
  return { filename: p.filename, kind: p.kind, localUri: p.uri };
}

/**
 * ScDocument Versi_Lokal. Nama berkas evidence sama persis dengan yang dikirim ke Confluence
 * (existingNamesOf lalu attachmentPlan), dan daftar Capture_Device setiap TC sama dengan deviceRowLabels(run).
 * Device tanpa evidence di TC itu tetap ada dengan items kosong, seperti baris "Screen Capture" di SC_Page.
 */
export function scDocumentFromProject(input: ScDocumentFromProjectInput): ScDocument {
  const { project, testCases, run, productName, testerPn, deviceLabels, now } = input;

  const byId = new Map<string, ScenarioTestCase>();
  for (const tc of testCases) byId.set(tc.id, tc);

  const rowLabels = deviceRowLabels(run, deviceLabels);
  const existing = existingNamesOf(project, run.results, testerPn);
  const plan = attachmentPlan(run, testerPn, existing);

  // Rencana per TC (testCaseNo 1-based), urutan rencana tetap.
  const planByTc: AttachmentPlanItem[][] = run.results.map(() => []);
  for (const p of plan) {
    const bucket = planByTc[p.testCaseNo - 1];
    if (bucket) bucket.push(p);
  }

  const tcs: ScDocTc[] = run.results.map((res, i) => {
    const tc = byId.get(res.scenarioTestCaseId);
    const items = planByTc[i] ?? [];
    const captures: ScCapture[] = rowLabels.map((device) => ({
      device,
      items: items.filter((p) => p.device === device).map(captureItemOf),
    }));
    const result: ScResult = res.result ?? null;

    if (!tc) {
      return {
        no: i + 1,
        jiraKey: null,
        functionName: MISSING_TEST_CASE,
        name: MISSING_TEST_CASE,
        testData: MISSING_TEST_CASE,
        steps: [MISSING_TEST_CASE],
        expectedResult: MISSING_TEST_CASE,
        result,
        missing: true,
        captures,
      };
    }

    const key = jiraKeyFromValue(project.jiraTestKeys?.[tc.id]);
    return {
      no: i + 1,
      jiraKey: key === '' ? null : key,
      functionName: tc.functionName,
      name: tc.name,
      testData: tc.testData,
      steps: [...tc.steps],
      expectedResult: tc.expectedResult,
      result,
      missing: false,
      captures,
    };
  });

  return {
    source: 'local',
    meta: {
      title: project.title,
      productName,
      status: project.status,
      testerPn,
      exportedAt: now.toISOString(),
    },
    summary: scSummary(tcs),
    tcs,
  };
}

// ---------- Dari SC_Page ----------

/**
 * ScDocument Versi_Confluence dari hasil parseScPage dan parseScEvidence (Requirement 33.3).
 * Evidence dipasangkan lewat position; TC tanpa entri evidence mendapat captures []. no = position.
 * Kolom teks diambil apa adanya dari ParsedScTc (MISSING_TEST_CASE sudah dibaca parser sebagai kosong),
 * sehingga missing selalu false. Masukan tidak diubah.
 */
export function scDocumentFromPage(
  parsed: readonly ParsedScTc[],
  evidence: readonly ParsedScEvidence[],
  meta: ScDocumentMeta,
): ScDocument {
  const byPosition = new Map<number, ParsedScEvidence>();
  for (const e of evidence) if (!byPosition.has(e.position)) byPosition.set(e.position, e);

  const tcs: ScDocTc[] = parsed.map((tc) => ({
    no: tc.position,
    jiraKey: tc.jiraKey,
    functionName: tc.functionName,
    name: tc.name,
    testData: tc.testData,
    steps: [...tc.steps],
    expectedResult: tc.expectedResult,
    result: tc.result,
    missing: false,
    captures: (byPosition.get(tc.position)?.captures ?? []).map((c) => ({
      device: c.device,
      items: c.items.map((it) => ({ filename: it.filename, kind: it.kind })),
    })),
  }));

  return { source: 'confluence', meta: { ...meta }, summary: scSummary(tcs), tcs };
}

// ---------- Judul ----------

const SC_TITLE_PREFIX = 'SC - ';

/**
 * Judul project dari judul SC_Page: awalan "SC - " dibuang satu kali, lalu dipangkas.
 * Kebalikan pageTitle: scTitleFromPageTitle(pageTitle(t)) === t.trim(). Judul tanpa awalan hanya dipangkas.
 */
export function scTitleFromPageTitle(title: string | null): string {
  if (typeof title !== 'string') return '';
  const s = title.trimStart();
  const body = s.startsWith(SC_TITLE_PREFIX) ? s.slice(SC_TITLE_PREFIX.length) : s;
  return body.trim();
}

// ---------- Pilihan versi Preview ----------

export type ScPreviewMode = 'local' | 'confluence';

/**
 * Pilihan versi Layar_Preview (Requirement 33.1, 33.2): ['local', 'confluence'] bila project punya SC_Page
 * (scPage.pageId tidak kosong setelah dipangkas), selain itu ['local'] saja.
 */
export function previewModesOf(project: Pick<Project, 'scPage'>): ScPreviewMode[] {
  const pageId = project.scPage?.pageId;
  return typeof pageId === 'string' && pageId.trim() !== '' ? ['local', 'confluence'] : ['local'];
}
