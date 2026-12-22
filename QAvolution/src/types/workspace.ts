// src/types/workspace.ts
// Shared data model for the Phase 3 workspace store.
import type { DefectGroup } from '../utils/defectGroup';
import type { Project, ProjectRun, ScenarioTestCase } from './scenario';

export type RequirementStatus = 'Draft' | 'Aktif' | 'Selesai';
export type Priority = 'Tinggi' | 'Sedang' | 'Rendah';
export type EvidenceStatus = 'Pass' | 'Fail' | 'Blocked';
export type ActivityType =
  | 'Requirement ditambahkan'
  | 'Test case dibuat'
  | 'Evidence dicatat'
  // Phase 9 Requirement 29: satu aksi user, satu entri Recent History.
  | 'Create scenario'        // project dibuat, termasuk Simpan ke Draft
  | 'Update status'          // hasil TC disimpan (ringkasan Pass, Fail, Blocked)
  | 'Delete project'         // project dihapus
  // Phase 9 Requirement 26: approve dan tandai selesai tetap entri terpisah.
  | 'Project disetujui'
  | 'Evidence dikirim'
  | 'Project ditandai selesai'
  // Phase 10 Requirement 44: aksi tiket Defect Tracker, satu aksi satu entri.
  | 'Create defect ticket'
  | 'Update defect ticket'
  | 'Delete defect ticket'
  // Jenis lama. Tidak lagi ditulis, tetapi tetap diterima saat state dimuat (tanpa migrasi).
  | 'Project dibuat'
  | 'Project disimpan ke Draft'
  | 'Project dihapus';

export type Requirement = {
  id: string;
  productId: string;
  title: string;
  description: string;
  status: RequirementStatus;
  priority: Priority;
  createdAt: string; // ISO 8601
};

export type TestCase = {
  id: string;
  productId: string;
  requirementId: string;
  title: string;
  steps: string[];          // at least one non-blank step
  expectedResult: string;
  createdAt: string;        // ISO 8601
};

export type Evidence = {
  id: string;
  productId: string;
  testCaseId: string;
  status: EvidenceStatus;
  note: string;
  createdAt: string;        // ISO 8601
};

export type Activity = {
  id: string;
  productId: string;
  type: ActivityType;
  description: string;
  createdAt: string;        // ISO 8601
  archived: boolean;
};

export type AppState = {
  version: number;          // STATE_VERSION
  activeProductId: string | null;
  requirements: Requirement[];
  testCases: TestCase[];
  evidence: Evidence[];
  activities: Activity[];
  // Phase 4
  projects: Project[];
  scenarioTestCases: ScenarioTestCase[];
  projectRuns: ProjectRun[];
  lastFolderUrlByProduct: Record<string, string>; // productId -> last Confluence folder link
  // Phase 10 Part 3: Defect_Group. Opsional seperti sprintRanges (STATE_VERSION tetap 2).
  // deserialize membersihkan lewat normalizeDefectGroups dan membuang kunci lama `defects`;
  // baca lewat defectGroupsOf().
  defectGroups?: DefectGroup[];
  // Phase 9: Rentang_Kustom sprint per produk (ISO YYYY-MM-DD). Opsional, tanpa migrasi.
  sprintRanges?: Record<string, { start: string; end: string }>;
};

export type SprintCounts = {
  requirements: number;
  testCases: number;
  passEvidence: number;
  failEvidence: number;
};

export type AnalysisSummary = {
  byStatus: Record<RequirementStatus, number>;
  byPriority: Record<Priority, number>;
  withoutTestCases: Requirement[];
};

export type EvidenceCounts = Record<EvidenceStatus, number>;

export type TestCaseInput = {
  requirementId: string;
  title: string;
  steps: string[];
  expectedResult: string;
};

export type EvidenceInput = {
  status: EvidenceStatus | null;
  note: string;
};
