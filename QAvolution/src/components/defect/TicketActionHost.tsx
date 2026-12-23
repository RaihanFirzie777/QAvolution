// src/components/defect/TicketActionHost.tsx
// Phase 10 task 25.1 (Requirement 24.4, 24.5, 23.4): logika aksi baris tiket (Lihat, Update, Hapus) yang
// dipakai bersama oleh DefectTrackerScreen dan modal tiket. Merender children(api) lalu modal Lihat dan Update.
import React, { useEffect, useRef, useState } from 'react';

import { useI18n } from '../../i18n/I18nProvider';
import type { JiraFetchFn } from '../../services/jira';
import type { JiraClient, JiraLoadPat } from '../../services/jiraClient';
import { ticketActivityDescription } from '../../store/defectActivity';
import { useStore } from '../../store/StoreProvider';
import type { TicketAction } from '../../utils/defectTableActions';
import { deleteConfirmParams, deleteErrorKey, ticketActionsDisabled } from '../../utils/defectTicketActions';
import type { IssueRow } from '../../utils/defectIssueRow';
import { setOperationBusy } from '../../utils/operationBusy';
import { Notice } from '../ui';
import { useConfirmDialog } from '../useConfirmDialog';
import DefectTicketDetailModal from './DefectTicketDetailModal';
import DefectTicketEditModal from './DefectTicketEditModal';

export type TicketActionApi = {
  onAction: (issue: IssueRow, action: TicketAction) => void;
  /** True bila PAT belum ada atau hapus sedang berjalan. */
  actionsDisabled: boolean;
  /** Sama dengan hapus sedang berjalan. */
  busy: boolean;
  /** Notice galat hapus, atau null. */
  errorNotice: React.ReactNode;
};

export type TicketActionHostProps = {
  personalNumber: string;
  client: Pick<JiraClient, 'deleteIssue'> | null;
  /** null = PAT masih dibaca. */
  patSaved: boolean | null;
  notify: (message: string) => void;
  onChanged: () => void;
  /** Dipanggil dengan key tiket setelah Hapus berhasil (sebelum onChanged). */
  onDeleted?: (key: string) => void;
  /** Hanya untuk tes: diteruskan ke modal Lihat dan Update. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  children: (api: TicketActionApi) => React.ReactNode;
};

export default function TicketActionHost({
  personalNumber,
  client,
  patSaved,
  notify,
  onChanged,
  onDeleted,
  loadPat,
  fetchFn,
  children,
}: TicketActionHostProps) {
  const { t } = useI18n();
  const { confirm, dialog } = useConfirmDialog();
  const { removeDefectByKey, recordDefectActivity } = useStore();
  // Aksi store lewat ref agar tidak memicu efek atau pemanggilan ganda (Req 44.2, 44.3).
  const recordActivityRef = useRef(recordDefectActivity);
  recordActivityRef.current = recordDefectActivity;
  // Tiket yang sedang dibuka di modal Update; dikosongkan saat modal ditutup agar satu Update dicatat sekali.
  const editTargetRef = useRef<{ key: string; summary: string } | null>(null);

  const [viewKey, setViewKey] = useState<string | null>(null);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  // Selama hapus berjalan, sesi tidak boleh habis (setOperationBusy) dan aksi dinonaktifkan.
  useEffect(() => {
    if (!deleting) return;
    setOperationBusy('defect', true);
    return () => setOperationBusy('defect', false);
  }, [deleting]);

  const closeEdit = (saved: boolean) => {
    const target = editTargetRef.current;
    editTargetRef.current = null;
    setEditKey(null);
    if (saved) {
      onChanged();
      notify(t('defect.table.update.success'));
      if (target !== null) {
        recordActivityRef.current('Update defect ticket', ticketActivityDescription(target.key, target.summary));
      }
    }
  };

  const runDelete = async (issue: IssueRow) => {
    if (deletingRef.current || client === null) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      const r = await client.deleteIssue(issue.key);
      if (r.ok) {
        removeDefectByKey(issue.key);
        recordActivityRef.current('Delete defect ticket', ticketActivityDescription(issue.key, issue.summary));
        if (mountedRef.current) {
          onDeleted?.(issue.key);
          onChanged();
          notify(t('defect.table.delete.success'));
        }
      } else if (mountedRef.current) {
        setDeleteError(
          t('defect.table.delete.failed', { key: issue.key, reason: t(deleteErrorKey(r.error, r.message)) }),
        );
      }
    } catch {
      if (mountedRef.current) {
        setDeleteError(
          t('defect.table.delete.failed', { key: issue.key, reason: t('defect.table.delete.error.generic') }),
        );
      }
    } finally {
      deletingRef.current = false;
      if (mountedRef.current) setDeleting(false);
    }
  };

  const onAction = (issue: IssueRow, action: TicketAction) => {
    if (action === 'view') {
      setViewKey(issue.key);
    } else if (action === 'update') {
      editTargetRef.current = { key: issue.key, summary: issue.summary };
      setEditKey(issue.key);
    } else {
      confirm({
        title: t('defect.table.delete.title'),
        message: t('defect.table.delete.message', deleteConfirmParams(issue)),
        confirmLabel: t('defect.table.delete.confirm'),
        cancelLabel: t('defect.table.delete.cancel'),
        tone: 'danger',
        onConfirm: () => void runDelete(issue),
      });
    }
  };

  const api: TicketActionApi = {
    onAction,
    actionsDisabled: ticketActionsDisabled(patSaved, deleting),
    busy: deleting,
    errorNotice: deleteError !== null ? <Notice text={deleteError} tone="danger" /> : null,
  };

  return (
    <>
      {children(api)}
      <DefectTicketDetailModal
        visible={viewKey !== null}
        issueKey={viewKey}
        personalNumber={personalNumber}
        onClose={() => setViewKey(null)}
        loadPat={loadPat}
        fetchFn={fetchFn}
      />
      <DefectTicketEditModal
        visible={editKey !== null}
        issueKey={editKey}
        personalNumber={personalNumber}
        onClose={closeEdit}
        loadPat={loadPat}
        fetchFn={fetchFn}
      />
      {dialog}
    </>
  );
}
