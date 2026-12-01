// src/screens/HistoryScreen.tsx
// Global_History: all Activities of all products with an Aktif / Arsip filter
// and an archive / restore action per row (Req 9.1 - 9.6, 9.10).

import React, { useMemo, useState } from 'react';
import { FlatList, Linking, ListRenderItem, View } from 'react-native';

import ConfluenceBadge from '../components/ConfluenceBadge';
import EvidenceThumb from '../components/EvidenceThumb';
import EvidenceViewer from '../components/EvidenceViewer';
import ResultChip from '../components/ResultChip';
import {
  AppBar,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorText,
  Screen,
  SectionLabel,
  Segmented,
  Stats,
  Tag,
  TextButton,
  Txt,
} from '../components/ui';
import { PRODUCT_APPS } from '../constants/config';
import { CONFLUENCE_MESSAGES } from '../services/confluence';
import { evidenceExists } from '../services/evidenceFiles';
import { groupEvidence } from '../services/overlay/historyEvidence';
import { projectRunsNewestFirst } from '../store/scenario';
import { useStore } from '../store/StoreProvider';
import { globalHistory } from '../store/selectors';
import { useI18n } from '../i18n/I18nProvider';
import { haptic } from '../utils/haptics';
import type { Session } from '../types/session';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../types/scenario';
import type { Activity } from '../types/workspace';

export type HistoryFilter = 'aktif' | 'arsip';

