// src/screens/ScPreviewScreen.tsx
// Phase 12 task 40.2 dan 41.5 (Requirement 32.3 sampai 32.9, 33.1 sampai 33.5, 33.9 sampai 33.11, 33.13):
// Layar_Preview, sub-layar penuh dari Detail Project. Versi_Lokal (localScDocument) tampil lebih dulu. Project
// ber-SC_Page mendapat pilihan "Lokal" dan "Versi Confluence" (previewModesOf); Versi_Confluence dibaca lewat
// loadScPagePreview dan gambarnya diunduh per baris Capture_Device yang dibuka. Gambar dibuka di EvidenceViewer.
// Back: viewer didaftarkan ke OverlayStack hanya saat terbuka, sesudah entri previewOpen milik Detail Project,
// sehingga back sistem menutup viewer lebih dulu dan back berikutnya menutup layar ini.
// Saat unmount, cleanup() fetcher menghapus cache/sc-preview/<pageId>/. Pesan lewat Notice, tanpa dialog sistem.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import EvidenceViewer from '../components/EvidenceViewer';
import ScDocumentView, { type ScOpenImageItem } from '../components/ScDocumentView';
import { AppBar, Button, Content, EmptyState, LoadingSkeleton, Notice, Screen, Segmented, Txt } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import type { ConfluenceAttachmentFetcher } from '../services/confluenceAttachments';
import { useStore, type ScPagePreviewFailReason } from '../store/StoreProvider';
import type { EvidenceItem } from '../types/scenario';
import type { Session } from '../types/session';
import { previewModesOf, type ScCaptureItem, type ScDocument, type ScPreviewMode } from '../utils/scDocument';

export type ScPreviewScreenProps = {
  projectId: string;
  /** Session BRIAM; PN cadangan Sampul Versi_Lokal dan sesi untuk membaca Versi_Confluence. */
  session: Session | null;
  onClose: () => void;
};

/** Keadaan Versi_Confluence. `message` adalah kunci i18n dari loadScPagePreview. */
type RemoteState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; doc: ScDocument }
  | { status: 'error'; reason: ScPagePreviewFailReason; message: string };

/** Item sementara EvidenceViewer dari item capture gambar (nama berkas unik di satu ScDocument). */
function viewerItemOf(item: ScOpenImageItem, capturedAt: string): EvidenceItem | null {
  const uri = (item.localUri ?? '').trim();
  if (item.kind !== 'image' || uri === '') return null;
  return { id: item.filename, testCaseId: '', type: 'image', uri, device: item.device, capturedAt };
}

