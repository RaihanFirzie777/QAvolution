// src/screens/scenario/RunConfirmationScreen.tsx
// "Konfirmasi Hasil" (Req 7.2 to 7.7, 7.11 to 7.14, 12.6, 13.11, 13.12).
//
// Read-only summary of the run draft. "Ubah hasil" goes back to the run and
// persists nothing. "Hasil sesuai & kirim ke Confluence" first saves the run
// with confirmRun, then publishes it with publishRun in the same tap.

import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from 'react-native';

import ConfluenceBadge from '../../components/ConfluenceBadge';
import EvidenceThumb from '../../components/EvidenceThumb';
import ResultChip from '../../components/ResultChip';
import { evidenceExists } from '../../services/evidenceFiles';
import { AppBar, Button, Card, Content, Field, Input, Notice, Screen, Stats, Txt } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useStore } from '../../store/StoreProvider';
import { countUnfinished, folderUrlPrefill, scenarioTestCasesForProject } from '../../store/scenario';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { haptic } from '../../utils/haptics';
import type { Session } from '../../types/session';
import type { ConfluenceStatus } from '../../types/confluence';
import type { RunTestCaseResult } from '../../types/scenario';

export type RunConfirmationScreenProps = {
  projectId: string;
  /** Draft hasil dari ScenarioFlow, kunci: id test case. Hanya dibaca di layar ini. */
  results: Record<string, RunTestCaseResult>;
  /** Waktu saat "Selesai" ditekan (Req 7.2). */
  finishedAt: Date;
  /** Sesi BRIAM tester; dipakai untuk publikasi. */
  session: Session;
  /** Nama tampilan tester dari fetchDisplayName; null bila tidak ada. */
  testerDisplayName: string | null;
  /** "Ubah hasil": kembali ke langkah run tanpa menyimpan apa pun (Req 7.5). */
  onBackToRun: () => void;
  /**
   * Opsional. Dipanggil saat tester menghapus evidence overlay. ScenarioFlow memperbarui draft,
   * sehingga penghapusan bertahan setelah "Ubah hasil". Tanpa prop ini penghapusan hanya lokal.
   */
  onRemoveEvidence?: (testCaseId: string, evidenceId: string) => void;
  /** Dipanggil setelah run tersimpan, sebelum publikasi selesai (opsional). */
  onConfirmed?: (runId: string) => void;
  /** "Tutup" setelah publikasi selesai, atau keluar bila project tidak ditemukan. */
  onClose: () => void;
};

type Phase = 'review' | 'sending' | 'done';

/** `message` berasal dari service (lewat tm); `messageKey` adalah kunci i18n milik layar ini. */
type Outcome = { status: ConfluenceStatus; message?: string; messageKey?: string };

