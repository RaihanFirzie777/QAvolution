// src/hooks/useShareProject.ts
// Phase 13 task 71.1 (Requirement 78): logika "Bagikan project" yang dipindah dari components/ShareProjectButton.tsx
// agar dipakai ulang di Sheet_Aksi_Proyek dan header Collaborators Detail Project.
//
// - share: prepareShareLink (loading) -> Share.share dengan pesan dari buildShareMessage (link berkode, instruksi, kode).
// - copyLink: menyalin link berkode hasil prepareShareLink (bukan link SC polos).
// - askRotate: konfirmasi bernada bahaya lalu rotateShareLink (kode baru).
// Satu aksi sekaligus (busyRef). Tanpa session tidak ada aksi. Kegagalan menjadi snackbar lewat shareFailureKey.
// Pesan tidak memuat PAT atau token. Pemanggil wajib merender `dialog`.

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';

import { useSnackbar } from '../components/SnackbarProvider';
import { useConfirmDialog } from '../components/useConfirmDialog';
import { useI18n } from '../i18n/I18nProvider';
import { useStore } from '../store/StoreProvider';
import type { Session } from '../types/session';
import { copyText } from '../utils/clipboard';
import { haptic } from '../utils/haptics';
import { buildShareMessage, shareFailureKey, shareRoleOf, type ShareRole } from '../utils/shareProject';

export type UseShareProjectInput = {
  projectId: string;
  title: string;
  /** Link halaman SC; kosong atau null bila project belum punya SC Page. */
  scPageUrl: string | null | undefined;
  /** Sesi aktif (PN Pembuat dan PAT Confluence). Tanpa sesi aksi tidak berjalan. */
  session: Session | null;
  /** Nama tampilan Pembuat bila sudah diketahui layar; bila tidak, store mengambilnya sendiri atau memakai PN. */
  displayName?: string | null;
};

export type ShareBusy = 'share' | 'copy' | 'rotate' | null;

export type ShareProjectTools = {
  role: ShareRole;
  /** Peran Pembuat (role === 'creator'). */
  canShare: boolean;
  /** Pembuat dan session ada. */
  enabled: boolean;
  /** Kode share saat ini, null bila belum ada. */
  currentCode: string | null;
  busy: ShareBusy;
  share: () => Promise<void>;
  copyLink: () => Promise<void>;
  askRotate: () => void;
  dialog: React.ReactNode;
};

export function useShareProject({
  projectId,
  title,
  scPageUrl,
  session,
  displayName,
}: UseShareProjectInput): ShareProjectTools {
  const { t, lang } = useI18n();
  const snackbar = useSnackbar();
  const { state, prepareShareLink, rotateShareLink } = useStore();
  const { confirm, dialog } = useConfirmDialog();
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState<ShareBusy>(null);
  const url = scPageUrl?.trim() ?? '';
  const project = state.projects.find((p) => p.id === projectId);
  const role = shareRoleOf({ scPage: { pageUrl: url }, scShared: project?.scShared });
  const currentCode = project?.shareCode ?? null;
  const canShare = role === 'creator';
  const enabled = canShare && session !== null;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** Menjalankan satu aksi sekaligus; hasil gagal menjadi snackbar. */
  async function run<T>(kind: Exclude<ShareBusy, null>, action: () => Promise<T>): Promise<T | null> {
    if (busyRef.current || !session) return null;
    busyRef.current = true;
    setBusy(kind);
    try {
      return await action();
    } catch {
      if (mountedRef.current) {
        haptic.error();
        snackbar.show(t('sc.share.err.generic'));
      }
      return null;
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(null);
    }
  }

  function showFailure(reason: string) {
    haptic.error();
    snackbar.show(t(shareFailureKey(reason)));
  }

  // Menutup share sheet tanpa memilih aplikasi bukan galat. Galat dari sistem ditampilkan lewat snackbar.
  async function share() {
    await run('share', async () => {
      const out = await prepareShareLink(projectId, session as Session, displayName);
      if (!mountedRef.current) return;
      if (!out.ok) {
        showFailure(out.reason);
        return;
      }
      const message = buildShareMessage({ title, link: out.link, code: out.code, locale: lang });
      if (message === '') {
        showFailure('error');
        return;
      }
      try {
        await Share.share({ message });
      } catch {
        if (mountedRef.current) {
          haptic.error();
          snackbar.show(t('sc.share.failed'));
        }
      }
    });
  }

  async function copyLink() {
    await run('copy', async () => {
      const out = await prepareShareLink(projectId, session as Session, displayName);
      if (!mountedRef.current) return;
      if (!out.ok) {
        showFailure(out.reason);
        return;
      }
      const ok = await copyText(out.link);
      if (!mountedRef.current) return;
      if (ok) {
        haptic.success();
        snackbar.show(t('sc.share.linkCopied'));
      } else {
        haptic.error();
        snackbar.show(t('sc.run.copyFailed'));
      }
    });
  }

  async function rotate() {
    await run('rotate', async () => {
      const out = await rotateShareLink(projectId, session as Session, displayName);
      if (!mountedRef.current) return;
      if (!out.ok) {
        showFailure(out.reason);
        return;
      }
      haptic.success();
      snackbar.show(t('sc.share.newCode.done'));
    });
  }

  function askRotate() {
    if (busyRef.current) return;
    confirm({
      title: t('sc.share.newCode.title'),
      message: t('sc.share.newCode.message'),
      confirmLabel: t('sc.share.newCode.confirm'),
      cancelLabel: t('sc.share.newCode.cancel'),
      tone: 'danger',
      onConfirm: () => void rotate(),
    });
  }

  return { role, canShare, enabled, currentCode, busy, share, copyLink, askRotate, dialog };
}
