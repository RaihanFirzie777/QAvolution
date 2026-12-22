// Phase 10 Part 3 task 22.2: layar Lihat tiket (hanya-baca, Requirement 19.4 dan 21.5).
// Modal layar penuh (ModalFrame, BackGuard + useBackClosable). Detail dimuat dari getIssueDetail dengan ID field
// Squad, Demand, dan Working Months dari penemuan field Jira. Tanpa PAT, Jira tidak dipanggil.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Modal, View } from 'react-native';
import { AppBar, Button, Card, Content, LoadingSkeleton, Notice, Tag, Txt } from '../ui';
import AttachmentGallery from './AttachmentGallery';
import AttachmentViewer from './AttachmentViewer';
import ModalFrame from './ModalFrame';
import ReadOnlyField from './ReadOnlyField';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { useTheme } from '../../theme/ThemeProvider';
import {
  createAttachmentDownloader,
  type AttachmentCleanup,
  type AttachmentDownloadPort,
} from '../../services/attachmentDownload';
import type { ClientResult, ConfluenceError } from '../../services/confluence';
import { expoAttachmentCleanup, expoAttachmentDownloadPort } from '../../services/expoAdapters';
import type { JiraFetchFn } from '../../services/jira';
import {
  createJiraClient,
  JIRA_CLIENT_MESSAGES,
  type JiraLoadPat,
  type JiraNamedItem,
} from '../../services/jiraClient';
import { findNamedFieldId, resolveTicketConfig } from '../../utils/defectJiraDiscovery';
import { defaultTicketConfig } from '../../utils/defectTicket';
import {
  fieldOrDash,
  formatDetailDate,
  toDetailView,
  type DetailFieldIds,
  type TicketDetailView,
} from '../../utils/defectTicketDetail';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { jiraBrowseUrl, priorityTone, statusTone } from './defectTone';

export type DefectTicketDetailModalProps = {
  visible: boolean;
  issueKey: string | null;
  /** PN user login, untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  onClose: () => void;
  /** Hanya untuk tes: pengganti PAT, fetch Jira, dan daftar field. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  loadFields?: () => Promise<ClientResult<JiraNamedItem[]>>;
  /** Hanya untuk tes: pengganti port unduhan lampiran dan pembersih cache. */
  downloadPort?: AttachmentDownloadPort;
  cleanup?: AttachmentCleanup;
};

type DetailState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'noPat' }
  | { phase: 'error'; messageKey: string }
  | { phase: 'ready'; view: TicketDetailView };

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

/** Penyebab galat memuat detail menjadi kunci i18n. */
export function detailErrorKey(error: ConfluenceError, message = ''): string {
  if (message === JIRA_CLIENT_MESSAGES.patMissing) return 'defect.detail.error.patMissing';
  if (error.kind === 'network' || error.kind === 'timeout') return 'defect.detail.error.network';
  if (error.kind === 'http') {
    if (error.status === 401 || error.status === 403) return 'defect.detail.error.pat';
    if (error.status === 404) return 'defect.detail.error.notFound';
  }
  return 'defect.detail.error.generic';
}

/** ID field dari penemuan Jira. Squad tidak ditemukan tidak menggagalkan: ID yang ada dipakai, sisanya kosong. */
function fieldIdsFrom(fields: readonly JiraNamedItem[]): DetailFieldIds {
  const base = defaultTicketConfig();
  const resolved = resolveTicketConfig(fields, [], base);
  if (resolved.ok) {
    return {
      squadFieldId: resolved.config.squadFieldId,
      demandFieldId: resolved.config.demandFieldId ?? '',
      workingMonthsFieldId: resolved.config.workingMonthsFieldId ?? '',
    };
  }
  return {
    squadFieldId: '',
    demandFieldId: findNamedFieldId(fields, 'Demand Metodologi Pengembangan', base.demandFieldId ?? '') ?? '',
    workingMonthsFieldId: findNamedFieldId(fields, 'Working Months', base.workingMonthsFieldId ?? '') ?? '',
  };
}

function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

/** Teks assignee untuk label aksesibilitas: nama, dan PN bila berbeda. */
function assigneeText(v: TicketDetailView): string {
  const name = fieldOrDash(v.assigneeName);
  return v.assigneePn !== null && v.assigneePn !== v.assigneeName ? `${name} (${v.assigneePn})` : name;
}

