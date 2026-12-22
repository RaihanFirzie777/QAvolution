// src/components/RunCard.tsx
// Phase 7 task 5.2: one confirmed Project Run inside Scenario_Results_Section (Req 2, 3, 4).
// The header, counts, and Confluence actions keep the Phase 4 behavior that used to live
// in HistoryScreen. Test cases are listed as TcDropdown rows in run.results order.
// At most one row is open at a time (Phase 10 Requirement 53, replaces Req 4.10). All rows start closed (Req 4.7).

import React, { useState } from 'react';
import { Linking, View } from 'react-native';

import { PRODUCT_APPS } from '../constants/config';
import { useI18n } from '../i18n/I18nProvider';
import { CONFLUENCE_MESSAGES } from '../services/confluence';
import type { ProjectProgress } from '../store/projectProgress';
import { useStore } from '../store/StoreProvider';
import { toggleOpenId } from '../utils/accordion';
import { haptic } from '../utils/haptics';
import type { TcSyncMarker } from '../utils/sharedSyncView';
import type { Session } from '../types/session';
import type { EvidenceItem, ProjectRun, RunResult, ScenarioTestCase } from '../types/scenario';
import ConfluenceBadge from './ConfluenceBadge';
import TcDropdown from './TcDropdown';
import { Button, Card, ErrorText, Stats, Tag, Txt } from './ui';

type Props = {
  run: ProjectRun;
  /** BRIAM login session; null when unavailable. Needed for publish and resend. */
  session: Session | null;
  testCaseById: Map<string, ScenarioTestCase>;
  onOpenEvidence: (item: EvidenceItem) => void;
  /** Sembunyikan label "Confluence · Not sent" (Phase 9 Requirement 35). Tombol kirim tetap ada. */
  hideNotSentBadge?: boolean;
  /** URL SC Page project (Phase 9 Requirement 45). Bila ada, tombol kirim diganti tombol "Lihat page SC di Confluence". */
  scPageUrl?: string | null;
  /**
   * Progres project dari projectProgress (Phase 9 Requirement 55). Bila ada, angka Pass, Fail,
   * Blocked, dan Total memakai ini, bukan angka run, agar sama dengan header project.
   */
  progress?: Pick<ProjectProgress, 'pass' | 'fail' | 'blocked' | 'total' | 'notRecorded'> | null;
  /**
   * Tampilkan stat belum dinilai di ringkasan bawah (Phase 9 Requirement 89.2). Hanya Detail project yang
   * mengaktifkannya; Workspace tetap memakai isi Run_Card lama (Requirement 3.11). Memakai progress.notRecorded.
   */
  showNotYet?: boolean;
  /** Tampilkan baris status Confluence (Sent atau Not sent) di bawah ringkasan. Default true. Detail project mengirim false (Requirement 89.4). */
  showConfluenceStatus?: boolean;
  /** Tampilkan header kartu (tag produk, tanggal dan jam, judul). Default true. Detail project mengirim false (Requirement 89.5). */
  showHeader?: boolean;
  /** Status tersimpan satu TC (draft lalu run), dari savedResultOf. Bila ada, dipakai untuk baris TC. */
  resultOf?: (testCaseId: string) => RunResult | null;
  /** Evidence tersimpan satu TC, dari savedEvidenceOf. Bila ada, dipakai untuk baris TC. */
  evidenceOf?: (testCaseId: string) => EvidenceItem[];
  /** Key issue Test Jira satu TC (jiraTestLabel). Bila ada, baris Jira Test tampil di detail TC. */
  jiraTestKeyOf?: (testCaseId: string) => string | null;
  /** Penanda sinkronisasi satu TC (project bersama). Bila ada, tag tampil di baris TC. */
  syncMarkersOf?: (testCaseId: string) => TcSyncMarker[];
  /** Run pratinjau di memori (project belum punya run). Tanpa tombol kirim dan tanpa operasi store. Default false. */
  isPreview?: boolean;
};

/** Product name for an id; falls back to the raw id if the product is unknown. */
function productName(productId: string): string {
  return PRODUCT_APPS.find((p) => p.id === productId)?.name ?? productId;
}

/** Localized date + time; returns the raw value if it is not a valid date. */
function formatTimestamp(iso: string, locale: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale);
}

/** Pesan lokal (key i18n) atau pesan dari service (diterjemahkan lewat tm). */
type Msg = { text: string; local: boolean };

