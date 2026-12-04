// Phase 4: tinjauan read-only sebelum project disetujui (Req 4, 5).

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import ScenarioTcDropdown, { ScenarioTcFields } from '../../components/ScenarioTcDropdown';
import { AppBar, Button, Card, Content, EmptyState, Notice, Screen, Tag, Txt } from '../../components/ui';
import { PRODUCT_APPS } from '../../constants/config';
import { useTheme } from '../../theme/ThemeProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { PUBLISH_MESSAGES } from '../../services/confluencePublish';
import { openProductApp } from '../../services/openApp';
import { useStore } from '../../store/StoreProvider';
import { scenarioTestCasesForProject, validateReadyForApproval } from '../../store/scenario';
import type { ApprovalBlockReason } from '../../store/scenarioApproval';
import type { Session } from '../../types/session';
import { haptic } from '../../utils/haptics';
import { formatProjectHeaderLines } from '../../utils/projectHeader';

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
  const { state, approveProjectWithSc } = useStore();
  const { t, tm } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Penolakan karena judul SC di Confluence (Requirement 15.4). Sudah diterjemahkan.
  const [scError, setScError] = useState<string | null>(null);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const toggleOpen = (id: string) =>
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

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
    t(project.mode === 'ai' ? 'ws.mode.ai' : 'ws.mode.manual'),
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

  const handleApprove = async () => {
    if (busy || !canContinue) return;
    setBusy(true);
    setError(null);
    setScError(null);
    try {
      let scCreated = false;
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
      }
      // Setelah SC dibuat, pilihan "Tetap" / "Buka produk" menggantikan pembukaan otomatis (Requirement 24).
      let message: string | null = null;
      if (app && !scCreated) {
        const opened = await openProductApp(app);
        if (!opened.ok) message = opened.message;
      }
      onApproved(message, scCreated);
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
        <Card style={{ gap: 12 }}>
          <KV label={t('sc.review.titleLabel')} value={project.title} />
          <KV label={t('sc.lbl.product')} value={app ? app.name : project.productId} />
          <KV label={t('sc.review.mode')} value={project.mode === 'ai' ? t('sc.mode.ai') : t('sc.mode.manual')} />
        </Card>

        {testCases.length === 0 ? <EmptyState body={t('sc.review.noCases')} /> : null}

        {testCases.map((tc) => (
          <ScenarioTcDropdown
            key={tc.id}
            order={tc.order}
            name={tc.name}
            expanded={openIds.includes(tc.id)}
            onToggle={() => toggleOpen(tc.id)}
          >
            {tc.jiraKey ? (
              <View style={{ flexDirection: 'row' }}>
                <Tag label={tc.jiraKey} mono />
              </View>
            ) : null}
            <ScenarioTcFields tc={tc} />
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