type Props = {
  /** BRIAM login session; needed for the Confluence publish and resend actions. */
  session?: Session;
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

type RunCardProps = {
  run: ProjectRun;
  session?: Session;
  testCaseById: Map<string, ScenarioTestCase>;
  onOpenEvidence: (item: EvidenceItem) => void;
};

/** One confirmed Project Run: summary, Confluence badge, action and expandable test cases. */
function RunCard({ run, session, testCaseById, onOpenEvidence }: RunCardProps) {
  const { publishRun, retryPublish } = useStore();
  const { t, tm, locale } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Msg | null>(null);
  const status = run.confluence.status;

  const openPage = () => {
    const url = run.confluence.pageUrl;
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
    if (!session) return;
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
  if (status === 'sent') {
    action = <Button variant="secondary" size="sm" label={t('hist.open')} onPress={openPage} />;
  } else if (!session) {
    action = <Txt variant="small">{t('hist.noSession')}</Txt>;
  } else if (status === 'not_sent') {
    action = <Button size="sm" label={t('hist.send')} loading={busy} onPress={() => send('publish')} />;
  } else {
    action = <Button size="sm" label={t('hist.resend')} loading={busy} onPress={() => send('retry')} />;
  }

  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Tag label={productName(run.productId)} tone="brand" />
        <Txt variant="meta" style={{ flexShrink: 1, textAlign: 'right' }}>
          {formatTimestamp(run.finishedAt, locale)}
        </Txt>
      </View>
      <Txt variant="rowTitle">{run.title}</Txt>

      <Stats
        flush={false}
        items={[
          { label: t('result.Pass'), value: run.pass, tone: 'ok' },
          { label: t('result.Fail'), value: run.fail, tone: 'danger' },
          { label: t('result.Blocked'), value: run.blocked, tone: 'warn' },
          { label: t('hist.total'), value: run.total },
        ]}
      />

      <ConfluenceBadge status={status} />
      {run.confluence.lastError ? <ErrorText text={tm(run.confluence.lastError)} /> : null}

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>{action}</View>
      {message ? <Txt variant="sub">{message.local ? t(message.text) : tm(message.text)}</Txt> : null}

      <TextButton
        tone="muted"
        label={expanded ? t('hist.details.hide') : t('hist.details.show')}
        onPress={() => setExpanded((v) => !v)}
      />

      {expanded
        ? run.results.map((r, index) => {
            const tc = testCaseById.get(r.scenarioTestCaseId);
            return (
              <View key={r.scenarioTestCaseId} style={{ gap: 6 }}>
                <Divider />
                <Txt variant="rowTitle">{t('hist.tc.title', { n: index + 1 })}</Txt>
                <Txt variant="sub">{t('hist.tc.function', { name: tc?.functionName ?? '-' })}</Txt>
                <Txt variant="sub">{t('hist.tc.scenario', { name: tc?.name ?? '-' })}</Txt>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Txt variant="sub">{t('hist.tc.result')}</Txt>
                  <ResultChip readOnly result={r.result} />
                </View>
                {r.evidence.length === 0 ? (
                  <Txt variant="sub">{t('hist.tc.noEvidence')}</Txt>
                ) : (
                  (() => {
                    const groups = groupEvidence(r.evidence);
                    const row = (list: EvidenceItem[]) => (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
                        {list.map((e) => (
                          <EvidenceThumb
                            key={e.id}
                            item={e}
                            exists={evidenceExists}
                            onPress={() => onOpenEvidence(e)}
                          />
                        ))}
                      </View>
                    );
                    return (
                      <>
                        {groups.screenshots.length > 0 ? (
                          <>
                            <Txt variant="label">{t('hist.tc.screenshots')}</Txt>
                            {row(groups.screenshots)}
                          </>
                        ) : null}
                        {groups.videos.length > 0 ? (
                          <>
                            <Txt variant="label">{t('hist.tc.videos')}</Txt>
                            {row(groups.videos)}
                          </>
                        ) : null}
                      </>
                    );
                  })()
                )}
              </View>
            );
          })
        : null}
    </Card>
  );
}

export default function HistoryScreen({ session }: Props = {}) {
  const { state, archive, restore } = useStore();
  const { t, tm, locale } = useI18n();
  const [filter, setFilter] = useState<HistoryFilter>('aktif');
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);

  const items = useMemo(() => globalHistory(state, filter), [state, filter]);
  const runs = useMemo(() => projectRunsNewestFirst(state), [state]);
  const testCaseById = useMemo(
    () => new Map(state.scenarioTestCases.map((tc) => [tc.id, tc] as [string, ScenarioTestCase])),
    [state.scenarioTestCases],
  );

  // "Hasil Scenario" is not filtered by Aktif / Arsip.
  const runsHeader = (
    <View style={{ marginBottom: 8 }}>
      <SectionLabel text={t('hist.runs.title')} />
      {runs.length === 0 ? (
        <EmptyState body={t('hist.runs.empty')} />
      ) : (
        runs.map((run) => (
          <RunCard
            key={run.id}
            run={run}
            session={session}
            testCaseById={testCaseById}
            onOpenEvidence={setViewing}
          />
        ))
      )}
      <View style={{ marginTop: 8 }}>
        <SectionLabel text={t('hist.count', { n: items.length })} />
      </View>
    </View>
  );

  const renderItem: ListRenderItem<Activity> = ({ item }) => {
    const isArchived = item.archived;
    return (
      <Card style={{ marginBottom: 12, opacity: isArchived ? 0.85 : 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Tag label={productName(item.productId)} tone="brand" />
          <Txt variant="meta" style={{ flexShrink: 1, textAlign: 'right' }}>
            {formatTimestamp(item.createdAt, locale)}
          </Txt>
        </View>

        <View style={{ flexDirection: 'row' }}>
          <Tag label={tm(item.type)} />
        </View>
        <Txt variant="sub">{tm(item.description)}</Txt>

        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <TextButton
            label={isArchived ? t('hist.restore') : t('hist.archive')}
            accessibilityLabel={isArchived ? t('hist.restore.a11y') : t('hist.archive.a11y')}
            onPress={() => (isArchived ? restore(item.id) : archive(item.id))}
          />
        </View>
      </Card>
    );
  };

  return (
    <Screen>
      <AppBar title={t('hist.title')} subtitle={t('hist.subtitle')} />
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Segmented<HistoryFilter>
          accessibilityLabel={t('hist.filter.a11y')}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'aktif', label: t('hist.filter.aktif') },
            { value: 'arsip', label: t('hist.filter.arsip') },
          ]}
        />
      </View>

      <FlatList
        data={items}
        keyExtractor={(a) => a.id}
        renderItem={renderItem}
        ListHeaderComponent={runsHeader}
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<EmptyState body={t('hist.empty')} />}
      />

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}
