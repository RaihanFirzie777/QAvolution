// src/utils/breadcrumbSteps.ts
// Phase 9 Requirement 65: kunci teks status project (dulu juga penyusun langkah breadcrumb).
// Fungsi murni. Tanpa React.
// Phase 13 Draft Redesign (Requirement 95.1): breadcrumb terakhir (layar Review) dihapus bersama komponen Breadcrumb,
// reviewBreadcrumbSteps, dan tipe BreadcrumbStep. Yang tersisa hanya projectStatusKey.
import { statusGroup, type WorkspaceGroupKey } from '../store/workspaceSummary';
import type { ProjectStatus } from '../types/scenario';

/** Kunci i18n teks status project. Sama dengan kelompok di halaman Workspace. */
export type ProjectStatusKey = `ws.status.${WorkspaceGroupKey}`;

export function projectStatusKey(status: ProjectStatus): ProjectStatusKey {
  return `ws.status.${statusGroup(status)}`;
}

// Phase 13 Part 2 (Requirement 82.1): breadcrumb Detail project dihapus (judul di header dan tombol kembali sudah
// mewakili navigasi), jadi penyusun langkahnya juga dihapus. projectStatusKey dipakai Tag status Detail project.
