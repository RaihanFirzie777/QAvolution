// Phase 4: tinjauan read-only sebelum project disetujui (Req 4, 5).

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { AppBar, Button, Card, Content, EmptyState, Notice, Screen, Tag, Txt } from '../../components/ui';
import { PRODUCT_APPS } from '../../constants/config';
import { useTheme } from '../../theme/ThemeProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { openProductApp } from '../../services/openApp';
import { useStore } from '../../store/StoreProvider';
import { scenarioTestCasesForProject, validateReadyForApproval } from '../../store/scenario';
import { haptic } from '../../utils/haptics';

export type ScenarioReviewScreenProps = {
  projectId: string;
  /** Kembali ke langkah edit (hanya ditampilkan saat status Draft). */
  onBackToEdit: () => void;
  /** Dipanggil setelah persetujuan; openMessage berisi pesan jika aplikasi gagal dibuka. */
  onApproved: (openMessage: string | null) => void;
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

export default function ScenarioReviewScreen({ projectId, onBackToEdit, onApproved }: ScenarioReviewScreenProps) {
  const { state, approveProject } = useStore();
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const project = state.projects.find((p) => p.id === projectId) ?? null;
  const testCases = useMemo(() => scenarioTestCasesForProject(state, projectId), [state, projectId]);
  const ready = useMemo(() => validateReadyForApproval(state, projectId), [state, projectId]);

  if (!project) {
    return (
      <Screen>
        <AppBar title={t('sc.review.title')} />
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

  const handleApprove = async () => {
    if (busy || !canContinue) return;
    setBusy(true);
    setError(null);
    try {
      if (isDraft) {
        const res = approveProject(project.id);
        if (!res.ok) {
          haptic.error();
          setError(Object.values(res.errors)[0] ?? t('sc.review.approveFail'));
          return;
        }
        haptic.success();
      }
      let message: string | null = null;
      if (app) {
        const opened = await openProductApp(app);
        if (!opened.ok) message = opened.message;
      }
      onApproved(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <AppBar
        title={t('sc.review.title')}
        subtitle={project.title}
        onBack={isDraft ? onBackToEdit : undefined}
        backLabel={t('sc.review.backToEdit')}
      />
      <Content>
        <Card style={{ gap: 12 }}>
          <KV label={t('sc.review.titleLabel')} value={project.title} />
          <KV label={t('sc.lbl.product')} value={app ? app.name : project.productId} />
          <KV label={t('sc.review.mode')} value={project.mode === 'ai' ? t('sc.mode.ai') : t('sc.mode.manual')} />
        </Card>

        {testCases.length === 0 ? <EmptyState body={t('sc.review.noCases')} /> : null}

        {testCases.map((tc) => (
          <Card key={tc.id} style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Txt variant="id">{t('sc.tcN', { n: tc.order })}</Txt>
              {tc.jiraKey ? <Tag label={tc.jiraKey} mono /> : null}
            </View>
            <KV label={t('sc.lbl.function')} value={tc.functionName} />
            <KV label={t('sc.lbl.scenario')} value={tc.name} />
            <KV label={t('sc.lbl.testData')} value={tc.testData.trim() === '' ? t('common.none') : tc.testData} />
            <View style={{ gap: 2 }}>
              <Txt variant="label">{t('sc.lbl.steps')}</Txt>
              {tc.steps.map((s, i) => (
                <Txt key={i} variant="body" color={c.ink}>
                  {i + 1}. {s}
                </Txt>
              ))}
            </View>
            <KV label={t('sc.lbl.expected')} value={tc.expectedResult} />
          </Card>
        ))}

        {disabledReason ? <Notice text={tm(disabledReason)} tone="warn" icon="alert-circle-outline" /> : null}
        {error ? <Notice text={tm(error)} tone="danger" icon="alert-circle-outline" /> : null}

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
