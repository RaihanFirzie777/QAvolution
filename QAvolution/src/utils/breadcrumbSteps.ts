// src/utils/breadcrumbSteps.ts
// Phase 9 Requirement 65: penyusun langkah info navigasi (components/Breadcrumb.tsx).
// Fungsi murni. Tanpa React. Label sudah diterjemahkan oleh pemanggil.
import { statusGroup, type WorkspaceGroupKey } from '../store/workspaceSummary';
import type { ProjectStatus } from '../types/scenario';

export type BreadcrumbStep = {
  label: string;
  /** Ada bila langkah bisa ditekan. Tanpa onPress, langkah hanya teks. */
  onPress?: () => void;
};

/** Kunci i18n teks status project. Sama dengan kelompok di halaman Workspace. */
export type ProjectStatusKey = `ws.status.${WorkspaceGroupKey}`;

export function projectStatusKey(status: ProjectStatus): ProjectStatusKey {
  return `ws.status.${statusGroup(status)}`;
}

/**
 * Detail project: "Workspace > [status] > [nama project]".
 * Langkah Workspace dan langkah status kembali ke daftar Workspace lewat onBack.
 * Nama project adalah halaman aktif, jadi tidak bisa ditekan.
 */
export function projectBreadcrumbSteps(input: {
  workspaceLabel: string;
  statusLabel: string;
  title: string;
  onBack?: () => void;
}): BreadcrumbStep[] {
  return [
    { label: input.workspaceLabel, onPress: input.onBack },
    { label: input.statusLabel, onPress: input.onBack },
    { label: input.title },
  ];
}

/**
 * Halaman Review: "Halaman Review > Draft". Langkah Draft memanggil onBack bila ada.
 */
export function reviewBreadcrumbSteps(input: {
  reviewLabel: string;
  draftLabel: string;
  onBack?: () => void;
}): BreadcrumbStep[] {
  return [{ label: input.reviewLabel }, { label: input.draftLabel, onPress: input.onBack }];
}
