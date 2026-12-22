// src/components/DeleteRequestCard.tsx
// Phase 11 Part 2 task 23.2 (Requirement 15.2): status permintaan hapus project di Detail project.
// "Menunggu persetujuan (n dari m)" dengan tombol "Batalkan permintaan" untuk pengaju. Data permintaan datang dari
// pengecekan berkala (hooks/useCollabInbox); komponen ini hanya menampilkan.
import React from 'react';
import { View } from 'react-native';

import { Button, Card, StatusDot, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { rejecterOf } from '../store/collabInbox';
import { approvalProgress, canExecute, requestStatus } from '../utils/deleteApproval';
import type { DeleteRequest } from '../utils/deleteApproval';

export type DeleteRequestCardProps = {
  request: DeleteRequest;
  /** PN user ini. */
  selfPn: string;
  busy?: boolean;
  onCancel: () => void;
  /** Pengaju, setelah semua setuju: menjalankan penghapusan (konfirmasi dilakukan pemanggil). */
  onExecute: () => void;
  /** Dapat diganti di tes. Bawaan: sekarang. */
  now?: Date | number;
};

/** Kartu hanya relevan bagi non-pengaju selama permintaan masih berjalan; pengaju melihat semua status. */
export function showDeleteRequestCard(request: DeleteRequest | null | undefined, selfPn: string, now: Date | number): boolean {
  if (!request) return false;
  if (request.requesterPn === selfPn.trim()) return true;
  const status = requestStatus(request, now);
  return status === 'pending' || status === 'approved';
}

export default function DeleteRequestCard({ request, selfPn, busy = false, onCancel, onExecute, now }: DeleteRequestCardProps) {
  const { t } = useI18n();
  const at = now ?? Date.now();
  const status = requestStatus(request, at);
  const progress = approvalProgress(request);
  const isRequester = request.requesterPn === selfPn.trim();
  const requesterName = request.requesterName.trim() !== '' ? request.requesterName : request.requesterPn;

  let text: string;
  let tone: 'warn' | 'ok' | 'danger';
  switch (status) {
    case 'pending':
      text = t('cdel.card.pending', { n: progress.approved, m: progress.total });
      tone = 'warn';
      break;
    case 'approved':
      text = isRequester ? t('cdel.card.approved') : t('cdel.card.approvedWait', { name: requesterName });
      tone = 'ok';
      break;
    case 'rejected':
      text = t('cdel.card.rejected', { name: rejecterOf(request) ?? '' });
      tone = 'danger';
      break;
    case 'expired':
      text = t('cdel.card.expired');
      tone = 'danger';
      break;
  }

  return (
    <Card>
      <Txt variant="rowTitle" accessibilityRole="header">
        {t('cdel.card.title')}
      </Txt>
      <View accessible accessibilityLiveRegion="polite">
        <StatusDot label={text} tone={tone} />
      </View>
      <Txt variant="small">{t('cdel.card.by', { name: requesterName })}</Txt>
      {isRequester ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {canExecute(request, selfPn, at) ? (
            <Button label={t('cdel.card.executeNow')} variant="danger" size="sm" disabled={busy} onPress={onExecute} />
          ) : null}
          <Button label={t('cdel.card.cancel')} variant="secondary" size="sm" disabled={busy} onPress={onCancel} />
        </View>
      ) : null}
    </Card>
  );
}
