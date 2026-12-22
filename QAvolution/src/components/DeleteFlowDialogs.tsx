// src/components/DeleteFlowDialogs.tsx
// Phase 11 Part 2 task 23.2 (Requirement 15.4, 15.5, 15.7): dialog alur "Hapus semua" tanpa Alert.alert.
//   preparing  menyiapkan (membaca collaborator dan data project)
//   confirm    ringkasan jumlah Test, Test Set, SC Page, dan konfirmasi (ConfirmDialog tone danger)
//   running    progres Test x/y, Test Set, SC Page
//   failed     galat yang jelas, apa yang sudah dan belum terhapus, dan tombol Ulangi (aman diulang)
// Status dipegang hooks/useSharedDeletion; komponen ini hanya menampilkan.
import React from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';

import ConfirmDialog from './ConfirmDialog';
import { Button, Txt } from './ui';
import type { SharedDeletionRunner } from '../hooks/useSharedDeletion';
import { useI18n } from '../i18n/I18nProvider';
import { progressText, reportLines } from '../store/collabDelete';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';

const useStyles = makeStyles((c) => ({
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: c.overlay },
  sheet: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: 20,
    gap: 10,
  },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  flex: { flex: 1 },
}));

export default function DeleteFlowDialogs({ runner }: { runner: SharedDeletionRunner }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const { flow } = runner;

  const working = flow.kind === 'preparing' || flow.kind === 'running';
  const failed = flow.kind === 'failed' ? flow : null;
  const bodyVisible = working || failed !== null;

  let title = '';
  let message = '';
  if (flow.kind === 'preparing') {
    title = t('cdel.preparing.title');
    message = t('cdel.preparing');
  } else if (flow.kind === 'running') {
    title = t('cdel.run.title');
    const p = progressText(flow.progress);
    message = t(p.key, p.params);
  } else if (failed) {
    title = t('cdel.fail.title');
    message = failed.message;
  }

  return (
    <>
      <ConfirmDialog
        visible={flow.kind === 'confirm'}
        title={t('cdel.confirm.title')}
        message={
          flow.kind === 'confirm'
            ? [
                t('cdel.confirm.message', { tests: flow.tests, testSets: flow.testSets }),
                flow.skippedTc > 0 ? t('cdel.confirm.skipped', { n: flow.skippedTc }) : '',
              ]
                .filter((x) => x !== '')
                .join(' ')
            : ''
        }
        confirmLabel={t('cdel.confirm.action')}
        cancelLabel={t('common.cancel')}
        tone="danger"
        onConfirm={runner.confirm}
        onCancel={runner.close}
      />

      <Modal visible={bodyVisible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {
        if (!working) runner.close();
      }}>
        <View style={s.overlay}>
          <View style={s.sheet} accessibilityViewIsModal accessibilityLiveRegion="polite">
            <Txt variant="title" accessibilityRole="header">
              {title}
            </Txt>
            <View style={s.progressRow}>
              {working ? <ActivityIndicator color={c.brand} /> : null}
              <Txt variant="body" color={c.ink} style={s.flex}>
                {message}
              </Txt>
            </View>
            {failed ? (
              <View style={{ gap: 4 }}>
                {failed.stage !== 'start' && failed.stage !== 'local' ? (
                  <Txt variant="body" color={c.ink}>
                    {t(`cdel.fail.stage.${failed.stage}`)}
                  </Txt>
                ) : null}
                {failed.report
                  ? reportLines(failed.report).map((line) => (
                      <Txt key={line.key} variant="small">
                        {t(line.key, line.params)}
                      </Txt>
                    ))
                  : null}
                <Txt variant="small">{t('cdel.fail.retryHint')}</Txt>
              </View>
            ) : null}
            {failed ? (
              <View style={s.actions}>
                <Button label={t('cdel.close')} variant="secondary" onPress={runner.close} style={s.flex} />
                <Button label={t('cdel.retry')} onPress={runner.retry} style={s.flex} />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}