export default function ScPreviewScreen({ projectId, session, onClose }: ScPreviewScreenProps) {
  const { state, localScDocument, loadScPagePreview } = useStore();
  const { t } = useI18n();
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);
  const [mode, setMode] = useState<ScPreviewMode>('local');
  const [remote, setRemote] = useState<RemoteState>({ status: 'idle' });

  const viewerOpen = viewing !== null;
  const closeViewer = useCallback(() => setViewing(null), []);
  // Back sistem menutup EvidenceViewer lebih dulu (Requirement 32.8).
  useBackClosable(viewerOpen, closeViewer);

  // Fetcher Versi_Confluence aktif; semua fetcher project ini memakai folder Cache_Preview yang sama.
  const fetcherRef = useRef<ConfluenceAttachmentFetcher | null>(null);
  const mountedRef = useRef(true);
  const requestRef = useRef(0);

  // Requirement 33.13: Cache_Preview dihapus saat Layar_Preview ditutup.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestRef.current++;
      const fetcher = fetcherRef.current;
      fetcherRef.current = null;
      if (fetcher) void fetcher.cleanup();
    };
  }, []);

  const project = useMemo(() => state.projects.find((p) => p.id === projectId), [state, projectId]);
  const modes = useMemo<ScPreviewMode[]>(() => (project ? previewModesOf(project) : ['local']), [project]);
  const hasConfluence = modes.includes('confluence');

  const sessionPn = session?.personalNumber ?? null;
  // state ikut sebagai dependensi agar Versi_Lokal mengikuti perubahan data project.
  const doc = useMemo(
    () => localScDocument(projectId, sessionPn),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, localScDocument, projectId, sessionPn],
  );

  const loadRemote = useCallback(async () => {
    const request = ++requestRef.current;
    if (!session) {
      // Tanpa sesi tidak ada PAT yang bisa dibaca: tanpa request (Requirement 33.10).
      setRemote({ status: 'error', reason: 'pat', message: 'scp.noPat.body' });
      return;
    }
    setRemote({ status: 'loading' });
    const res = await loadScPagePreview(projectId, session);
    if (!mountedRef.current || request !== requestRef.current) {
      // Layar sudah ditutup atau ada muat ulang yang lebih baru: buang hasil ini beserta cache-nya.
      if (res.ok && !mountedRef.current) void res.fetcher.cleanup();
      return;
    }
    if (res.ok) {
      fetcherRef.current = res.fetcher;
      setRemote({ status: 'ready', doc: res.doc });
    } else {
      setRemote({ status: 'error', reason: res.reason, message: res.message });
    }
  }, [loadScPagePreview, projectId, session]);

  const selectMode = (next: ScPreviewMode) => {
    setMode(next);
    if (next === 'confluence' && (remote.status === 'idle' || remote.status === 'error')) void loadRemote();
  };
  const backToLocal = () => setMode('local');
  const retry = () => void loadRemote();

  // Gambar Versi_Confluence diunduh lewat fetcher saat baris Capture_Device dibuka (Requirement 33.5, 33.9).
  const loadImage = useCallback(async (item: ScCaptureItem): Promise<string | null> => {
    const fetcher = fetcherRef.current;
    if (!fetcher || item.kind !== 'image') return null;
    const res = await fetcher.fetch(item.filename);
    return res.ok ? res.uri : null;
  }, []);

  const showRemote = hasConfluence && mode === 'confluence';
  const shownDoc = showRemote ? (remote.status === 'ready' ? remote.doc : null) : doc;

  const openImage = (item: ScOpenImageItem) => {
    const next = viewerItemOf(item, shownDoc?.meta.exportedAt ?? '');
    if (next) setViewing(next);
  };

  const modeOptions = modes.map((m) => ({ value: m, label: t(m === 'local' ? 'scp.mode.local' : 'scp.mode.confluence') }));

  return (
    <Screen>
      <AppBar
        title={t('scp.title')}
        subtitle={shownDoc?.meta.title ?? doc?.meta.title}
        onBack={onClose} backLabel={t('scp.back.a11y')}
      />
      <Content>
        {hasConfluence ? (
          <Segmented options={modeOptions} value={mode} onChange={selectMode} accessibilityLabel={t('scp.mode.a11y')} />
        ) : null}

        {showRemote ? (
          <RemoteBody
            remote={remote}
            onRetry={retry}
            onBackToLocal={backToLocal}
            onOpenImage={openImage}
            loadImage={loadImage}
          />
        ) : doc ? (
          <ScDocumentView doc={doc} onOpenImage={openImage} />
        ) : (
          <EmptyState body={t('ws.tc.none')} action={<Button variant="secondary" label={t('scp.back')} onPress={onClose} />} />
        )}

        {shownDoc ? (
          <Button
            variant="secondary"
            icon="chevron-back"
            label={t('scp.back')}
            accessibilityLabel={t('scp.back.a11y')}
            onPress={onClose}
          />
        ) : null}
      </Content>

      <EvidenceViewer item={viewing} onClose={closeViewer} />
    </Screen>
  );
}

/* ================= Versi_Confluence ================= */

type RemoteBodyProps = {
  remote: RemoteState;
  onRetry: () => void;
  onBackToLocal: () => void;
  onOpenImage: (item: ScOpenImageItem) => void;
  loadImage: (item: ScCaptureItem) => Promise<string | null>;
};

function RemoteBody({ remote, onRetry, onBackToLocal, onOpenImage, loadImage }: RemoteBodyProps) {
  const { t } = useI18n();

  // Requirement 33.4: indikator memuat selama body SC_Page dibaca.
  if (remote.status === 'idle' || remote.status === 'loading') return <LoadingSkeleton label={t('scp.loading')} />;

  if (remote.status === 'ready') {
    return <ScDocumentView key="confluence" doc={remote.doc} onOpenImage={onOpenImage} loadImage={loadImage} />;
  }

  // Requirement 33.10: PAT belum tersimpan atau ditolak mengarah ke Profile. 33.11: galat baca atau bukan SC Page.
  const isPat = remote.reason === 'pat';
  const titleKey = !isPat ? 'scp.error.title' : remote.message === 'scp.noPat.body' ? 'scp.noPat.title' : 'scp.pat.title';
  return (
    <View style={s.error}>
      <Txt variant="rowTitle" accessibilityRole="header">
        {t(titleKey)}
      </Txt>
      {isPat ? (
        <Notice tone="warn" icon="key-outline" text={t(remote.message)} />
      ) : (
        <Notice tone="danger" icon="alert-circle-outline" text={t(remote.message)} />
      )}
      <Button icon="refresh" label={t('scp.retry')} onPress={onRetry} />
      <Button variant="secondary" label={t('scp.backToLocal')} onPress={onBackToLocal} />
    </View>
  );
}

const s = StyleSheet.create({
  error: { gap: 10 },
});
