// src/screens/ScExportScreen.tsx
// Phase 12 task 43.1 (Requirement 34.2 sampai 34.9): kerangka Layar_Export, dibuka dari item FAB Workspace
// "Export PDF" sebagai sub-layar Workspace (lihat WorkspaceScreen, state exportOpen). Back sistem ditangani entri
// useBackClosable(exportOpen, closeExport) di WorkspaceScreen; tombol back AppBar memanggil onClose.
//
// Dua mode: Mode_Project (bawaan) menampilkan project dengan minimal satu test case (exportableProjects) dengan tanda
// "SC Page"; Mode_Link menampilkan kolom link SC_Page dengan tombol Tempel. Link divalidasi dengan
// parseConfluenceFolderUrl dan CONFLUENCE_ALLOWED_HOST_SUFFIXES sebelum request apa pun; link tidak valid hanya
// menampilkan pesan.
//
// Phase 12 task 44.9 (Requirement 38, 40.1): Mode_Project tersambung ke exportScPdfFromProject. State lewat
// reduceExport (applyExportOutcome), teks langkah dari onStep, tombol Export nonaktif selama isBusy, kartu hasil
// (nama berkas, sumber, alasan cadangan), tombol Simpan (hanya Android, SAF) dan Buka (intent VIEW). Pesan lewat
// snackbar dan Notice. Cache_Export dibersihkan saat unmount dan sebelum export baru.
//
// Phase 12 task 46.1 (Requirement 37): Mode_Link tersambung ke exportScPdfFromLink sesudah validasi link. State
// mulai dari `resolving`; onStep `confluence` atau `building` menjadi event `resolved`, dan hasil service diterapkan
// lewat applyExportOutcome (reason cadangan dari service). PAT kosong atau ditolak tampil sebagai Notice yang
// mengarah ke Profile; galat yang dapat diulang punya tombol "Coba lagi".
//
// Phase 12 Enhancement task 48.1 (Requirement 41, 42): satu State_Tab per tab (`tabs: ExportTabs`), tampilan dari
// `active = tabs[mode]`. Langkah disimpan bersama tab asalnya, event dan hasil hanya diterapkan ke tab yang
// menjalankan export, dan berkas sementara tab itu saja yang dihapus sebelum export (`clearExportCache(port, tab)`).
// Unmount tetap menghapus seluruh Cache_Export. Tombol Export memakai exportButtonEnabled: nonaktif saat tab aktif
// `done` atau ada tab sibuk; memilih project lain atau mengubah link mengembalikan tab itu ke `idle`.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { getStringAsync } from 'expo-clipboard';

import { useSnackbar } from '../components/SnackbarProvider';
import {
  AppBar,
  Button,
  Card,
  Content,
  EmptyState,
  Field,
  Input,
  ListGroup,
  Notice,
  Row,
  Screen,
  Segmented,
  Tag,
  Txt,
} from '../components/ui';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../constants/config';
import { useI18n } from '../i18n/I18nProvider';
import { expoPdfPort } from '../services/pdfAdapters';
import { SCX_ERROR_PAT, clearExportCache, type ExportStep } from '../services/scPdfExport';
import { projectsNewestFirst } from '../store/deletion';
import { scenarioTestCasesForProject } from '../store/scenario';
import { useStore } from '../store/StoreProvider';
import { useTheme } from '../theme/ThemeProvider';
import type { Session } from '../types/session';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import { haptic } from '../utils/haptics';
import {
  INITIAL_EXPORT_TABS,
  anyBusy,
  applyExportOutcomeTab,
  exportButtonEnabled,
  exportableProjects,
  isBusy,
  reasonMessageKey,
  reduceExportTabs,
  resetTabOnSourceChange,
  type ExportSource,
  type ExportState,
  type ExportTab,
  type ExportTabs,
  type FallbackReason,
} from '../utils/scExportState';

export type ScExportScreenProps = {
  /** Menutup layar dan kembali ke Workspace. */
  onClose: () => void;
  /** Sesi BRIAM dari WorkspaceScreen (PN cadangan dan deps Confluence untuk export). */
  session: Session;
};

type ExportMode = 'project' | 'link';

