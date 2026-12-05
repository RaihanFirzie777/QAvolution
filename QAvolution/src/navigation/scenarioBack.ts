// src/navigation/scenarioBack.ts
// Phase 9 (Req 44.4, 67.1): tujuan tombol back saat layar run ditutup.
// Fungsi murni: tanpa React dan tanpa react-native, sehingga bisa diuji langsung.
import type { ScenarioStep } from '../screens/scenario/ScenarioFlow';

export type RunBackTarget = 'dashboard' | 'projectDetail';

/**
 * Run yang dibuka tepat setelah generate berhasil (fromGenerate true) kembali ke Dashboard.
 * Run yang dibuka dari Detail project (Continue testing) atau dari Dashboard (resume)
 * kembali ke Detail_Project project itu (Req 44.4).
 */
export function runBackTarget(fromGenerate: boolean): RunBackTarget {
  return fromGenerate ? 'dashboard' : 'projectDetail';
}

/**
 * Resume dari Dashboard (Req 70.1). Draft (step 'editor') dibuka di Detail project,
 * sama dengan Workspace > Draft. Step lain (Approved, 'run') tetap membuka alur scenario.
 */
export function resumeOpensDetail(step: ScenarioStep): boolean {
  return step === 'editor';
}
