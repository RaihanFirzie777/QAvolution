// Phase 4: tinjauan read-only sebelum project disetujui (Req 4, 5).

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import Breadcrumb from '../../components/Breadcrumb';
import ScenarioTcDropdown, { ScenarioTcFields } from '../../components/ScenarioTcDropdown';
import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Content, EmptyState, Field, Input, Notice, Screen, Tag, Txt } from '../../components/ui';
import { PRODUCT_APPS } from '../../constants/config';
import { useTheme } from '../../theme/ThemeProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { PUBLISH_MESSAGES } from '../../services/confluencePublish';
import { openProductApp } from '../../services/openApp';
import { useStore } from '../../store/StoreProvider';
import { scenarioTestCasesForProject, validateReadyForApproval } from '../../store/scenario';
import type { ApprovalBlockReason } from '../../store/scenarioApproval';
import { jiraTestLabel } from '../../store/scenarioJira';
import type { Session } from '../../types/session';
import { toggleOpenId } from '../../utils/accordion';
import { reviewBreadcrumbSteps } from '../../utils/breadcrumbSteps';
import { haptic } from '../../utils/haptics';
import { formatProjectHeaderLines, projectModeKey } from '../../utils/projectHeader';

export type ScenarioReviewScreenProps = {
  projectId: string;
  /** Sesi BRIAM tester. Dipakai untuk membuat halaman SC saat persetujuan (Requirement 15). */
  session: Session;
  /** Kembali ke langkah edit (hanya ditampilkan saat status Draft). */
  onBackToEdit: () => void;
  /**
   * Dipanggil setelah persetujuan. scCreated true bila halaman SC baru dibuat pada aksi ini
   * (pilihan "Tetap" / "Buka produk" ditampilkan oleh pemanggil, Requirement 24).
   * openMessage berisi pesan jika aplikasi gagal dibuka (hanya jalur tanpa pembuatan SC).
   */
  onApproved: (openMessage: string | null, scCreated: boolean) => void;
  /** Opsional. Menutup alur; dipakai tombol back AppBar untuk project non-Draft dan notFound. */
  onClose?: () => void;
};

function KV({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Txt variant="label">{label}</Txt>
      <Txt variant="body" color={c.ink}>
        {value}
      </Txt>
    </View>
  );
}

