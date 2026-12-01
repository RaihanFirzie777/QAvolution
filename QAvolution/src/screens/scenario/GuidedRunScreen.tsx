// Langkah "run" pada alur scenario: tester mengisi hasil (Pass/Fail/Blocked) dan
// melampirkan evidence per test case. Draft hanya disimpan di memori (dimiliki
// ScenarioFlow); layar ini tidak menulis apa pun ke store.

import Constants from 'expo-constants';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import DeviceChips from '../../components/DeviceChips';
import EvidenceThumb from '../../components/EvidenceThumb';
import EvidenceViewer from '../../components/EvidenceViewer';
import ResultChip from '../../components/ResultChip';
import { DEVICE_LABELS, PRODUCT_APPS } from '../../constants/config';
import { colors } from '../../constants/theme';
import type { UseRunOverlay } from '../../hooks/useRunOverlay';
import type { OverlayModeDecision } from '../../services/overlay/availability';
import { resolveOverlayMode } from '../../services/overlay/bridge';
import { OverlayMessages } from '../../services/overlay/messages';
import { evidenceExists, importMedia, removeEvidenceFile } from '../../services/evidenceFiles';
import { expoPickerPort } from '../../services/expoAdapters';
import { pickMedia, type PickSource } from '../../services/mediaPicker';
import { openProductApp } from '../../services/openApp';
import { countUnfinished, retagEvidenceDevice, scenarioTestCasesForProject } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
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
   * saat mode 
ative.
   */
  overlay?: GuidedRunOverlay;
  /** Override keputusan mode (untuk tes); default resolveOverlayMode(Platform.OS, expo-constants). */
  overlayMode?: OverlayModeDecision;
  /** Phase 6: pesan skip (Expo Go, iOS, build tanpa modul). Satu baris info; tidak memblokir run (R2.2, R12.2). */
  overlaySkipMessage?: string;
};

