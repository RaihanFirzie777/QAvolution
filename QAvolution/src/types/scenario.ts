// src/types/scenario.ts
// Phase 4: scenario testing data model.
import type { ConfluenceState } from './confluence';

export type ProjectMode = 'manual' | 'ai';
export type ProjectStatus = 'Draft' | 'Approved' | 'Completed';
/** Asal project: dibuat dari impor file, atau dari form manual. Data lama tanpa field ini dianggap manual. */
export type ProjectSource = 'import' | 'manual';
export type RunResult = 'Pass' | 'Fail' | 'Blocked';
export type ScenarioType = 'Normal' | 'Variasi' | 'Abnormal';

/** Halaman SC yang dibuat saat persetujuan project (Phase 9 Requirement 15). */
export type ScPageRef = {
  pageId: string;
  pageUrl: string;
};

export type Project = {
  id: string;
  title: string;
  productId: string; // must exist in PRODUCT_APPS
  mode: ProjectMode;
  frdText: string | null; // null for 'manual'; non-blank for 'ai'
  trdText: string | null; // null for 'manual' and for a blank TRD
  confluenceFolderUrl: string | null; // folder (parent page) link, parsed and allowlisted when stored
  status: ProjectStatus;
  createdAt: string; // ISO 8601
  /**
   * Opsional. 'import' untuk project dari impor file (label "Generate File"). Project manual tidak
   * menulis field ini, sehingga data lama dan project manual sama-sama dibaca sebagai manual.
   */
  source?: ProjectSource;
  /** Opsional. Terisi saat Setuju dan Lanjutkan membuat halaman SC. Data lama tidak memilikinya. */
  scPage?: ScPageRef;
  /**
   * Opsional. Draft hasil testing (Pass/Fail/Blocked dan evidence) yang disimpan setiap kali
   * status atau evidence berubah, sehingga progres tetap ada saat user keluar dari layar run.
   * Hanya berisi test case milik project ini, berurutan sesuai order. Data lama tidak memilikinya.
   */
  draftResults?: RunTestCaseResult[];
  /**
   * Opsional. Id evidence yang sudah terunggah ke halaman SC (status sent). Evidence ini tidak bisa
   * dihapus dari layar run, agar catatan di Confluence tetap sesuai. Data lama tidak memilikinya.
   */
  sentEvidenceIds?: string[];
  /**
   * Opsional. Key epic Jira (contoh SQABRIMO26-8976) dari link epic yang ditempel tester. Dipakai
   * untuk membuat Test Set saat SC Page dibuat (Phase 9 Requirement 92, 93). Data lama tidak memilikinya.
   */
  jiraEpicKey?: string;
  /** Opsional. Key Test Set Jira yang sudah dibuat untuk project ini (Requirement 93.7, 95.1). */
  jiraTestSetKey?: string;
  /**
   * Opsional. true bila Test Set sudah ditautkan ke epic (Requirement 98.4). Data lama tanpa penanda
   * dianggap belum tertaut dan dicoba tautkan sekali.
   */
  jiraTestSetLinked?: boolean;
  /** Opsional. Key issue Test Jira per TC: tcId (ScenarioTestCase.id) -> key Test (Requirement 95.1). */
  jiraTestKeys?: Record<string, string>;
  /**
   * Opsional. true bila SC Page sudah memuat macro Test (Requirement 100). Data lama tanpa penanda
   * dianggap belum ter-update.
   */
  jiraScPagePatched?: boolean;
};

export type ScenarioTestCase = {
  id: string;
  projectId: string;
  jiraKey?: string; // optional; link Jira (https://...?/browse/KEY), trimmed; kunci lama Phase 4 masih dibaca; omitted (never undefined) when blank
  functionName: string; // "Function", non-blank
  name: string; // "Nama test case" (Scenario)
  testData: string; // may be empty
  steps: string[]; // at least one non-blank step
  expectedResult: string;
  order: number; // contiguous 1..N per project
  sourceId?: string; // Test Scenario ID dari sumber impor; bukan ID aplikasi, bukan jiraKey
  scenarioType?: ScenarioType; // Jenis Scenario dari sumber impor; kosong bila tidak dikenali
};

/** Info perangkat yang tercatat otomatis saat evidence diambil. */
export type DeviceInfo = {
  manufacturer: string | null; // mis. "Xiaomi"
  model: string | null; // mis. "2201117TY"
  osName: string | null; // mis. "Android"
  osVersion: string | null; // mis. "13"
  appName?: string; // aplikasi produk yang diuji, mis. "BRImo"
  appVersion?: string; // diisi tester; tidak bisa dibaca otomatis dari Expo Go
};

export type EvidenceItem = {
  id: string;
  testCaseId: string; // ScenarioTestCase.id
  type: 'image' | 'video';
  uri: string; // file in documentDirectory/evidence/
  device: string; // a label of DEVICE_LABELS (Android, iOS, Huawei), re-taggable before confirmation
  capturedAt: string; // ISO 8601
  source?: 'manual' | 'overlay'; // kosong dianggap manual (Phase 4)
  partial?: boolean; // true hanya untuk video parsial dari overlay
  deviceInfo?: DeviceInfo; // kosong untuk evidence lama
  annotatedFrom?: string; // id evidence asli bila ini salinan yang sudah ditandai (coretan/shape)
};

export type RunTestCaseResult = {
  scenarioTestCaseId: string;
  result: RunResult | null;
  evidence: EvidenceItem[];
};

export type RunTester = { personalNumber: string; displayName: string | null };

export type ProjectRun = {
  id: string;
  projectId: string;
  title: string;
  productId: string;
  finishedAt: string; // ISO 8601, when "Selesai" was tapped
  confirmedAt: string; // ISO 8601, when "Hasil sesuai" was tapped
  testerPersonalNumber: string;
  testerDisplayName: string | null;
  results: RunTestCaseResult[]; // ordered by test case order
  pass: number;
  fail: number;
  blocked: number;
  total: number;
  confluence: ConfluenceState;
};

export type ProjectInput = {
  title: string;
  productId: string;
  mode: ProjectMode | null;
  frdText: string;
  trdText: string;
  confluenceFolderUrl: string;
  /** Opsional. Key epic Jira (contoh SQABRIMO26-8976), sudah diambil dari link. Data lama tidak memakainya. */
  jiraEpicKey?: string;
};

export type ScenarioTestCaseInput = {
  jiraKey: string;
  functionName: string;
  name: string;
  testData: string;
  steps: string[];
  expectedResult: string;
};
