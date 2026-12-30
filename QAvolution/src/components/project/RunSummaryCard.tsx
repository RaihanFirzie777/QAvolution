// src/components/project/RunSummaryCard.tsx
// Phase 13 task 72.1 (Requirement 73): Kartu_Ringkasan_Run di atas Detail Project. Menggantikan bagian ringkasan
// RunCard lama: progress bar bertumpuk (Pass, Fail, Blocked), lima angka (Pass, Fail, Blocked, Not yet, Total),
// lalu footer "x% executed" dan satu aksi (Lihat di Confluence, buka halaman run, kirim, kirim ulang, atau teks
// tanpa session) dengan urutan prioritas runFooterAction. Angka memakai progres project (projectProgress).

import React, { useState } from 'react';
import { Linking, View } from 'react-native';

import { useI18n } from '../../i18n/I18nProvider';
import { CONFLUENCE_MESSAGES } from '../../services/confluence';
import type { ProjectProgress } from '../../store/projectProgress';
import { useStore } from '../../store/StoreProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import type { ProjectRun } from '../../types/scenario';
import type { Session } from '../../types/session';
import { haptic } from '../../utils/haptics';
import { executedPercent, runFooterAction, runSegments } from '../../utils/projectSummary';
import { Button, Card, Divider, ErrorText, TextButton, Txt } from '../ui';

export type RunSummaryCardProps = {
  progress: Pick<ProjectProgress, 'pass' | 'fail' | 'blocked' | 'total' | 'notRecorded'>;
  /** Run_Terbaru (run project terbaru atau run pratinjau). */
  run: ProjectRun;
  /** Run pratinjau di memori: tanpa kirim dan tanpa operasi store. Default false. */
  isPreview?: boolean;
  /** URL SC Page project, null bila belum ada. */
  scPageUrl: string | null;
  session: Session | null;
};

/** Pesan lokal (key i18n) atau pesan dari service (diterjemahkan lewat tm). */
type Msg = { text: string; local: boolean };

const useStyles = makeStyles((c) => ({
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: c.line,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  stats: { flexDirection: 'row', paddingVertical: 4 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 32 },
}));

export default function RunSummaryCard({ progress, run, isPreview = false, scPageUrl, session }: RunSummaryCardProps) {
  const { c } = useTheme();
  const s = useStyles();
  const { t, tm } = useI18n();
  const { publishRun, retryPublish } = useStore();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Msg | null>(null);
  const pct = executedPercent(progress);
  const seg = runSegments(progress);
  const action = runFooterAction({ isPreview, status: run.confluence.status, scPageUrl, hasSession: session !== null });

  const openLink = (url: string | null | undefined) => {
    setMessage(null);
    if (!url) {
      haptic.error();
      setMessage({ text: 'hist.openLinkFailed', local: true });
      return;
    }
    Linking.openURL(url).catch(() => {
      haptic.error();
      setMessage({ text: 'hist.openLinkFailed', local: true });
    });
  };

  const send = async (kind: 'publish' | 'retry') => {
    if (!session || isPreview) return;
    setBusy(true);
    setMessage(null);
    try {
      const outcome =
        kind === 'publish' ? await publishRun(run.id, session) : await retryPublish(run.id, session);
      if (outcome.confluence.status === 'sent') haptic.success();
      else haptic.error();
      setMessage({ text: outcome.message, local: false });
    } catch {
      haptic.error();
      setMessage({ text: CONFLUENCE_MESSAGES.network, local: false });
    } finally {
      setBusy(false);
    }
  };

  let footerAction: React.ReactNode = null;
  if (action === 'openScPage') {
    footerAction = <TextButton label={t('pd.summary.viewConfluence')} onPress={() => openLink(scPageUrl)} />;
  } else if (action === 'openRun') {
    footerAction = <TextButton label={t('hist.open')} onPress={() => openLink(run.confluence.pageUrl)} />;
  } else if (action === 'noSession') {
    footerAction = <Txt variant="small">{t('hist.noSession')}</Txt>;
  } else if (action === 'send') {
    footerAction = (
      <Button size="sm" label={t('hist.send')} loading={busy} disabled={busy} onPress={() => void send('publish')} />
    );
  } else if (action === 'resend') {
    footerAction = (
      <Button size="sm" label={t('hist.resend')} loading={busy} disabled={busy} onPress={() => void send('retry')} />
    );
  }

  const stats: { key: string; value: number; color: string }[] = [
    { key: 'result.Pass', value: progress.pass, color: c.ok },
    { key: 'result.Fail', value: progress.fail, color: c.danger },
    { key: 'result.Blocked', value: progress.blocked, color: c.warn },
    { key: 'dash.statNotYet', value: progress.notRecorded, color: c.ink3 },
    { key: 'hist.total', value: progress.total, color: c.ink },
  ];

  return (
    <Card>
      <View
        style={s.track}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('pd.summary.a11y')}
        accessibilityValue={{ min: 0, max: 100, now: pct }}
      >
        <View style={{ width: `${seg.pass}%`, backgroundColor: c.ok }} />
        <View style={{ width: `${seg.fail}%`, backgroundColor: c.danger }} />
        <View style={{ width: `${seg.blocked}%`, backgroundColor: c.warn }} />
      </View>

      <View style={s.stats}>
        {stats.map((item) => (
          <View key={item.key} style={s.stat}>
            <Txt variant="h2" color={c.ink}>
              {String(item.value)}
            </Txt>
            <Txt variant="sub" color={item.color} numberOfLines={1}>
              {t(item.key)}
            </Txt>
          </View>
        ))}
      </View>

      <Divider />

      <View style={s.footer}>
        {/* Phase 13 Part 2 (Requirement 82.4): hijau saat semua TC sudah dieksekusi. */}
        <Txt variant="sub" color={pct === 100 ? c.ok : undefined}>
          {t('pd.summary.executed', { n: pct })}
        </Txt>
        {footerAction}
      </View>
      {run.confluence.lastError ? <ErrorText text={tm(run.confluence.lastError)} /> : null}
      {message ? <Txt variant="sub">{message.local ? t(message.text) : tm(message.text)}</Txt> : null}
    </Card>
  );
}