const RESULT_OPTIONS: RunResult[] = ['Pass', 'Fail', 'Blocked'];
const NEED_DEVICE = 'Pilih perangkat terlebih dahulu';
const UNFINISHED_PROMPT = 'Belum semua test case memiliki hasil. Selesai sekarang?';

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
  const testCases = scenarioTestCasesForProject(state, projectId);
  const project = state.projects.find((p) => p.id === projectId);

  // Salinan terbaru draft agar operasi async tidak memakai data usang.
  const resultsRef = useRef<RunDraft>(results);
  resultsRef.current = results;
  const counterRef = useRef(0);

  const [devices, setDevices] = useState<Record<string, string | null>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [retagging, setRetagging] = useState<string | null>(null); // id evidence
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // id test case yang sedang memilih media
  const [topMessage, setTopMessage] = useState<string | null>(initialMessage);
  const mountedRef = useRef(true);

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
      Alert.alert('Izin overlay', OverlayMessages.overlayPermissionExplanation, [
        {
          text: 'Batal',
          style: 'cancel',
          onPress: () => {
            // R2.1: run dilanjutkan tanpa overlay.
            if (mountedRef.current) setOverlayStartMessage(OverlayMessages.overlayPermissionDenied);
          },
        },
        { text: 'Lanjutkan', onPress: () => void start() },
      ]);
    };
    void begin();
  }, [nativeMode]);

  function selectRunDevice(label: string) {
    setRunDeviceState(label);
    runDeviceRef.current = label;
    void overlayRef.current?.setRunDevice(label);
  }

  function entryFor(tcId: string): RunTestCaseResult {
    return resultsRef.current[tcId] ?? { scenarioTestCaseId: tcId, result: null, evidence: [] };
  }

  function commitEntry(tcId: string, entry: RunTestCaseResult) {
    const next = { ...resultsRef.current, [tcId]: entry };
    resultsRef.current = next;
    onResultsChange(next);
  }

  function setMessage(tcId: string, message: string | null) {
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
      setMessage(tcId, NEED_DEVICE);
      return;
    }
    setMessage(tcId, null);
    setBusy(tcId);
    try {
      const picked = await pickMedia(expoPickerPort, source);
      if (picked.status === 'cancelled') return;
      if (picked.status !== 'picked') {
        setMessage(tcId, picked.message);
        return;
      }
      const copied = await importMedia(picked.uri, picked.type);
      if (!copied.ok) {
        setMessage(tcId, copied.message);
        return;
      }
      const item: EvidenceItem = {
        id: newEvidenceId(),
        testCaseId: tcId,
        type: picked.type,
        uri: copied.uri,
        device,
        capturedAt: new Date().toISOString(),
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
      setTopMessage('Aplikasi produk tidak ditemukan.');
      return;
    }
    const out = await openProductApp(app);
    if (mountedRef.current) setTopMessage(out.ok ? null : out.message);
  }

  function finish() {
    const unfinished = countUnfinished(testCases.map((t) => entryFor(t.id)));
    if (unfinished === 0) {
      onFinish(new Date());
      return;
    }
    Alert.alert('Selesai?', UNFINISHED_PROMPT, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Selesai', onPress: () => onFinish(new Date()) },
    ]);
  }

  if (!project) {
    return (
      <View style={styles.container}>
        <Text style={styles.error}>Project tidak ditemukan.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={2}>
          {project.title}
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={reopenApp}
            accessibilityRole="button"
            accessibilityLabel="Buka aplikasi lagi"
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryText}>Buka aplikasi lagi</Text>
          </Pressable>
          <Pressable
            onPress={finish}
            accessibilityRole="button"
            accessibilityLabel="Selesai"
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryText}>Selesai</Text>
          </Pressable>
        </View>
        {topMessage ? <Text style={styles.error}>{topMessage}</Text> : null}
        {!nativeMode && overlaySkipMessage ? <Text style={styles.muted}>{overlaySkipMessage}</Text> : null}
        {nativeMode && overlay ? (
          <View>
            <Text style={styles.label}>Perangkat run (untuk evidence dari overlay)</Text>
            <DeviceChips selected={runDevice} labels={DEVICE_LABELS} onSelect={selectRunDevice} />
            {overlayStartMessage ? <Text style={styles.error}>{overlayStartMessage}</Text> : null}
            {overlay.message && overlay.message !== overlayStartMessage ? (
              <Pressable onPress={overlay.dismissMessage} accessibilityRole="button" accessibilityLabel="Tutup pesan">
                <Text style={styles.error}>{overlay.message}</Text>
              </Pressable>
            ) : null}
            {overlay.sensitiveWarning ? (
              <Pressable
                onPress={overlay.dismissSensitiveWarning}
                accessibilityRole="button"
                accessibilityLabel="Tutup peringatan"
              >
                <Text style={styles.warning}>{overlay.sensitiveWarning}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {testCases.map((tc, index) => {
          const entry = entryFor(tc.id);
          const device = devices[tc.id] ?? null;
          const picking = busy === tc.id;
          return (
            <View key={tc.id} style={styles.card}>
              <Text style={styles.cardTitle}>Test case {index + 1}</Text>
              <Text style={styles.label}>Function</Text>
              <Text style={styles.value}>{tc.functionName}</Text>
              <Text style={styles.label}>Scenario</Text>
              <Text style={styles.value}>{tc.name}</Text>
              <Text style={styles.label}>Langkah</Text>
              {tc.steps.map((step, i) => (
                <Text key={i} style={styles.value}>
                  {i + 1}. {step}
                </Text>
              ))}
              <Text style={styles.label}>Expected result</Text>
              <Text style={styles.value}>{tc.expectedResult}</Text>

              <Text style={styles.label}>Hasil</Text>
              <View style={styles.row}>
                {RESULT_OPTIONS.map((opt) => (
                  <ResultChip
                    key={opt}
                    result={opt}
                    selected={entry.result === opt}
                    onPress={() => onPressResult(tc.id, opt)}
                  />
                ))}
              </View>

              <Text style={styles.label}>Perangkat evidence</Text>
              <DeviceChips
                selected={device}
                labels={DEVICE_LABELS}
                onSelect={(d) => {
                  setDevices((prev) => ({ ...prev, [tc.id]: d }));
                  setMessage(tc.id, null);
                }}
              />
              <View style={[styles.row, { marginTop: 10 }]}>
                <Pressable
                  onPress={() => attach(tc.id, 'camera', device)}
                  disabled={picking}
                  accessibilityRole="button"
                  accessibilityLabel="Kamera"
                  accessibilityState={{ disabled: picking }}
                  style={[styles.secondaryBtn, picking && styles.disabled]}
                >
                  <Text style={styles.secondaryText}>Kamera</Text>
                </Pressable>
                <Pressable
                  onPress={() => attach(tc.id, 'gallery', device)}
                  disabled={picking}
                  accessibilityRole="button"
                  accessibilityLabel="Galeri"
                  accessibilityState={{ disabled: picking }}
                  style={[styles.secondaryBtn, picking && styles.disabled]}
                >
                  <Text style={styles.secondaryText}>Galeri</Text>
                </Pressable>
              </View>
              {messages[tc.id] ? <Text style={styles.error}>{messages[tc.id]}</Text> : null}

              {entry.evidence.length === 0 ? (
                <Text style={styles.muted}>Belum ada evidence</Text>
              ) : (
                <View style={[styles.row, { marginTop: 10, alignItems: 'flex-start' }]}>
                  {entry.evidence.map((item) => (
                    <View key={item.id}>
                      <EvidenceThumb
                        item={item}
                        exists={evidenceExists}
                        onPress={() => setViewing(item)}
                        onRemove={() => removeItem(tc.id, item)}
                        onChangeDevice={() => setRetagging(retagging === item.id ? null : item.id)}
                      />
                      <View style={styles.replaceRow}>
                        <Pressable
                          onPress={() => attach(tc.id, 'camera', device, item.id)}
                          disabled={picking}
                          accessibilityRole="button"
                          accessibilityLabel="Ganti evidence dengan kamera"
                          hitSlop={6}
                        >
                          <Text style={styles.link}>Ganti: kamera</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => attach(tc.id, 'gallery', device, item.id)}
                          disabled={picking}
                          accessibilityRole="button"
                          accessibilityLabel="Ganti evidence dengan galeri"
                          hitSlop={6}
                        >
                          <Text style={styles.link}>Ganti: galeri</Text>
                        </Pressable>
                      </View>
                      {retagging === item.id ? (
                        <View style={styles.retag}>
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
            </View>
          );
        })}
      </ScrollView>

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  headerActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  cardTitle: { color: colors.accent2, fontSize: 15, fontWeight: '800', marginBottom: 4 },
  label: { color: colors.muted, fontSize: 12, marginTop: 10, marginBottom: 2 },
  value: { color: colors.text, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#06224F', fontWeight: '800', fontSize: 14 },
  secondaryBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.5 },
  error: { color: colors.danger, fontSize: 13, marginTop: 8 },
  warning: { color: colors.accent2, fontSize: 13, marginTop: 8 },
  muted: { color: colors.muted, fontSize: 13, marginTop: 10 },
  link: { color: colors.accent2, fontSize: 12, marginTop: 2 },
  replaceRow: { flexDirection: 'row', gap: 10, width: 104, flexWrap: 'wrap' },
  retag: { width: 220, marginBottom: 8 },
});
