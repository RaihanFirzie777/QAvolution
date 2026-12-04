// Langkah "run" pada alur scenario: tester mengisi hasil (Pass/Fail/Blocked) dan
// melampirkan evidence per test case. Draft hanya disimpan di memori (dimiliki
// ScenarioFlow); layar ini tidak menulis apa pun ke store.

import Constants from 'expo-constants';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import DeviceChips from '../../components/DeviceChips';
import EvidenceThumb from '../../components/EvidenceThumb';
import EvidenceViewer from '../../components/EvidenceViewer';
import ResultChip from '../../components/ResultChip';
import {
  AppBar,
  Button,
  Card,
  Content,
  ErrorText,
  Notice,
  ProgressBar,
  Screen,
  TextButton,
  Txt,
  Field,
  Input,
} from '../../components/ui';
import { DEVICE_LABELS, PRODUCT_APPS } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import type { UseRunOverlay } from '../../hooks/useRunOverlay';
import type { OverlayModeDecision } from '../../services/overlay/availability';
import { resolveOverlayMode } from '../../services/overlay/bridge';
import { OverlayMessages } from '../../services/overlay/messages';
import { evidenceExists, importMedia, removeEvidenceFile } from '../../services/evidenceFiles';
import { formatDeviceInfo, loadAppVersion, readDeviceInfo, saveAppVersion } from '../../services/deviceInfo';
import EvidenceAnnotator from '../../components/EvidenceAnnotator';
import { useToast } from '../../components/ui/Toast';
import { expoPickerPort } from '../../services/expoAdapters';
import { pickMedia, type PickSource } from '../../services/mediaPicker';
import { openProductApp } from '../../services/openApp';
import { countUnfinished, retagEvidenceDevice, scenarioTestCasesForProject } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
import { makeStyles } from '../../theme/ThemeProvider';
import type { EvidenceItem, RunResult, RunTestCaseResult } from '../../types/scenario';
import { nextId } from '../../utils/ids';

export type RunDraft = Record<string, RunTestCaseResult>;

/**
 * Bagian dari useRunOverlay yang dipakai layar ini. Hook dimiliki ScenarioFlow (task 3.4),
 * yang juga memegang urutan berhenti (finishRun/stopOverlay) dan stop saat leaveRun.
 */
export type GuidedRunOverlay = Pick<
  UseRunOverlay,
  | 'active'
  | 'progress'
  | 'message'
  | 'dismissMessage'
  | 'sensitiveWarning'
  | 'dismissSensitiveWarning'
  | 'canDrawOverlays'
  | 'startOverlay'
  | 'setRunDevice'
>;

type Props = {
  projectId: string;
  /** Draft hasil yang dimiliki ScenarioFlow (kunci: id test case). */
  results: RunDraft;
  onResultsChange: (next: RunDraft) => void;
  /** Dipanggil saat "Selesai" dikonfirmasi; tidak menulis ke store. */
  onFinish: (finishedAt: Date) => void;
  /** Pesan dari langkah review bila aplikasi produk gagal dibuka. */
  initialMessage?: string | null;
  /**
   * Phase 6, opsional. Tidak diberikan = perilaku Phase 4 persis (tanpa overlay, tanpa
   * pilihan perangkat run, tanpa pemanggilan bridge/modul native; R12.1, R12.2).
   * Bila diberikan, layar memanggil resolveOverlayMode lalu menjalankan alur overlay
   * saat mode native.
   */
  overlay?: GuidedRunOverlay;
  /** Override keputusan mode (untuk tes); default resolveOverlayMode(Platform.OS, expo-constants). */
  overlayMode?: OverlayModeDecision;
  /** Phase 6: pesan skip (Expo Go, iOS, build tanpa modul). Satu baris info; tidak memblokir run (R2.2, R12.2). */
  overlaySkipMessage?: string;
};

/** Pesan layar: kunci i18n milik layar ini, atau teks dari service (diterjemahkan lewat tm). */
type Msg = { key: string } | { raw: string };

const RESULT_OPTIONS: RunResult[] = ['Pass', 'Fail', 'Blocked'];