export default function ScenarioReviewScreen({
  projectId,
  session,
  onBackToEdit,
  onApproved,
  onClose,
}: ScenarioReviewScreenProps) {
  const { state, approveProjectWithSc, renameProject } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);
  // Nama project yang sedang diketik (Req 69.1). Disimpan lewat tombol atau saat Setuju.
  const [nameDraft, setNameDraft] = useState(
    () => state.projects.find((p) => p.id === projectId)?.title ?? '',
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Penolakan karena judul SC di Confluence (Requirement 15.4). Sudah diterjemahkan.
  const [scError, setScError] = useState<string | null>(null);
  // Paling banyak satu TC terbuka (Requirement 53).
  const [openId, setOpenId] = useState<string | null>(null);
  const toggleOpen = (id: string) => setOpenId((prev) => toggleOpenId(prev, id));

  const project = state.projects.find((p) => p.id === projectId) ?? null;
  const testCases = useMemo(() => scenarioTestCasesForProject(state, projectId), [state, projectId]);
  const ready = useMemo(() => validateReadyForApproval(state, projectId), [state, projectId]);

  if (!project) {
    return (
      <Screen>
        <AppBar title={t('sc.review.title')} onBack={onClose} backLabel={t('common.back')} />
        <Content>
          <Notice text={t('sc.editor.notFound')} tone="danger" icon="alert-circle-outline" />
        </Content>
      </Screen>
    );
  }

  const app = PRODUCT_APPS.find((a) => a.id === project.productId) ?? null;
  const isDraft = project.status === 'Draft';
  const canContinue = (isDraft && ready.ok) || project.status === 'Approved';
  const disabledReason = isDraft && !ready.ok ? ready.message : null;
  const [headerTitle, headerSubtitle] = formatProjectHeaderLines(
    project.title,
    t(projectModeKey(project)),
    t(`hist.project.status.${project.status}`),
    testCases.length,
  );

  /** Pesan untuk penolakan persetujuan karena halaman SC (Requirement 15). Project tetap Draft. */
  const scApprovalText = (reason: ApprovalBlockReason, message: string): string => {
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
        return t('sc.review.approveBusy');
      default:
        return tm(message);
    }
  };

  /** Menyimpan nama dari field. False bila kosong, lalu pesan tampil dan tidak ada yang disimpan. */
  const saveName = (): boolean => {
    if (!project) return false;
    const trimmed = nameDraft.trim();
    if (trimmed.length === 0) {
      haptic.error();
      setNameError(t('sc.review.nameEmpty'));
      return false;
    }
    const res = renameProject(project.id, trimmed);
    if (!res.ok) {
      haptic.error();
      setNameError(tm(Object.values(res.errors)[0] ?? null));
      return false;
    }
    setNameError(null);
    setNameDraft(res.value.title);
    return true;
  };

  const handleSaveName = () => {
    if (busy || !project) return;
    const nameDirty = nameDraft.trim() !== project.title;
    if (nameDirty && saveName()) {
      haptic.success();
      snackbar.show(t('sc.review.nameSaved'));
    }
  };

  const handleApprove = async () => {
    if (busy || !canContinue) return;
    // Nama yang belum disimpan ikut disimpan dulu, supaya SC dibuat dengan nama yang terlihat di layar.
    if (isDraft && project && nameDraft.trim() !== project.title && !saveName()) return;
    setBusy(true);
    setError(null);
    setScError(null);
    try {
      let scCreated = false;
      let jiraWarning: string | null = null;
      if (isDraft) {
        // Halaman SC dibuat dulu. Project disetujui hanya bila halaman berhasil dibuat (Requirement 15).
        const res = await approveProjectWithSc(project.id, session);
        if (!res.ok) {
          haptic.error();
          if (res.reason === 'config' || res.reason === 'invalid') setError(tm(res.message));
          else setScError(scApprovalText(res.reason, res.message));
          return;
        }
        haptic.success();
        scCreated = true;
        jiraWarning = res.jiraWarning ?? null;
      }
      // Setelah SC dibuat, pilihan "Tetap" / "Buka produk" menggantikan pembukaan otomatis (Requirement 24).
      let message: string | null = null;
      if (app && !scCreated) {
        const opened = await openProductApp(app);
        if (!opened.ok) message = opened.message;
      }
      onApproved(message, scCreated);
      // Dipanggil setelah onApproved agar snackbar "SC Page berhasil dibuat" dari alur tidak menimpanya (Requirement 99.1).
      if (jiraWarning !== null) {
        haptic.error();
        snackbar.show(t('sc.jira.syncFailedKeepPage', { msg: jiraWarning }));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <AppBar
        title={headerTitle}
        subtitle={headerSubtitle}
        wrapTitle
        onBack={isDraft ? onBackToEdit : onClose}
        backLabel={isDraft ? t('sc.review.backToEdit') : t('common.back')}
      />
      <Content>
        <Breadcrumb
          steps={reviewBreadcrumbSteps({
            reviewLabel: t('ws.crumb.reviewPage'),
            draftLabel: t('ws.status.draft'),
            // Sama dengan aksi back AppBar: Draft kembali ke editor, status lain ke onClose.
            onBack: isDraft ? onBackToEdit : onClose,
          })}
        />
        <Card style={{ gap: 12 }}>
          {isDraft ? (
            <>
              <Field label={t('sc.review.nameLabel')} error={nameError ?? undefined}>
                <Input
                  value={nameDraft}
                  onChangeText={(v) => {
                    setNameDraft(v);
                    setNameError(null);
                  }}
                  editable={!busy}
                  invalid={!!nameError}
                />
              </Field>
              <Button
                label={t('sc.review.nameSave')}
                variant="secondary"
                onPress={handleSaveName}
                disabled={busy}
              />
            </>
          ) : (
            <KV label={t('sc.review.titleLabel')} value={project.title} />
          )}
          <KV label={t('sc.lbl.product')} value={app ? app.name : project.productId} />
          <KV
            label={t('sc.review.mode')}
            value={t('sc.review.modeValue', { mode: t(projectModeKey(project)), n: testCases.length })}
          />
        </Card>

        {testCases.length === 0 ? <EmptyState body={t('sc.review.noCases')} /> : null}

        {testCases.map((tc) => (
          <ScenarioTcDropdown
            key={tc.id}
            order={tc.order}
            name={tc.name}
            expanded={openId === tc.id}
            onToggle={() => toggleOpen(tc.id)}
          >
            {tc.jiraKey ? (
              <View style={{ flexDirection: 'row' }}>
                <Tag label={tc.jiraKey} mono />
              </View>
            ) : null}
            <ScenarioTcFields tc={tc} jiraTestKey={jiraTestLabel(project, tc.id)} />
          </ScenarioTcDropdown>
        ))}

        {disabledReason ? <Notice text={tm(disabledReason)} tone="warn" icon="alert-circle-outline" /> : null}
        {busy && isDraft ? <Notice text={t('sc.review.creating')} tone="neutral" icon="sync-outline" /> : null}
        {error ? <Notice text={tm(error)} tone="danger" icon="alert-circle-outline" /> : null}
        {scError ? <Notice text={scError} tone="danger" icon="alert-circle-outline" /> : null}

        <Button
          label={t('sc.review.approve')}
          onPress={handleApprove}
          disabled={!canContinue || busy}
          loading={busy}
        />

        {isDraft ? (
          <Button label={t('sc.review.backToEdit')} variant="secondary" onPress={onBackToEdit} disabled={busy} />
        ) : null}
      </Content>
    </Screen>
  );
}
