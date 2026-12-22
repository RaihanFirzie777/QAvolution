// src/components/DeleteRequestBanner.tsx
// Phase 11 Part 2 task 23.2 (Requirement 15.3, 15.4, 15.6): notifikasi persetujuan hapus project di dalam aplikasi.
// Dipasang MainTabNavigator tepat di atas tab bar (non-modal, tab bar tetap terlihat dan dapat dipakai). Menampilkan
// satu item teratas dari kotak masuk (hooks/useCollabInbox):
//   approvalNeeded  "<nama> mengajukan hapus project <judul>" + Setujui / Tolak
//   readyToExecute  pengaju: "Hapus sekarang" membuka dialog "Semua setuju, hapus sekarang?" (dibuka otomatis sekali)
//   rejected        "<nama> menolak penghapusan project <judul>" + OK
//   expired         "Permintaan hapus project <judul> kedaluwarsa" + OK
//   deletedByOther  "Project <judul> dihapus oleh <nama>" + Hapus salinan lokal / Nanti
// Dialog modal (konfirmasi) terdaftar di OverlayStack lewat useBackClosable. Tanpa Alert.alert.
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import ConfirmDialog from './ConfirmDialog';
import DeleteFlowDialogs from './DeleteFlowDialogs';
import { useSnackbar } from './SnackbarProvider';
import { Button, Card, Notice, Txt } from './ui';
import { useCollabInboxApi } from '../hooks/useCollabInbox';
import { useSharedDeletion } from '../hooks/useSharedDeletion';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable, useOverlayStackRef } from '../navigation/OverlayStack';
import { rejecterOf } from '../store/collabInbox';
import type { InboxItem } from '../store/collabInbox';
import { useStore } from '../store/StoreProvider';
import type { Session } from '../types/session';
import { haptic } from '../utils/haptics';

export type DeleteRequestBannerProps = {
  session: Session | null | undefined;
  /**
   * false menyembunyikan banner dan mencegah dialog otomatis (alur scenario terbuka, data dimuat, atau tur
   * coachmark berjalan). Item tetap di kotak masuk dan muncul lagi saat true.
   */
  visible: boolean;
  /** Dilaporkan ke MainTabNavigator: banner sedang tampil (tur coachmark menunggu, Requirement 17.4). */
  onShownChange?: (shown: boolean) => void;
};

type ConfirmFor = { kind: 'ready' | 'local'; projectId: string; title: string; item: InboxItem } | null;

/** Item yang masih punya project lokal (project yang sudah dihapus tidak perlu ditampilkan). */
export function visibleInboxItems(items: readonly InboxItem[], projectIds: ReadonlySet<string>): InboxItem[] {
  return items.filter((item) => projectIds.has(item.projectId));
}