/** Baris berdampingan yang turun jadi satu kolom pada layar sempit (tiap sel minWidth 140). */
const pairRow = { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } as const;
const pairCell = { flex: 1, minWidth: 140 } as const;

export default function DefectTicketDetailModal({
  visible,
  issueKey,
  personalNumber,
  onClose,
  loadPat,
  fetchFn,
  loadFields,
  downloadPort = expoAttachmentDownloadPort,
  cleanup = expoAttachmentCleanup,
}: DefectTicketDetailModalProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const [state, setState] = useState<DetailState>({ phase: 'idle' });
  const [retry, setRetry] = useState(0);
  const [linkError, setLinkError] = useState(false);
  const [viewer, setViewer] = useState<{ uri: string; name: string } | null>(null);

  const tokenRef = useRef(0);
  const mountedRef = useRef(true);
  const loadPatRef = useRef(loadPat);
  loadPatRef.current = loadPat;
  const fetchRef = useRef(fetchFn);
  fetchRef.current = fetchFn;
  const loadFieldsRef = useRef(loadFields);
  loadFieldsRef.current = loadFields;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadPatFn = useCallback<JiraLoadPat>(() => {
    const custom = loadPatRef.current;
    return custom ? custom() : jiraCredentials.load(personalNumber);
  }, [personalNumber]);

  // Memuat detail. Token menolak respons usang saat issueKey berubah, modal ditutup, atau "Coba lagi".
  useEffect(() => {
    const token = ++tokenRef.current;
    setLinkError(false);
    if (!visible || issueKey === null || issueKey === '') {
      setState({ phase: 'idle' });
      return;
    }
    const stale = () => token !== tokenRef.current || !mountedRef.current;
    setState({ phase: 'loading' });
    void (async () => {
      let next: DetailState;
      try {
        let pat: string | null = null;
        try {
          pat = await loadPatFn();
        } catch {
          pat = null;
        }
        if (stale()) return;
        if (pat === null || pat.trim() === '') {
          setState({ phase: 'noPat' });
          return;
        }
        const client = createJiraClient(loadPatFn, (url, init) => (fetchRef.current ?? globalFetch)(url, init));
        const fields = await (loadFieldsRef.current ? loadFieldsRef.current() : client.listFields());
        if (stale()) return;
        if (!fields.ok) {
          next = { phase: 'error', messageKey: detailErrorKey(fields.error, fields.message) };
        } else {
          const ids = fieldIdsFrom(fields.value);
          const extraFieldIds = [ids.squadFieldId, ids.demandFieldId, ids.workingMonthsFieldId].filter((id) => id !== '');
          const detail = await client.getIssueDetail({ key: issueKey, extraFieldIds });
          if (stale()) return;
          next = detail.ok
            ? { phase: 'ready', view: toDetailView(detail.value, ids) }
            : { phase: 'error', messageKey: detailErrorKey(detail.error, detail.message) };
        }
      } catch {
        if (stale()) return;
        next = { phase: 'error', messageKey: 'defect.detail.error.generic' };
      }
      setState(next);
    })();
    return () => {
      tokenRef.current += 1;
    };
  }, [visible, issueKey, retry, loadPatFn]);

  const downloader = useMemo(() => createAttachmentDownloader(loadPatFn, downloadPort), [loadPatFn, downloadPort]);

  // Saat modal ditutup atau tiket berganti: tutup penampil dan bersihkan cache lampiran (Requirement 29.5).
  const cleanupRef = useRef(cleanup);
  cleanupRef.current = cleanup;
  useEffect(() => {
    if (!visible || issueKey === null || issueKey === '') return undefined;
    return () => {
      setViewer(null);
      void Promise.resolve(cleanupRef.current([])).catch(() => undefined);
    };
  }, [visible, issueKey]);

  const openJira = (key: string) => {
    setLinkError(false);
    Linking.openURL(jiraBrowseUrl(key)).catch(() => {
      if (mountedRef.current) setLinkError(true);
    });
  };

  const view = state.phase === 'ready' ? state.view : null;
  const displayKey = view?.key || issueKey || '';

  const body = useMemo(() => {
    if (state.phase === 'loading' || state.phase === 'idle') return <LoadingSkeleton label={t('defect.detail.loading')} />;
    if (state.phase === 'noPat') return <Notice tone="warn" icon="alert-circle-outline" text={t('defect.detail.error.patMissing')} />;
    if (state.phase === 'error') {
      return (
        <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
          <Notice tone="danger" icon="alert-circle-outline" text={t(state.messageKey)} />
          <Button label={t('defect.detail.retry')} variant="secondary" size="sm" onPress={() => setRetry((n) => n + 1)} />
        </View>
      );
    }
    const v = state.view;
    return (
      <View style={{ gap: 12 }}>
        <ReadOnlyField label={t('defect.detail.titleField')} value={v.title} />
        <View style={pairRow}>
          <View style={pairCell}>
            <ReadOnlyField label={t('defect.detail.status')} value={v.status}>
              <Tag label={fieldOrDash(v.status)} tone={statusTone(v.status)} />
            </ReadOnlyField>
          </View>
          <View style={pairCell}>
            <ReadOnlyField label={t('defect.detail.priority')} value={v.priority}>
              <Tag label={fieldOrDash(v.priority)} tone={priorityTone(v.priority)} />
            </ReadOnlyField>
          </View>
        </View>
        <ReadOnlyField label={t('defect.detail.squad')} value={v.squad} />
        <ReadOnlyField label={t('defect.detail.demand')} value={v.demand} />
        <ReadOnlyField label={t('defect.detail.workingMonths')} value={v.workingMonths} />
        <View style={pairRow}>
          <View style={pairCell}>
            <ReadOnlyField label={t('defect.detail.assignee')} value={assigneeText(v)}>
              <View style={{ gap: 2, flexShrink: 1 }}>
                <Txt selectable color={c.ink}>
                  {fieldOrDash(v.assigneeName)}
                </Txt>
                {v.assigneePn !== null && v.assigneePn !== v.assigneeName ? (
                  <Txt variant="small" selectable>
                    {v.assigneePn}
                  </Txt>
                ) : null}
              </View>
            </ReadOnlyField>
          </View>
          <View style={pairCell}>
            <ReadOnlyField label={t('defect.detail.reporter')} value={v.reporter} />
          </View>
        </View>
        <View style={pairRow}>
          <View style={pairCell}>
            <ReadOnlyField label={t('defect.detail.created')} value={formatDetailDate(v.created)} />
          </View>
          <View style={pairCell}>
            <ReadOnlyField label={t('defect.detail.updated')} value={formatDetailDate(v.updated)} />
          </View>
        </View>
        <ReadOnlyField label={t('defect.detail.description')} value={v.description} multiline />
        <ReadOnlyField label={t('defect.detail.attachments')} value={String(v.attachmentItems.length)} interactive>
          <View style={{ flex: 1 }}>
            <AttachmentGallery
              attachments={v.attachmentItems}
              downloader={downloader}
              onOpen={(uri, name) => setViewer({ uri, name })}
            />
          </View>
        </ReadOnlyField>
      </View>
    );
  }, [state, t, downloader, c.ink]);

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {visible ? <BackGuard onBack={onClose} /> : null}
      <ModalFrame>
        <AppBar title={t('defect.detail.title')} onBack={onClose} backLabel={t('defect.wiz.shell.back')} />
        {visible ? (
          <Content>
            <Card style={{ gap: 14 }}>
              {displayKey !== '' ? (
                <Txt variant="mono" style={{ fontWeight: '600' }}>
                  {displayKey}
                </Txt>
              ) : null}
              {displayKey !== '' ? (
                <Button
                  label={t('defect.detail.viewJira')}
                  icon="open-outline"
                  variant="secondary"
                  onPress={() => openJira(displayKey)}
                />
              ) : null}
              {linkError ? <Notice tone="danger" text={t('defect.detail.openFailed')} /> : null}
              {body}
            </Card>
          </Content>
        ) : null}
      </ModalFrame>
      <AttachmentViewer
        visible={visible && viewer !== null}
        uri={viewer?.uri ?? null}
        name={viewer?.name ?? ''}
        onClose={() => setViewer(null)}
      />
    </Modal>
  );
}