/** Pesan parseConfluenceFolderUrl ke kunci i18n Layar_Export. Pesan lain menjadi scx.link.invalid. */
const LINK_ERROR_KEY: Record<string, string> = {
  [FOLDER_URL_MESSAGES.blank]: 'scx.link.blank',
  [FOLDER_URL_MESSAGES.notHttps]: 'scx.link.notHttps',
  [FOLDER_URL_MESSAGES.credentialsInUrl]: 'scx.link.credentials',
  [FOLDER_URL_MESSAGES.hostNotAllowed]: 'scx.link.hostNotAllowed',
  [FOLDER_URL_MESSAGES.unrecognized]: 'scx.link.invalid',
};

/** Teks langkah export (Requirement 38.1). */
const STEP_KEY: Record<ExportStep, string> = {
  resolving: 'scx.step.resolving',
  confluence: 'scx.step.confluence',
  building: 'scx.step.building',
};

/** Label sumber PDF (Requirement 38.2). */
const SOURCE_KEY: Record<ExportSource, string> = {
  confluence: 'scx.source.confluence',
  local: 'scx.source.local',
};

/** Kunci pesan galat link, atau null bila link dikenali dan host diizinkan. Tanpa request. */
function linkErrorKey(raw: string): string | null {
  const parsed = parseConfluenceFolderUrl(raw.trim(), CONFLUENCE_ALLOWED_HOST_SUFFIXES);
  if (parsed.ok) return null;
  return LINK_ERROR_KEY[parsed.message] ?? 'scx.link.invalid';
}

/** Langkah dari fase sibuk, dipakai sebelum onStep pertama tiba. */
function stepOfPhase(state: ExportState): ExportStep | null {
  return state.phase === 'resolving' || state.phase === 'confluence' || state.phase === 'building'
    ? state.phase
    : null;
}