/** One confirmed Project Run: header, counts, Confluence badge and actions, and test case rows. */
export default function RunCard({
  run,
  session,
  testCaseById,
  onOpenEvidence,
  hideNotSentBadge = false,
  scPageUrl = null,
  progress = null,
  showNotYet = false,
  showConfluenceStatus = true,
  showHeader = true,
  resultOf,
  evidenceOf,
  jiraTestKeyOf,
  syncMarkersOf,
  isPreview = false,
}: Props) {
  // Angka header: progres project bila ada (sama dengan header project), bila tidak angka run.
  const counts = progress ?? { pass: run.pass, fail: run.fail, blocked: run.blocked, total: run.total };
  const { publishRun, retryPublish } = useStore();
  const { t, tm, locale } = useI18n();
  // Paling banyak satu TC terbuka (Requirement 53).
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Msg | null>(null);
  const status = run.confluence.status;

  const toggle = (id: string) => {
    setOpenId((prev) => toggleOpenId(prev, id));
  };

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

  let action: React.ReactNode;
  if (isPreview) {
    action = scPageUrl ? (
      <Button
        variant="secondary"
        size="sm"
        icon="open-outline"
        label={t('hist.scPage.open')}
        onPress={() => openLink(scPageUrl)}
      />
    ) : null;
  } else if (status === 'sent') {
    action = (
      <Button variant="secondary" size="sm" label={t('hist.open')} onPress={() => openLink(run.confluence.pageUrl)} />
    );
  } else if (scPageUrl) {
    action = (
      <Button
        variant="secondary"
        size="sm"
        icon="open-outline"
        label={t('hist.scPage.open')}
        onPress={() => openLink(scPageUrl)}
      />
    );
  } else if (!session) {
    action = <Txt variant="small">{t('hist.noSession')}</Txt>;
  } else if (status === 'not_sent') {
    action = (
      <Button size="sm" label={t('hist.send')} loading={busy} disabled={busy} onPress={() => send('publish')} />
    );
  } else {
    action = (
      <Button size="sm" label={t('hist.resend')} loading={busy} disabled={busy} onPress={() => send('retry')} />
    );
  }

  return (
    <Card style={showHeader ? { marginBottom: 12 } : { marginBottom: 12, paddingTop: 4 }}>
      {showHeader ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Tag label={productName(run.productId)} tone="brand" />
            <Txt variant="meta" style={{ flexShrink: 1, textAlign: 'right' }}>
              {formatTimestamp(run.finishedAt, locale)}
            </Txt>
          </View>
          <Txt variant="rowTitle">{run.title}</Txt>
        </>
      ) : null}

      <Stats
        flush={false}
        items={[
          { label: t('result.Pass'), value: counts.pass, tone: 'ok' },
          { label: t('result.Fail'), value: counts.fail, tone: 'danger' },
          { label: t('result.Blocked'), value: counts.blocked, tone: 'warn' },
          ...(showNotYet && progress ? [{ label: t('dash.statNotYet'), value: progress.notRecorded }] : []),
          { label: t('hist.total'), value: counts.total },
        ]}
      />

      {showConfluenceStatus && !(hideNotSentBadge && status === 'not_sent') ? (
        <ConfluenceBadge status={status} />
      ) : null}
      {run.confluence.lastError ? <ErrorText text={tm(run.confluence.lastError)} /> : null}

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>{action}</View>
      {message ? <Txt variant="sub">{message.local ? t(message.text) : tm(message.text)}</Txt> : null}

      <View style={{ marginTop: 2 }}>
        {run.results.map((r, index) => (
          <TcDropdown
            key={r.scenarioTestCaseId}
            index={index}
            testCase={testCaseById.get(r.scenarioTestCaseId)}
            result={resultOf ? resultOf(r.scenarioTestCaseId) : r.result}
            evidence={evidenceOf ? evidenceOf(r.scenarioTestCaseId) : r.evidence}
            expanded={openId === r.scenarioTestCaseId}
            onToggle={() => toggle(r.scenarioTestCaseId)}
            onOpenEvidence={onOpenEvidence}
            jiraTestKey={jiraTestKeyOf ? jiraTestKeyOf(r.scenarioTestCaseId) : null}
            syncMarkers={syncMarkersOf ? syncMarkersOf(r.scenarioTestCaseId) : undefined}
          />
        ))}
      </View>
    </Card>
  );
}
