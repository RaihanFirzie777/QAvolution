// src/components/ShareProjectButton.tsx
// Phase 11 task 10.1 (Requirement 7) dan Part 2 task 20.1 (Requirement 12.1, 12.5, 12.6): tombol "Bagikan project"
// di Detail project dan halaman testing.
//
// - Pembuat (project ber-SC Page dan bukan tertaut): tekan -> prepareShareLink (loading) -> Share.share dengan pesan
//   yang memuat link berkode `<link SC>#QAV<kode>.<PN>`, instruksi, dan "Kode: 123456". Tombol salin menyalin link
//   berkode. Tombol kecil "Buat kode baru" (konfirmasi bernada bahaya) memutar kode.
// - Project tertaut: tombol diganti petunjuk "Hanya pembuat project yang dapat membagikan".
// - Draft tanpa SC Page: tombol tetap tampil, nonaktif, dengan petunjuk.
// Pesan tidak memuat PAT atau token (lihat utils/shareProject.ts). Kegagalan menjadi snackbar, tanpa crash.

import React, { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import { useStore } from '../store/StoreProvider';
import type { Session } from '../types/session';
import { copyText } from '../utils/clipboard';
import { haptic } from '../utils/haptics';
import { buildShareMessage, shareFailureKey, shareRoleOf } from '../utils/shareProject';
import CopyLinkButton from './CopyLinkButton';
import { useSnackbar } from './SnackbarProvider';
import { useConfirmDialog } from './useConfirmDialog';
import { Button, Txt } from './ui';

export type ShareProjectButtonProps = {
  projectId: string;
  title: string;
  /** Link halaman SC; kosong atau null bila project belum punya SC Page. */
  scPageUrl: string | null | undefined;
  /** Sesi aktif (PN Pembuat dan PAT Confluence). Tanpa sesi tombol Pembuat nonaktif. */
  session: Session | null;
  /** Nama tampilan Pembuat bila sudah diketahui layar; bila tidak, store mengambilnya sendiri atau memakai PN. */
  displayName?: string | null;
  /** Tampilkan ikon salin link berkode di samping tombol. Default false. */
  showCopy?: boolean;
};

type Busy = 'share' | 'copy' | 'rotate' | null;

export default function ShareProjectButton({
  projectId,
  title,
  scPageUrl,
  session,
  displayName,
  showCopy = false,
}: ShareProjectButtonProps) {
  const { t, lang } = useI18n();
  const snackbar = useSnackbar();
  const { state, prepareShareLink, rotateShareLink } = useStore();
  const { confirm, dialog } = useConfirmDialog();
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState<Busy>(null);
  const url = scPageUrl?.trim() ?? '';
  const project = state.projects.find((p) => p.id === projectId);
  const role = shareRoleOf({ scPage: { pageUrl: url }, scShared: project?.scShared });
  const currentCode = project?.shareCode ?? null;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** Menjalankan satu aksi sekaligus; hasil gagal menjadi snackbar. */
  async function run<T>(kind: Exclude<Busy, null>, action: () => Promise<T>): Promise<T | null> {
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

  // Project tertaut: tombol diganti petunjuk (Requirement 12.5).
  if (role === 'linked') {
    return <Txt variant="small">{t('sc.share.creatorOnly')}</Txt>;
  }

  const canShare = role === 'creator';
  const enabled = canShare && session !== null;

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={t('sc.share.button')}
            variant="secondary"
            icon="share-social-outline"
            disabled={!enabled || (busy !== null && busy !== 'share')}
            loading={busy === 'share'}
            loadingLabel={t('sc.share.preparing')}
            onPress={() => void share()}
          />
        </View>
        {showCopy && canShare ? <CopyLinkButton label={t('sc.run.copyLink')} onPress={() => void copyLink()} /> : null}
      </View>
      {!canShare ? <Txt variant="small">{t('sc.share.disabledHint')}</Txt> : null}
      {canShare ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {currentCode ? <Txt variant="small">{t('sc.share.currentCode', { code: currentCode })}</Txt> : <View />}
          <Button
            label={t('sc.share.newCode')}
            variant="ghost"
            size="sm"
            icon="refresh-outline"
            disabled={!enabled || busy !== null}
            loading={busy === 'rotate'}
            onPress={askRotate}
          />
        </View>
      ) : null}
      {dialog}
    </View>
  );
}
