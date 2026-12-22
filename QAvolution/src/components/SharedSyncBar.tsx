// src/components/SharedSyncBar.tsx
// Phase 11 task 8.1 (Requirement 3.2, 5.3): kartu status sinkronisasi project bersama.
// Menampilkan "Tersinkron <jam>", "Memeriksa...", "Ada perubahan", atau "Gagal" (+ keterangan singkat) dan tombol
// "Cek sinkronisasi". Saat ada TC bentrok tampil banner "Ada N TC bentrok" yang membuka SyncConflictSheet.
// Juga menampilkan snackbar "{n} TC diperbarui dari Confluence" sekali per hasil pembacaan yang menerapkan perubahan.
// Layar memanggil useSharedSync lalu memasang komponen ini hanya untuk Project_Tertaut (showSyncBar).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import type { SharedSyncInfo } from '../hooks/useSharedSync';
import { useI18n } from '../i18n/I18nProvider';
import { useStore } from '../store/StoreProvider';
import type { RunResult } from '../types/scenario';
import { haptic } from '../utils/haptics';
import {
  autoUpdatedCount,
  conflictRows,
  shouldAnnounceUpdate,
  syncBarView,
  type ConflictRow,
} from '../utils/sharedSyncView';
import { useSnackbar } from './SnackbarProvider';
import SyncConflictSheet, { type SyncConflictChoice } from './SyncConflictSheet';
import { Button, Card, Notice, StatusDot, Txt } from './ui';

export type SharedSyncBarProps = {
  projectId: string;
  /** Hasil useSharedSync(projectId, session) milik layar. */
  sync: SharedSyncInfo;
  /** TC project berurutan (nomor TC = posisi + 1). */
  testCases: ReadonlyArray<{ id: string; name: string }>;
  /** Hasil lokal satu TC saat ini (draft layar testing, atau hasil tersimpan di Detail project). */
  localResultOf: (tcId: string) => RunResult | null;
};

const ANNOUNCED = new WeakSet<object>();

export default function SharedSyncBar({ projectId, sync, testCases, localResultOf }: SharedSyncBarProps) {
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const { resolveSyncConflict } = useStore();
  const [sheetOpen, setSheetOpen] = useState(false);

  // Snackbar pembaruan otomatis: sekali per objek hasil pembacaan. Pembacaan berikutnya tanpa perubahan
  // (applied dan contentApplied 0) tidak menampilkan apa pun.
  const announcedRef = useRef<unknown>(null);
  useEffect(() => {
    const outcome = sync.lastOutcome;
    if (!shouldAnnounceUpdate(outcome, announcedRef.current)) return;
    announcedRef.current = outcome;
    // Detail project dan layar testing dapat terpasang bersamaan dan menerima objek hasil yang sama.
    if (outcome && ANNOUNCED.has(outcome)) return;
    if (outcome) ANNOUNCED.add(outcome);
    snackbar.show(t('sc.sync.updated', { n: autoUpdatedCount(outcome) }));
  }, [sync.lastOutcome, snackbar, t]);

  const reason = sync.lastOutcome && !sync.lastOutcome.ok ? sync.lastOutcome.reason : null;
  const view = syncBarView({ status: sync.status, lastSyncedAt: sync.lastSyncedAt, reason });

  const rows = useMemo(
    () => conflictRows(testCases, sync.conflicts, localResultOf, sync.conflictRemote),
    [testCases, sync.conflicts, localResultOf, sync.conflictRemote],
  );

  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const resolve = useCallback(
    (row: ConflictRow, choice: SyncConflictChoice) => {
      if (row.remote === undefined) return;
      haptic.success();
      resolveSyncConflict(projectId, row.tcId, choice, row.remote);
    },
    [projectId, resolveSyncConflict],
  );

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }} accessible accessibilityLiveRegion="polite">
          <StatusDot label={t(view.textKey, view.textParams)} tone={view.tone} />
          {view.detailKey ? <Txt variant="small">{t(view.detailKey)}</Txt> : null}
        </View>
        <Button
          label={t('sc.sync.check')}
          variant="secondary"
          size="sm"
          icon="sync-outline"
          disabled={view.checkDisabled}
          onPress={() => void sync.checkNow()}
        />
      </View>
      {rows.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Notice text={t('sc.sync.conflictBanner', { n: rows.length })} tone="danger" icon="alert-circle-outline" />
          <Button label={t('sc.sync.conflictAction')} size="sm" onPress={() => setSheetOpen(true)} />
        </View>
      ) : null}
      <SyncConflictSheet visible={sheetOpen} onClose={closeSheet} rows={rows} onResolve={resolve} />
    </Card>
  );
}