export default function DeleteRequestBanner({ session, visible, onShownChange }: DeleteRequestBannerProps) {
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const stack = useOverlayStackRef();
  const { state, deleteScenarioProject } = useStore();
  const inbox = useCollabInboxApi();
  const runner = useSharedDeletion({ session });

  const [busy, setBusy] = useState(false);
  const [confirmFor, setConfirmFor] = useState<ConfirmFor>(null);
  useBackClosable(confirmFor !== null, () => setConfirmFor(null));

  const projectIds = useMemo(() => new Set(state.projects.map((p) => p.id)), [state.projects]);
  const items = useMemo(() => visibleInboxItems(inbox.items, projectIds), [inbox.items, projectIds]);
  const top = items[0] ?? null;
  const titleOf = (projectId: string): string => state.projects.find((p) => p.id === projectId)?.title.trim() ?? '';

  const shown = visible && top !== null && runner.flow.kind === 'idle';
  useEffect(() => {
    onShownChange?.(shown);
  }, [shown, onShownChange]);
  useEffect(() => () => onShownChange?.(false), [onShownChange]);

  // Dialog "Semua setuju, hapus sekarang?" dibuka otomatis sekali per permintaan, hanya bila tidak ada overlay lain.
  useEffect(() => {
    if (!visible || confirmFor !== null || runner.flow.kind !== 'idle') return;
    const ready = items.find((i) => i.kind === 'readyToExecute');
    if (!ready || stack.count() > 0 || !inbox.claimDialog(ready)) return;
    haptic.warning();
    setConfirmFor({ kind: 'ready', projectId: ready.projectId, title: titleOf(ready.projectId), item: ready });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, items, confirmFor, runner.flow.kind]);

  const decide = async (item: InboxItem, decision: 'approved' | 'rejected') => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await inbox.decide(item, decision);
      if (res.ok) {
        haptic.success();
        snackbar.show(t(decision === 'approved' ? 'cdel.snack.approved' : 'cdel.snack.rejected'));
      } else {
        haptic.error();
        snackbar.show(t('cdel.err.decision', { message: res.message }));
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmDialog = (
    <ConfirmDialog
      visible={confirmFor !== null}
      title={confirmFor?.kind === 'local' ? t('cdel.local.title') : t('cdel.ready.title')}
      message={
        confirmFor
          ? t(confirmFor.kind === 'local' ? 'cdel.local.message' : 'cdel.ready.message', { title: confirmFor.title })
          : ''
      }
      confirmLabel={confirmFor?.kind === 'local' ? t('cdel.local.action') : t('cdel.ready.action')}
      cancelLabel={t('common.cancel')}
      tone="danger"
      onCancel={() => setConfirmFor(null)}
      onConfirm={() => {
        const pending = confirmFor;
        setConfirmFor(null);
        if (!pending) return;
        if (pending.kind === 'ready') {
          runner.execute(pending.projectId);
          return;
        }
        // Hapus salinan lokal (jalur hapus lokal yang sudah ada; Jira dan Confluence tidak disentuh).
        const res = deleteScenarioProject(pending.projectId);
        inbox.dismiss(pending.item);
        if (res.ok) {
          haptic.success();
          snackbar.show(t('sc.snack.projectDeleted'));
        } else {
          haptic.error();
          snackbar.show(t('cdel.err.local'));
        }
      }}
    />
  );

  let body: React.ReactNode = null;
  if (shown && top) {
    const title = titleOf(top.projectId);
    let text: string;
    let tone: 'warn' | 'ok' | 'danger';
    let actions: React.ReactNode;
    switch (top.kind) {
      case 'approvalNeeded':
        text = t('cdel.banner.approval', {
          name: top.request.requesterName.trim() !== '' ? top.request.requesterName : top.request.requesterPn,
          title,
        });
        tone = 'warn';
        actions = (
          <>
            <Button label={t('cdel.banner.reject')} variant="secondary" size="sm" disabled={busy} onPress={() => void decide(top, 'rejected')} />
            <Button label={t('cdel.banner.approve')} size="sm" disabled={busy} onPress={() => void decide(top, 'approved')} />
          </>
        );
        break;
      case 'readyToExecute':
        text = t('cdel.banner.ready', { title });
        tone = 'ok';
        actions = (
          <Button
            label={t('cdel.banner.readyAction')}
            variant="danger"
            size="sm"
            onPress={() => setConfirmFor({ kind: 'ready', projectId: top.projectId, title, item: top })}
          />
        );
        break;
      case 'rejected':
        text = t('cdel.banner.rejected', { name: rejecterOf(top.request) ?? '', title });
        tone = 'danger';
        actions = <Button label={t('cdel.banner.ok')} variant="secondary" size="sm" onPress={() => inbox.dismiss(top)} />;
        break;
      case 'expired':
        text = t('cdel.banner.expired', { title });
        tone = 'danger';
        actions = <Button label={t('cdel.banner.ok')} variant="secondary" size="sm" onPress={() => inbox.dismiss(top)} />;
        break;
      case 'deletedByOther':
        text =
          top.byName.trim() !== ''
            ? t('cdel.banner.deleted', { title, name: top.byName })
            : t('cdel.banner.deletedUnknown', { title });
        tone = 'danger';
        actions = (
          <>
            <Button label={t('cdel.banner.later')} variant="secondary" size="sm" onPress={() => inbox.dismiss(top)} />
            <Button
              label={t('cdel.banner.deleteLocal')}
              variant="danger"
              size="sm"
              onPress={() => setConfirmFor({ kind: 'local', projectId: top.projectId, title, item: top })}
            />
          </>
        );
        break;
    }
    body = (
      <View style={{ paddingHorizontal: 12, paddingTop: 8 }} accessibilityLiveRegion="polite">
        <Card>
          <Notice text={text} tone={tone} icon="people-outline" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
            {items.length > 1 ? <Txt variant="small">{t('cdel.banner.more', { n: items.length - 1 })}</Txt> : null}
            {actions}
          </View>
        </Card>
      </View>
    );
  }

  return (
    <>
      {body}
      {confirmDialog}
      <DeleteFlowDialogs runner={runner} />
    </>
  );
}