export default function ScExportScreen({ onClose, session }: ScExportScreenProps) {
  const { state, exportScPdfFromProject, exportScPdfFromLink } = useStore();
  const { t } = useI18n();
  const { c } = useTheme();
  const snackbar = useSnackbar();

  const [mode, setMode] = useState<ExportMode>('project');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [tabs, setTabs] = useState<ExportTabs>(INITIAL_EXPORT_TABS);
  // Langkah terakhir dari onStep beserta tab asalnya; teks langkah hanya tampil di tab itu.
  const [step, setStep] = useState<{ tab: ExportTab; step: ExportStep } | null>(null);
  const [fileBusy, setFileBusy] = useState(false);

  const mountedRef = useRef(true);
  const runningRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Layar_Export ditutup: hapus Cache_Export (Requirement 40.1).
      void clearExportCache(expoPdfPort);
    };
  }, []);

  const projects = useMemo(
    () => exportableProjects(projectsNewestFirst(state), (id) => scenarioTestCasesForProject(state, id).length),
    [state],
  );
  // Project terpilih yang hilang dari daftar (dihapus atau tanpa TC lagi) tidak dianggap terpilih.
  const selected = projects.find((p) => p.id === selectedId) ?? null;

  // State_Tab tab yang sedang tampil; semua cabang tampilan memakai `active` (Requirement 42.2).
  const active = tabs[mode];
  // Ada tab sibuk: export baru dan Coba lagi ditahan (Requirement 41.2).
  const busy = anyBusy(tabs);
  const activeBusy = isBusy(active);
  const currentStep = activeBusy ? (step !== null && step.tab === mode ? step.step : stepOfPhase(active)) : null;
  const stepText = currentStep !== null ? t(STEP_KEY[currentStep]) : undefined;

  /** Link diketik atau ditempel: galat link dihapus dan State_Tab Tab_Link kembali ke idle (Requirement 41.5). */
  function changeLink(value: string) {
    setLink(value);
    setLinkError(null);
    setTabs((s) => resetTabOnSourceChange(s, 'link'));
  }

  async function handlePaste() {
    let text = '';
    try {
      text = await getStringAsync();
    } catch {
      text = '';
    }
    if (!mountedRef.current) return;
    if (text.trim() === '') {
      snackbar.show(t('scx.paste.empty'));
      return;
    }
    changeLink(text.trim());
  }

  async function runProjectExport(projectId: string, hasScPage: boolean) {
    if (runningRef.current) return;
    runningRef.current = true;
    setStep(null);
    setTabs((s) => reduceExportTabs(s, 'project', { type: 'start', mode: 'project', hasScPage }));
    try {
      // Export baru: hapus berkas sementara Tab_Project saja; hasil Tab_Link tetap (Requirement 42.4).
      await clearExportCache(expoPdfPort, 'project');
      const outcome = await exportScPdfFromProject(projectId, session, (s) => {
        if (mountedRef.current) setStep({ tab: 'project', step: s });
      });
      if (!mountedRef.current) {
        // Layar sudah ditutup selama export: berkas hasil tidak dipakai lagi.
        await clearExportCache(expoPdfPort);
        return;
      }
      setTabs((s) => applyExportOutcomeTab(s, 'project', outcome));
      if (!outcome.ok) haptic.error();
    } finally {
      runningRef.current = false;
      if (mountedRef.current) setStep(null);
    }
  }

  /** Export Mode_Link untuk link yang sudah lolos linkErrorKey (Requirement 37). */
  async function runLinkExport(url: string) {
    if (runningRef.current) return;
    runningRef.current = true;
    setStep(null);
    setTabs((s) => reduceExportTabs(s, 'link', { type: 'start', mode: 'link', hasScPage: false }));
    try {
      // Export baru: hapus berkas sementara Tab_Link saja; hasil Tab_Project tetap (Requirement 42.4).
      await clearExportCache(expoPdfPort, 'link');
      const outcome = await exportScPdfFromLink(url, session, (s) => {
        if (!mountedRef.current) return;
        setStep({ tab: 'link', step: s });
        // Link sudah terbaca: resolving -> confluence. Reason cadangan datang dari hasil service.
        if (s !== 'resolving') setTabs((st) => reduceExportTabs(st, 'link', { type: 'resolved' }));
      });
      if (!mountedRef.current) {
        // Layar sudah ditutup selama export: berkas hasil tidak dipakai lagi.
        await clearExportCache(expoPdfPort);
        return;
      }
      setTabs((s) => applyExportOutcomeTab(s, 'link', outcome));
      if (!outcome.ok) haptic.error();
    } finally {
      runningRef.current = false;
      if (mountedRef.current) setStep(null);
    }
  }

  function handleExport() {
    if (busy || runningRef.current) return;
    if (mode === 'project') {
      if (selected === null) {
        snackbar.show(t('scx.export.pickProject'));
        return;
      }
      void runProjectExport(selected.id, selected.hasScPage);
      return;
    }
    // Validasi link sebelum request apa pun (Requirement 34.8).
    const errorKey = linkErrorKey(link);
    if (errorKey !== null) {
      haptic.error();
      setLinkError(errorKey);
      return;
    }
    void runLinkExport(link.trim());
  }

  async function handleSave(uri: string, fileName: string) {
    if (fileBusy) return;
    setFileBusy(true);
    const result = await expoPdfPort.saveViaSaf(uri, fileName).catch(() => 'failed' as const);
    if (!mountedRef.current) return;
    setFileBusy(false);
    if (result === 'saved') {
      haptic.success();
      snackbar.show(t('scx.save.done'));
    } else if (result === 'failed') {
      haptic.error();
      snackbar.show(t('scx.save.failed'));
    }
    // 'cancelled': pemilih folder dibatalkan, hasil tetap tampil tanpa pesan (Requirement 38.6).
  }

  async function handleOpen(uri: string) {
    if (fileBusy) return;
    setFileBusy(true);
    const opened = await expoPdfPort.openPdf(uri).catch(() => false);
    if (!mountedRef.current) return;
    setFileBusy(false);
    if (!opened) {
      haptic.error();
      snackbar.show(t('scx.open.failed'));
    }
  }

  function reasonText(reason: FallbackReason): string {
    return t(reasonMessageKey(reason), { status: reason.status ?? '-' });
  }

  // Requirement 41.1 sampai 41.3: nonaktif saat tab aktif done atau ada tab sibuk; aktif bila sumber tab aktif terisi.
  const exportEnabled = exportButtonEnabled({
    tabs,
    mode,
    sourceReady: mode === 'project' ? selected !== null : link.trim() !== '',
  });

  return (
    <Screen>
      <AppBar title={t('scx.title')} onBack={onClose} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <Content style={{ flex: 1 }}>
          <Txt variant="sub">{t('scx.intro')}</Txt>
          <Segmented<ExportMode>
            accessibilityLabel={t('scx.mode.a11y')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'project', label: t('scx.mode.project') },
              { value: 'link', label: t('scx.mode.link') },
            ]}
          />

          {mode === 'project' ? (
            projects.length === 0 ? (
              <EmptyState title={t('scx.project.empty')} body={t('scx.project.emptyBody')} />
            ) : (
              <View style={{ gap: 8 }}>
                <Txt variant="label">{t('scx.project.label')}</Txt>
                <Txt variant="small">{t('scx.project.hint')}</Txt>
                <ListGroup>
                  {projects.map((p) => {
                    const on = p.id === selected?.id;
                    return (
                      <Row
                        key={p.id}
                        title={p.title}
                        subtitle={t('scx.project.tcCount', { n: p.tcCount })}
                        selected={on}
                        onPress={() => {
                          // Project lain dipilih: State_Tab Tab_Project kembali ke idle (Requirement 41.4).
                          if (p.id !== selectedId) {
                            setSelectedId(p.id);
                            setTabs((s) => resetTabOnSourceChange(s, 'project'));
                          }
                        }}
                        accessibilityLabel={t(p.hasScPage ? 'scx.project.row.scPage.a11y' : 'scx.project.row.a11y', {
                          title: p.title,
                          n: p.tcCount,
                        })}
                        leading={
                          <Ionicons
                            name={on ? 'radio-button-on' : 'radio-button-off'}
                            size={20}
                            color={on ? c.brand : c.ink3}
                          />
                        }
                        trailing={p.hasScPage ? <Tag label={t('scx.project.scPage')} tone="brand" /> : undefined}
                      />
                    );
                  })}
                </ListGroup>
              </View>
            )
          ) : (
            <Card style={{ gap: 12 }}>
              <Field label={t('scx.link.label')} hint={t('scx.link.hint')} error={linkError !== null ? t(linkError) : null}>
                <Input
                  value={link}
                  onChangeText={changeLink}
                  placeholder={t('scx.link.placeholder')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  invalid={linkError !== null}
                  accessibilityLabel={t('scx.link.label')}
                />
              </Field>
              <Button
                label={t('scx.paste')}
                icon="clipboard-outline"
                variant="secondary"
                accessibilityLabel={t('scx.paste.a11y')}
                onPress={() => void handlePaste()}
              />
            </Card>
          )}

          <Button
            label={t('scx.export')}
            icon="document-text-outline"
            accessibilityLabel={t('scx.export.a11y')}
            disabled={!exportEnabled}
            loading={activeBusy}
            loadingLabel={stepText}
            onPress={handleExport}
          />
          {stepText !== undefined ? (
            <Txt variant="small" accessibilityLiveRegion="polite">
              {stepText}
            </Txt>
          ) : null}

          {active.phase === 'error' ? (
            <View style={{ gap: 8 }}>
              {active.messageKey === SCX_ERROR_PAT ? (
                // Requirement 37.5: PAT belum tersimpan atau ditolak mengarah ke Profile (teks saja).
                <>
                  <Txt variant="rowTitle" accessibilityRole="header">
                    {t('scx.pat.title')}
                  </Txt>
                  <Notice tone="warn" icon="key-outline" text={t(active.messageKey)} />
                </>
              ) : (
                <Notice text={t(active.messageKey)} />
              )}
              {active.retryable ? (
                // Requirement 37.6: galat yang dapat diulang menjalankan export lagi dengan isian saat ini.
                <Button
                  label={t('scx.retry')}
                  icon="refresh"
                  variant="secondary"
                  accessibilityLabel={t('scx.retry')}
                  disabled={busy}
                  onPress={handleExport}
                />
              ) : null}
            </View>
          ) : null}

          {active.phase === 'done' ? (
            <Card style={{ gap: 8 }}>
              <Txt variant="title">{t('scx.result.title')}</Txt>
              <Txt variant="label">{t('scx.result.fileName')}</Txt>
              <Txt variant="mono" selectable>
                {active.fileName}
              </Txt>
              <Txt variant="label">{t('scx.result.source')}</Txt>
              <Txt>{t(SOURCE_KEY[active.source])}</Txt>
              {active.source === 'local' && active.reason !== undefined ? (
                <>
                  <Txt variant="label">{t('scx.result.reason')}</Txt>
                  <Txt variant="sub">{reasonText(active.reason)}</Txt>
                </>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                {Platform.OS === 'android' ? (
                  <Button
                    label={t('scx.save')}
                    icon="download-outline"
                    accessibilityLabel={t('scx.save.a11y')}
                    disabled={fileBusy}
                    style={{ flex: 1 }}
                    onPress={() => void handleSave(active.fileUri, active.fileName)}
                  />
                ) : null}
                <Button
                  label={t('scx.open')}
                  icon="open-outline"
                  variant="secondary"
                  accessibilityLabel={t('scx.open.a11y')}
                  disabled={fileBusy}
                  style={{ flex: 1 }}
                  onPress={() => void handleOpen(active.fileUri)}
                />
              </View>
            </Card>
          ) : null}
        </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}