export default function GuidedRunScreen({
  projectId,
  results,
  onResultsChange,
  onFinish,
  initialMessage = null,
  overlay,
  overlayMode,
  overlaySkipMessage,
}: Props) {
  const { state } = useStore();
  const { t, tm } = useI18n();
  const s = useStyles();
  const testCases = scenarioTestCasesForProject(state, projectId);
  const project = state.projects.find((p) => p.id === projectId);

  // Salinan terbaru draft agar operasi async tidak memakai data usang.
  const resultsRef = useRef<RunDraft>(results);
  resultsRef.current = results;
  const counterRef = useRef(0);

  const [devices, setDevices] = useState<Record<string, string | null>>({});
  const [messages, setMessages] = useState<Record<string, Msg>>({});
  const [retagging, setRetagging] = useState<string | null>(null); // id evidence
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // id test case yang sedang memilih media
  const [topMessage, setTopMessage] = useState<Msg | null>(initialMessage ? { raw: initialMessage } : null);
  const mountedRef = useRef(true);
  const toast = useToast();

  // Info perangkat: versi aplikasi produk diisi tester dan diingat per produk.
  const productApp = PRODUCT_APPS.find((a) => a.id === project?.productId);
  const [appVersion, setAppVersion] = useState('');
  const appVersionRef = useRef('');
  appVersionRef.current = appVersion;
  const deviceLine = formatDeviceInfo(readDeviceInfo());
  useEffect(() => {
    if (!project?.productId) return;
    let alive = true;
    loadAppVersion(project.productId).then((v) => {
      if (alive && v) setAppVersion(v);
    });
    return () => {
      alive = false;
    };
  }, [project?.productId]);

  // Evidence yang sedang ditandai (lingkaran/kotak/panah/coret).
  const [annotating, setAnnotating] = useState<{ tcId: string; item: EvidenceItem } | null>(null);

  // Phase 6: keputusan mode hanya dihitung bila overlay diberikan (jalur Phase 4 tidak tersentuh).
  const mode = useMemo<OverlayModeDecision | null>(() => {
    if (!overlay) return null;
    return (
      overlayMode ??
      resolveOverlayMode({
        platform: Platform.OS,
        executionEnvironment: Constants.executionEnvironment,
      })
    );
  }, [overlay, overlayMode]);
  const nativeMode = mode?.mode === 'native';
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const startedRef = useRef(false);
  const [runDevice, setRunDeviceState] = useState<string | null>(overlay?.progress?.runDevice ?? null);
  const runDeviceRef = useRef<string | null>(runDevice);
  runDeviceRef.current = runDevice;
  const [overlayStartMessage, setOverlayStartMessage] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // R1.1, R1.2, R2.1: dijalankan sekali. BRImo sudah dibuka pada langkah review sebelum layar ini.
  useEffect(() => {
    if (!nativeMode || startedRef.current) return;
    startedRef.current = true;
    const current = overlayRef.current;
    if (!current) return;

    const start = async () => {
      const result = await current.startOverlay({ runDevice: runDeviceRef.current });
      if (mountedRef.current) setOverlayStartMessage(result.ok ? null : result.message);
    };
    const begin = async () => {
      let granted = false;
      try {
        granted = await current.canDrawOverlays();
      } catch {
        granted = false;
      }
      if (!mountedRef.current) return;
      if (granted) {
        await start();
        return;
      }
      // R1.2: penjelasan sebelum izin diminta.
      Alert.alert(t('sc.run.overlayPermTitle'), tm(OverlayMessages.overlayPermissionExplanation), [
        {
          text: t('common.cancel'),
          style: 'cancel',
          onPress: () => {
            // R2.1: run dilanjutkan tanpa overlay.
            if (mountedRef.current) setOverlayStartMessage(OverlayMessages.overlayPermissionDenied);
          },
        },
        { text: t('common.continue'), onPress: () => void start() },
      ]);
    };
    void begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeMode]);

  function selectRunDevice(label: string) {
    setRunDeviceState(label);
    runDeviceRef.current = label;
    void overlayRef.current?.setRunDevice(label);
  }

  const showMsg = (m: Msg) => ('key' in m ? t(m.key) : tm(m.raw));

  function entryFor(tcId: string): RunTestCaseResult {
    return resultsRef.current[tcId] ?? { scenarioTestCaseId: tcId, result: null, evidence: [] };
  }

  function commitEntry(tcId: string, entry: RunTestCaseResult) {
    const next = { ...resultsRef.current, [tcId]: entry };
    resultsRef.current = next;
    onResultsChange(next);
  }

  function setMessage(tcId: string, message: Msg | null) {
    if (!mountedRef.current) return;
    setMessages((prev) => {
      const next = { ...prev };
      if (message) next[tcId] = message;
      else delete next[tcId];
      return next;
    });
  }

  function onPressResult(tcId: string, value: RunResult) {
    const entry = entryFor(tcId);
    commitEntry(tcId, { ...entry, result: entry.result === value ? null : value });
  }

  function newEvidenceId(): string {
    const used = new Set<string>();
    Object.values(resultsRef.current).forEach((r) => r.evidence.forEach((e) => used.add(e.id)));
    state.projectRuns.forEach((run) => run.results.forEach((r) => r.evidence.forEach((e) => used.add(e.id))));
    let id = nextId('EVD', { now: Date.now(), counter: counterRef.current });
    counterRef.current += 1;
    while (used.has(id)) {
      id = nextId('EVD', { now: Date.now(), counter: counterRef.current });
      counterRef.current += 1;
    }
    return id;
  }

  /**
   * Ambil media, salin ke penyimpanan aplikasi, lalu tambahkan ke draft.
   * `replaceId` mengganti item lama (dan menghapus file lamanya) setelah yang baru tersimpan.
   */
  async function attach(tcId: string, source: PickSource, device: string | null, replaceId?: string) {
    if (!device) {
      setMessage(tcId, { key: 'sc.run.needDevice' });
      return;
    }
    setMessage(tcId, null);
    setBusy(tcId);
    try {
      const picked = await pickMedia(expoPickerPort, source);
      if (picked.status === 'cancelled') return;
      if (picked.status !== 'picked') {
        setMessage(tcId, { raw: picked.message });
        return;
      }
      const copied = await importMedia(picked.uri, picked.type);
      if (!copied.ok) {
        setMessage(tcId, { raw: copied.message });
        return;
      }
      const item: EvidenceItem = {
        id: newEvidenceId(),
        testCaseId: tcId,
        type: picked.type,
        uri: copied.uri,
        device,
        capturedAt: new Date().toISOString(),
        deviceInfo: currentDeviceInfo(),
      };
      const entry = entryFor(tcId);
      // Item lama bisa sudah dihapus selama picker terbuka; dalam kasus itu item baru ditambahkan.
      const old = replaceId ? entry.evidence.find((e) => e.id === replaceId) : undefined;
      const evidence = old
        ? entry.evidence.map((e) => (e.id === old.id ? item : e))
        : [...entry.evidence, item];
      commitEntry(tcId, { ...entry, evidence });
      if (old) await removeEvidenceFile(old.uri);
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  }

  /** Info HP otomatis + versi aplikasi produk yang diisi tester. */
  function currentDeviceInfo() {
    return readDeviceInfo(productApp?.name, appVersionRef.current);
  }

  /**
   * Simpan hasil penanda sebagai evidence baru, tepat setelah evidence aslinya.
   * Evidence asli tidak diubah.
   */
  async function saveAnnotated(tempUri: string) {
    const target = annotating;
    if (!target) return;
    const copied = await importMedia(tempUri, 'image');
    if (!copied.ok) throw new Error(copied.message);
    const entry = entryFor(target.tcId);
    const original = entry.evidence.find((e) => e.id === target.item.id) ?? target.item;
    const marked: EvidenceItem = {
      id: newEvidenceId(),
      testCaseId: target.tcId,
      type: 'image',
      uri: copied.uri,
      device: original.device,
      capturedAt: new Date().toISOString(),
      source: 'manual',
      deviceInfo: original.deviceInfo ?? currentDeviceInfo(),
      annotatedFrom: original.id,
    };
    const at = entry.evidence.findIndex((e) => e.id === original.id);
    const evidence =
      at >= 0
        ? [...entry.evidence.slice(0, at + 1), marked, ...entry.evidence.slice(at + 1)]
        : [...entry.evidence, marked];
    commitEntry(target.tcId, { ...entry, evidence });
    if (mountedRef.current) setAnnotating(null);
    toast.show(t('sc.run.annotSaved'), 'success');
  }

  async function removeItem(tcId: string, item: EvidenceItem) {
    const entry = entryFor(tcId);
    commitEntry(tcId, { ...entry, evidence: entry.evidence.filter((e) => e.id !== item.id) });
    if (retagging === item.id) setRetagging(null);
    await removeEvidenceFile(item.uri);
  }

  function retag(tcId: string, evidenceId: string, device: string) {
    // Label di luar DEVICE_LABELS mengembalikan daftar yang sama, sehingga tidak ada perubahan.
    const list = Object.values(resultsRef.current);
    const updated = retagEvidenceDevice(list, tcId, evidenceId, device);
    if (updated !== list) {
      const next: RunDraft = { ...resultsRef.current };
      for (const r of updated) next[r.scenarioTestCaseId] = r;
      resultsRef.current = next;
      onResultsChange(next);
    }
    setRetagging(null);
  }

  async function reopenApp() {
    const app = PRODUCT_APPS.find((a) => a.id === project?.productId);
    if (!app) {
      setTopMessage({ key: 'sc.run.productMissing' });
      return;
    }
    const out = await openProductApp(app);
    if (mountedRef.current) setTopMessage(out.ok ? null : { raw: out.message });
  }

  function finish() {
    const unfinished = countUnfinished(testCases.map((tc) => entryFor(tc.id)));
    if (unfinished === 0) {
      onFinish(new Date());
      return;
    }
    Alert.alert(t('sc.run.finishTitle'), t('sc.run.unfinished'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.done'), onPress: () => onFinish(new Date()) },
    ]);
  }

  if (!project) {
    return (
      <Screen>
        <AppBar title={t('sc.lbl.scenario')} />
        <Content>
          <Notice text={t('sc.run.notFound')} tone="danger" icon="alert-circle-outline" />
        </Content>
      </Screen>
    );
  }

  const total = testCases.length;
  const done = testCases.filter((tc) => entryFor(tc.id).result !== null).length;

  return (
    <Screen>
      <AppBar title={project.title} />
      <View style={s.header}>
        <View style={s.headerRow}>
          <Txt
            variant="meta"
            accessibilityLabel={t('sc.run.progressA11y', { done, total })}
            accessible
          >
            {t('sc.run.progress', { done, total })}
          </Txt>
          <View style={s.headerActions}>
            <Button label={t('sc.run.reopen')} variant="secondary" size="sm" onPress={reopenApp} />
            <Button label={t('common.done')} size="sm" onPress={finish} />
          </View>
        </View>
        <ProgressBar value={total > 0 ? (done / total) * 100 : 0} />
        <View style={s.kv}>
          <Field
            label={t('sc.run.appVersion', { app: productApp?.name ?? t('sc.lbl.product') })}
            hint={deviceLine ? t('sc.run.deviceAuto', { info: deviceLine }) : undefined}
          >
            <Input
              value={appVersion}
              onChangeText={setAppVersion}
              onBlur={() => {
                if (project?.productId) void saveAppVersion(project.productId, appVersion);
              }}
              placeholder={t('sc.run.appVersionPh')}
              autoCapitalize="none"
              autoCorrect={false}
              mono
              accessibilityLabel={t('sc.run.appVersion', { app: productApp?.name ?? t('sc.lbl.product') })}
            />
          </Field>
        </View>
        {topMessage ? <Notice text={showMsg(topMessage)} tone="danger" icon="alert-circle-outline" /> : null}
        {!nativeMode && overlaySkipMessage ? <Txt variant="small">{tm(overlaySkipMessage)}</Txt> : null}
        {nativeMode && overlay ? (
          <View style={s.kv}>
            <Txt variant="label">{t('sc.run.runDevice')}</Txt>
            <DeviceChips selected={runDevice} labels={DEVICE_LABELS} onSelect={selectRunDevice} />
            {overlayStartMessage ? <ErrorText text={tm(overlayStartMessage)} /> : null}
            {overlay.message && overlay.message !== overlayStartMessage ? (
              <Pressable
                onPress={overlay.dismissMessage}
                accessibilityRole="button"
                accessibilityLabel={t('sc.run.dismissMessage')}
              >
                <Notice text={tm(overlay.message)} tone="danger" icon="alert-circle-outline" />
              </Pressable>
            ) : null}
            {overlay.sensitiveWarning ? (
              <Pressable
                onPress={overlay.dismissSensitiveWarning}
                accessibilityRole="button"
                accessibilityLabel={t('sc.run.dismissWarning')}
              >
                <Notice text={tm(overlay.sensitiveWarning)} tone="warn" icon="warning-outline" />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <Content>
        {testCases.map((tc, index) => {
          const entry = entryFor(tc.id);
          const device = devices[tc.id] ?? null;
          const picking = busy === tc.id;
          const msg = messages[tc.id];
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
                <Txt variant="label">{t('sc.lbl.steps')}</Txt>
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

              <View style={s.kv}>
                <Txt variant="label">{t('sc.run.result')}</Txt>
                <View style={s.chips}>
                  {RESULT_OPTIONS.map((opt) => (
                    <ResultChip
                      key={opt}
                      result={opt}
                      selected={entry.result === opt}
                      onPress={() => onPressResult(tc.id, opt)}
                      flex
                    />
                  ))}
                </View>
              </View>

              <View style={s.kv}>
                <Txt variant="label">{t('sc.run.device')}</Txt>
                <DeviceChips
                  selected={device}
                  labels={DEVICE_LABELS}
                  onSelect={(d) => {
                    setDevices((prev) => ({ ...prev, [tc.id]: d }));
                    setMessage(tc.id, null);
                  }}
                />
                <View style={s.chips}>
                  <Button
                    label={t('sc.run.camera')}
                    icon="camera-outline"
                    variant="secondary"
                    size="sm"
                    disabled={picking}
                    onPress={() => attach(tc.id, 'camera', device)}
                  />
                  <Button
                    label={t('sc.run.gallery')}
                    icon="image-outline"
                    variant="secondary"
                    size="sm"
                    disabled={picking}
                    onPress={() => attach(tc.id, 'gallery', device)}
                  />
                </View>
                {msg ? <ErrorText text={showMsg(msg)} /> : null}
              </View>

              {entry.evidence.length === 0 ? (
                <Txt variant="small">{t('sc.run.noEvidence')}</Txt>
              ) : (
                <View style={[s.chips, { alignItems: 'flex-start' }]}>
                  {entry.evidence.map((item) => (
                    <View key={item.id} style={{ gap: 4 }}>
                      <EvidenceThumb
                        item={item}
                        exists={evidenceExists}
                        onPress={() => setViewing(item)}
                        onRemove={() => removeItem(tc.id, item)}
                        onChangeDevice={() => setRetagging(retagging === item.id ? null : item.id)}
                        onAnnotate={() => setAnnotating({ tcId: tc.id, item })}
                      />
                      <View style={s.replaceRow}>
                        <TextButton
                          label={t('sc.run.replaceCamera')}
                          accessibilityLabel={t('sc.run.replaceCameraA11y')}
                          disabled={picking}
                          onPress={() => attach(tc.id, 'camera', device, item.id)}
                        />
                        <TextButton
                          label={t('sc.run.replaceGallery')}
                          accessibilityLabel={t('sc.run.replaceGalleryA11y')}
                          disabled={picking}
                          onPress={() => attach(tc.id, 'gallery', device, item.id)}
                        />
                      </View>
                      {retagging === item.id ? (
                        <View style={s.retag}>
                          <DeviceChips
                            selected={item.device}
                            labels={DEVICE_LABELS}
                            onSelect={(d) => retag(tc.id, item.id, d)}
                          />
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              )}
            </Card>
          );
        })}
      </Content>

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
      <EvidenceAnnotator
        uri={annotating?.item.uri ?? null}
        onCancel={() => setAnnotating(null)}
        onSave={saveAnnotated}
      />
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  header: {
    backgroundColor: c.surface,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headerActions: { flexDirection: 'row', gap: 8 },
  kv: { gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  replaceRow: { flexDirection: 'row', gap: 10, width: 140, flexWrap: 'wrap' },
  retag: { width: 220, marginBottom: 8 },
}));
