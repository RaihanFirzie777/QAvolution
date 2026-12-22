// Phase 4: tinjauan read-only sebelum project disetujui (Req 4, 5).

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import Breadcrumb from '../../components/Breadcrumb';
import ChoiceDialog from '../../components/ChoiceDialog';
import CoachTarget from '../../components/coach/CoachTarget';
import { useCoachScroller } from '../../components/coach/useCoachScroller';
import ScenarioTcDropdown, { ScenarioTcFields } from '../../components/ScenarioTcDropdown';
import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Content, EmptyState, Field, Input, Notice, Screen, Tag, Txt } from '../../components/ui';
import { COACH_SCREEN_STEPS } from '../../constants/coachSteps';
import { PRODUCT_APPS } from '../../constants/config';
import { useScreenTour } from '../../hooks/useScreenTour';
import { useTheme } from '../../theme/ThemeProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { PUBLISH_MESSAGES } from '../../services/confluencePublish';
import { openProductApp } from '../../services/openApp';
import { useStore } from '../../store/StoreProvider';
import { scenarioTestCasesForProject, validateReadyForApproval } from '../../store/scenario';
import type { ApprovalBlockReason, ApprovalDecision, ApprovalReview } from '../../store/scenarioApproval';
import { jiraTestLabel } from '../../store/scenarioJira';
import type { Session } from '../../types/session';
import { toggleOpenId } from '../../utils/accordion';
import { reviewBreadcrumbSteps } from '../../utils/breadcrumbSteps';
import { screenScope } from '../../utils/coachmark';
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
   * scLinked true bila project memakai halaman SC yang sudah ada (tidak ada halaman dibuat, Phase 11).
   * openMessage berisi pesan jika aplikasi gagal dibuka (hanya jalur tanpa pembuatan SC).
   */
  onApproved: (openMessage: string | null, scCreated: boolean, scLinked?: boolean) => void;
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
  // Selisih TC lokal dengan halaman SC yang sudah ada. Terisi membuka dialog pilihan (Phase 11 Requirement 2.2).
  const [review, setReview] = useState<ApprovalReview | null>(null);
  // Paling banyak satu TC terbuka (Requirement 53).
  const [openId, setOpenId] = useState<string | null>(null);
  const toggleOpen = (id: string) => setOpenId((prev) => toggleOpenId(prev, id));

  const project = state.projects.find((p) => p.id === projectId) ?? null;
  const testCases = useMemo(() => scenarioTestCasesForProject(state, projectId), [state, projectId]);
  const ready = useMemo(() => validateReadyForApproval(state, projectId), [state, projectId]);
  // Tur mini saat review pertama kali dibuka (Phase 11 Part 3 findings). Hook dipanggil sebelum return awal.
  const coachScroll = useCoachScroller(screenScope('review'));
  useScreenTour('review', COACH_SCREEN_STEPS.review, project !== null);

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

  /**
   * decision hanya diisi saat approve dipanggil ulang setelah user memilih di dialog selisih
   * (Phase 11 Requirement 2.2). Tanpa decision, selisih dengan halaman SC membuka dialog dan tidak ada yang berubah.
   */
  const runApprove = async (decision?: ApprovalDecision) => {
    if (busy || !canContinue) return;
    // Nama yang belum disimpan ikut disimpan dulu, supaya SC dibuat dengan nama yang terlihat di layar.
    if (isDraft && project && nameDraft.trim() !== project.title && !saveName()) return;
    setBusy(true);
    setError(null);
    setScError(null);
    try {
      let scCreated = false;
      let scLinked = false;
      let jiraWarning: string | null = null;
      if (isDraft) {
        // Halaman SC dibuat dulu. Project disetujui hanya bila halaman berhasil dibuat atau ditautkan (Requirement 15).
        const res = await approveProjectWithSc(project.id, session, decision);
        if (!res.ok) {
          if (res.reason === 'needsReview') {
            haptic.warning();
            setReview(res.review);
            return;
          }
          haptic.error();
          if (res.reason === 'config' || res.reason === 'invalid') setError(tm(res.message));
          else setScError(scApprovalText(res.reason, res.message));
          return;
        }
        haptic.success();
        // Project tertaut memakai halaman yang sudah ada: tidak ada halaman baru dibuat.
        scLinked = res.linked === true;
        scCreated = !scLinked;
        jiraWarning = res.jiraWarning ?? null;
      }
      // Setelah SC dibuat, pilihan "Tetap" / "Buka produk" menggantikan pembukaan otomatis (Requirement 24).
      let message: string | null = null;
      if (app && !scCreated && !scLinked) {
        const opened = await openProductApp(app);
        if (!opened.ok) message = opened.message;
      }
      onApproved(message, scCreated, scLinked);
      // Dipanggil setelah onApproved agar snackbar "SC Page berhasil dibuat" dari alur tidak menimpanya (Requirement 99.1).
      if (jiraWarning !== null) {
        haptic.error();
        snackbar.show(t('sc.jira.syncFailedKeepPage', { msg: jiraWarning }));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = () => runApprove();

  /** Pilihan di dialog selisih: tutup dialog lalu approve ulang dengan keputusan itu. */
  const handleDecision = (decision: ApprovalDecision) => {
    setReview(null);
    void runApprove(decision);
  };

  return (
    <Screen>
      <ChoiceDialog
        visible={review !== null}
        title={t('sc.review.diff.title')}
        message={t('sc.review.diff.message', {
          nameDiffers: review?.nameDiffers.length ?? 0,
          localOnly: review?.localOnly.length ?? 0,
          remoteOnly: review?.remoteOnly.length ?? 0,
        })}
        options={[
          { label: t('sc.review.diff.followRemote'), onPress: () => handleDecision('followRemote') },
          { label: t('sc.review.diff.keepLocal'), onPress: () => handleDecision('keepLocal'), variant: 'secondary' },
        ]}
        cancelLabel={t('sc.review.diff.cancel')}
        onCancel={() => setReview(null)}
      />
      <AppBar
        title={headerTitle}
        subtitle={headerSubtitle}
        wrapTitle
        onBack={isDraft ? onBackToEdit : onClose}
        backLabel={isDraft ? t('sc.review.backToEdit') : t('common.back')}
      />
      <Content {...coachScroll}>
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
            <CoachTarget id="rv.name" style={{ gap: 12 }}>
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
            </CoachTarget>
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

        <CoachTarget id="rv.approve">
          <Button
            label={t('sc.review.approve')}
            onPress={handleApprove}
            disabled={!canContinue || busy}
            loading={busy}
          />
        </CoachTarget>

        {isDraft ? (
          <CoachTarget id="rv.back">
            <Button label={t('sc.review.backToEdit')} variant="secondary" onPress={onBackToEdit} disabled={busy} />
          </CoachTarget>
        ) : null}
      </Content>
    </Screen>
  );
}
