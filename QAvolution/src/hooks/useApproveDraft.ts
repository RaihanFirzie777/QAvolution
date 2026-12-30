// src/hooks/useApproveDraft.ts
// Phase 13 Draft Redesign (Requirement 94.4 sampai 94.7): logika "Approve & Start" project Draft, dipindah dari layar
// Review (dihapus). Halaman SC dibuat atau ditautkan dulu; project disetujui hanya bila itu berhasil (Requirement 15).
// Selisih TC dengan halaman SC yang sudah ada mengisi `review` (dialog pilihan di layar); `decide` menjalankan ulang
// dengan keputusan itu. Galat menjadi teks siap tampil di `error`. Selama proses penanda sesi 'upload' aktif dan
// `onBusyChange(true)` dipanggil, supaya back sistem diabaikan oleh ScenarioFlow.

import { useEffect, useRef, useState } from 'react';

import { PRODUCT_APPS } from '../constants/config';
import { useI18n } from '../i18n/I18nProvider';
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import { openProductApp } from '../services/openApp';
import type { ApprovalBlockReason, ApprovalDecision, ApprovalReview } from '../store/scenarioApproval';
import { useStore } from '../store/StoreProvider';
import type { Session } from '../types/session';
import { haptic } from '../utils/haptics';
import { setOperationBusy } from '../utils/operationBusy';
import { useSnackbar } from '../components/SnackbarProvider';

export type ApproveDraftOptions = {
  projectId: string;
  session: Session;
  /**
   * Dipanggil setelah persetujuan. `scCreated` true bila halaman SC baru dibuat (pilihan "Tetap" / "Buka produk"
   * ditampilkan pemanggil). `scLinked` true bila project memakai halaman SC yang sudah ada. `openMessage` berisi pesan
   * bila aplikasi produk gagal dibuka (hanya jalur tanpa pembuatan SC).
   */
  onApproved: (openMessage: string | null, scCreated: boolean, scLinked?: boolean) => void;
  /** Opsional. true selama proses berjalan. */
  onBusyChange?: (busy: boolean) => void;
};

export function useApproveDraft({ projectId, session, onApproved, onBusyChange }: ApproveDraftOptions) {
  const { state, approveProjectWithSc } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<ApprovalReview | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** Pesan untuk penolakan persetujuan (Requirement 15). Project tetap Draft. */
  const approvalErrorText = (reason: ApprovalBlockReason, message: string): string => {
    switch (reason) {
      case 'folderMissing':
        return t('sc.err.folderRequired');
      case 'duplicate':
        return t('sc.err.scDuplicate');
      case 'searchFailed':
        return message === PUBLISH_MESSAGES.scSearchFailed
          ? t('sc.err.scSearchFailed')
          : `${t('sc.err.scSearchFailed')} ${tm(message)}`;
      case 'createFailed':
        return t('sc.err.scCreateFailed');
      case 'busy':
        return t('sc.approve.busy');
      default:
        return tm(message);
    }
  };

  const setWorking = (value: boolean) => {
    busyRef.current = value;
    setOperationBusy('upload', value);
    onBusyChange?.(value);
    if (mountedRef.current) setBusy(value);
  };

  const fail = (text: string) => {
    haptic.error();
    setError(text);
    snackbar.show(text);
  };

  /**
   * `decision` hanya diisi saat approve dipanggil ulang setelah user memilih di dialog selisih (Phase 11
   * Requirement 2.2). Tanpa decision, selisih dengan halaman SC mengisi `review` dan tidak ada yang berubah.
   */
  const run = async (decision?: ApprovalDecision) => {
    if (busyRef.current) return;
    const project = state.projects.find((p) => p.id === projectId);
    if (!project || project.status !== 'Draft') return;
    setError(null);
    setWorking(true);
    let approved: { message: string | null; scCreated: boolean; scLinked: boolean; jiraWarning: string | null } | null = null;
    try {
      const res = await approveProjectWithSc(projectId, session, decision);
      if (!res.ok) {
        if (res.reason === 'needsReview') {
          haptic.warning();
          setReview(res.review);
          return;
        }
        fail(res.reason === 'config' || res.reason === 'invalid' ? tm(res.message) : approvalErrorText(res.reason, res.message));
        return;
      }
      haptic.success();
      // Project tertaut memakai halaman yang sudah ada: tidak ada halaman baru dibuat.
      const scLinked = res.linked === true;
      const scCreated = !scLinked;
      // Setelah SC dibuat, pilihan "Tetap" / "Buka produk" menggantikan pembukaan otomatis (Requirement 24).
      let message: string | null = null;
      const app = PRODUCT_APPS.find((a) => a.id === project.productId);
      if (app && !scCreated && !scLinked) {
        const opened = await openProductApp(app);
        if (!opened.ok) message = opened.message;
      }
      approved = { message, scCreated, scLinked, jiraWarning: res.jiraWarning ?? null };
    } catch {
      fail(t('sc.approve.unexpected'));
    } finally {
      setWorking(false);
    }
    if (approved) {
      onApproved(approved.message, approved.scCreated, approved.scLinked);
      // Setelah onApproved agar snackbar "SC Page berhasil dibuat" dari alur tidak menimpanya (Requirement 99.1).
      if (approved.jiraWarning !== null) {
        haptic.error();
        snackbar.show(t('sc.jira.syncFailedKeepPage', { msg: approved.jiraWarning }));
      }
    }
  };

  /** Pilihan di dialog selisih: tutup dialog lalu approve ulang dengan keputusan itu. */
  const decide = (decision: ApprovalDecision) => {
    setReview(null);
    void run(decision);
  };

  return {
    busy,
    error,
    review,
    run,
    decide,
    dismissReview: () => setReview(null),
    clearError: () => setError(null),
  };
}