export default function RunConfirmationScreen({
  projectId,
  results,
  finishedAt,
  session,
  testerDisplayName,
  onBackToRun,
  onRemoveEvidence,
  onConfirmed,
  onClose,
}: RunConfirmationScreenProps) {
  const { state, confirmRun, publishRun } = useStore();
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const project = state.projects.find((p) => p.id === projectId);
  const testCases = scenarioTestCasesForProject(state, projectId);

  const [folderUrl, setFolderUrl] = useState<string>(() =>
    project ? folderUrlPrefill(state, project) : '',
  );
  const [phase, setPhase] = useState<Phase>('review');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Blocks a second tap before the re-render disables the button.
  const submittingRef = useRef(false);
  // Overlay evidence the tester removed here before confirming (O-3, R10.3).
  // Hanya dipakai bila onRemoveEvidence tidak diberikan; selain itu draft di ScenarioFlow yang berubah.
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const removeOverlayEvidence = (testCaseId: string, evidenceId: string) => {
    if (onRemoveEvidence) onRemoveEvidence(testCaseId, evidenceId);
    else setRemovedIds((prev) => [...prev, evidenceId]);
  };

  // One entry per test case in order; a test case without a draft entry is "not run".
  const runResults: RunTestCaseResult[] = testCases.map((tc) => ({
    scenarioTestCaseId: tc.id,
    result: results[tc.id]?.result ?? null,
    evidence: (results[tc.id]?.evidence ?? []).filter((e) => !removedIds.includes(e.id)),
  }));
  const passed = runResults.filter((r) => r.result === 'Pass').length;
  const failed = runResults.filter((r) => r.result === 'Fail').length;
  const blocked = runResults.filter((r) => r.result === 'Blocked').length;
  const notRun = countUnfinished(runResults);
  const total = runResults.length;

  const trimmedFolder = folderUrl.trim();
  const parsed = trimmedFolder === '' ? null : parseConfluenceFolderUrl(trimmedFolder);
  const folderValid = parsed !== null && parsed.ok;
  const folderHint =
    trimmedFolder === ''
      ? FOLDER_URL_MESSAGES.blank
      : parsed !== null && !parsed.ok
        ? parsed.message
        : null;
  const canEditFolder = phase === 'review';
  const canSend = phase === 'review' && folderValid && project !== undefined;

  const handleSend = async () => {
    if (submittingRef.current || !canSend) return;
    submittingRef.current = true;
    setErrorMessage(null);
    setPhase('sending');

    const saved = confirmRun(
      projectId,
      runResults,
      finishedAt,
      { personalNumber: session.personalNumber, displayName: testerDisplayName },
      trimmedFolder,
    );
    if (!saved.ok) {
      // Nothing was persisted; the tester can correct the link or go back.
      submittingRef.current = false;
      haptic.error();
      const first = Object.values(saved.errors)[0];
      setErrorMessage(first ? tm(first) : t('sc.confirm.saveFail'));
      setPhase('review');
      return;
    }

    onConfirmed?.(saved.value.id);
    try {
      const sent = await publishRun(saved.value.id, session);
      if (sent.confluence.status === 'sent') haptic.success();
      setOutcome({ status: sent.confluence.status, message: sent.message });
    } catch {
      setOutcome({ status: 'failed', messageKey: 'sc.confirm.publishUnexpected' });
    }
    setPhase('done');
  };

  if (!project) {
    return (
      <Screen>
        <AppBar title={t('sc.confirm.title')} onBack={onClose} backLabel={t('common.back')} />
        <Content>
          <Notice text={t('sc.editor.notFound')} tone="danger" icon="alert-circle-outline" />
          <Button label={t('common.close')} variant="secondary" onPress={onClose} />
        </Content>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppBar
        title={t('sc.confirm.title')}
        subtitle={project.title}
        onBack={() => {
          // review: kembali ke run. sending: diabaikan (publikasi berjalan). done: tutup.
          if (phase === 'review') onBackToRun();
          else if (phase === 'done') onClose();
        }}
        backLabel={phase === 'review' ? t('sc.confirm.change') : t('common.back')}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
      <Content>
        {/* Read-only test case cards */}
        {runResults.map((r, index) => {
          const tc = testCases[index];
          const evidenceCount = r.evidence.length;
          const overlayEvidence = r.evidence.filter((e) => e.source === 'overlay');
          const dataLines = tc.testData.split(/\r?\n/).filter((line) => line.trim() !== '');
          return (
            <Card key={tc.id} style={{ gap: 12 }}>
              <Txt variant="id">{t('sc.tcN', { n: index + 1 })}</Txt>

              <View style={s.kv}>
                <Txt variant="label">{t('sc.lbl.function')}</Txt>
                <Txt variant="rowTitle">{tc.functionName}</Txt>
              </View>

              <View style={s.kv}>
                <Txt variant="label">{t('sc.lbl.scenario')}</Txt>
                <Txt variant="rowTitle">{tc.name}</Txt>
              </View>

              <View style={s.kv}>
                <Txt variant="label">{t('sc.lbl.testData')}</Txt>
                {dataLines.length === 0 ? (
                  <Txt variant="body">{t('common.none')}</Txt>
                ) : (
                  dataLines.map((line, i) => (
                    <Txt key={i} variant="body">
                      {line}
                    </Txt>
                  ))
                )}
              </View>

              <View style={s.kv}>
                <Txt variant="label">{t('sc.lbl.testStep')}</Txt>
                {tc.steps.map((step, i) => (
                  <Txt key={i} variant="body">
                    {i + 1}. {step}
                  </Txt>
                ))}
              </View>

              <View style={s.kv}>
                <Txt variant="label">{t('sc.lbl.expected')}</Txt>
                <Txt variant="body">{tc.expectedResult}</Txt>
              </View>

              <View style={s.statusRow}>
                <ResultChip result={r.result} readOnly />
                <Txt variant="small">{t('sc.confirm.evidence', { n: evidenceCount })}</Txt>
              </View>

              {overlayEvidence.length > 0 && (
                <View style={s.kv}>
                  <Txt variant="label">{t('sc.confirm.overlayEvidence', { n: overlayEvidence.length })}</Txt>
                  <View style={s.thumbRow}>
                    {overlayEvidence.map((item) => (
                      <EvidenceThumb
                        key={item.id}
                        item={item}
                        exists={evidenceExists}
                        onRemove={phase === 'review' ? () => removeOverlayEvidence(tc.id, item.id) : undefined}
                      />
                    ))}
                  </View>
                </View>
              )}
            </Card>
          );
        })}

        {/* Totals */}
        <Card>
          <Txt variant="title">{t('sc.confirm.summary')}</Txt>
          <Stats
            items={[
              { label: t('sc.confirm.passed'), value: passed, tone: 'ok' },
              { label: t('sc.confirm.failed'), value: failed, tone: 'danger' },
              { label: t('sc.confirm.blocked'), value: blocked, tone: 'warn' },
              { label: t('sc.confirm.notRun'), value: notRun, tone: 'neutral' },
              { label: t('sc.confirm.total'), value: total, tone: 'neutral' },
            ]}
          />
        </Card>

        {/* Required folder link (Req 7.11, 7.12, 13.11, 13.12) */}
        <Card>
          <Field label={t('sc.confirm.folder')} error={folderHint !== null ? tm(folderHint) : null}>
            <Input
              value={folderUrl}
              onChangeText={setFolderUrl}
              editable={canEditFolder}
              placeholder={t('sc.confirm.folderPh')}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              accessibilityLabel={t('sc.confirm.folder')}
              invalid={folderHint !== null && trimmedFolder !== ''}
            />
          </Field>
        </Card>

        {errorMessage !== null && <Notice text={errorMessage} tone="danger" icon="alert-circle-outline" />}

        {/* Actions */}
        {phase === 'review' && (
          <View style={{ gap: 10 }}>
            <Button label={t('sc.confirm.change')} variant="secondary" onPress={onBackToRun} />
            <Button label={t('sc.confirm.send')} onPress={handleSend} disabled={!canSend} />
          </View>
        )}

        {phase === 'sending' && (
          <Card>
            <View style={s.statusRowFlat}>
              <ActivityIndicator color={c.brand} />
              <Txt variant="body">{t('sc.confirm.sending')}</Txt>
            </View>
          </Card>
        )}

        {phase === 'done' && outcome !== null && (
          <Card>
            <ConfluenceBadge status={outcome.status} />
            <Txt variant="body">
              {outcome.messageKey ? t(outcome.messageKey) : tm(outcome.message)}
            </Txt>
            <Button label={t('common.close')} onPress={onClose} />
          </Card>
        )}
      </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  kv: { gap: 4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusRowFlat: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
}));
