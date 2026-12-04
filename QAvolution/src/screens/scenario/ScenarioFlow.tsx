// src/screens/scenario/ScenarioFlow.tsx
// Phase 4: pengendali alur scenario, dipasang sebagai overlay layar penuh oleh
// MainTabNavigator (Req 1.2, 5.3, 6.1, 7.2, 7.5, 7.6).
//
// - Memilih layar berdasarkan flow.step: new, import, editor, review, run.
// - Menyimpan draft hasil run di state lokal. Draft hanya sampai ke store lewat
//   confirmRun di tombol "Selesai & Upload" pada ScenarioRunScreen (tanpa step confirm).
// - Mengambil nama tampilan BRIAM sekali saat masuk run (fetchDisplayName).
// - Phase 8 (D3): step run merender ScenarioRunScreen. GuidedRunScreen tidak lagi
//   dirender (filenya tetap ada) dan overlay Phase 6 tidak dipasang pada step ini.
// - BackHandler Android: melangkah satu layar mundur, atau menutup alur.

import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, View } from 'react-native';

import { AppBar, Button, Screen, Txt } from '../../components/ui';
import { OVERLAY_ENABLED } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import { useRunOverlay } from '../../hooks/useRunOverlay';
import { createDefaultOverlayBridge, createOverlayBridge, resolveOverlayMode } from '../../services/overlay/bridge';
import { fetchDisplayName } from '../../services/profile';
import { isDeleteLocked } from '../../store/deletion';
import { SCENARIO_MESSAGES, scenarioTestCasesForProject } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
import type { Session } from '../../types/session';
import { setOperationBusy } from '../../utils/operationBusy';
import NewProjectScreen from './NewProjectScreen';
import ScenarioEditorScreen from './ScenarioEditorScreen';
import ScenarioImportScreen from './ScenarioImportScreen';
import ScenarioReviewScreen from './ScenarioReviewScreen';
import ScenarioRunScreen, { type RunDraft } from './ScenarioRunScreen';

export type ScenarioStep = 'new' | 'import' | 'editor' | 'review' | 'run';

export type ScenarioFlowState = { step: ScenarioStep; projectId: string | null };

export type ScenarioFlowProps = {
  flow: ScenarioFlowState;
  session: Session;
  onChange: (next: ScenarioFlowState) => void;
  /** Menutup alur dan kembali ke tab Dashboard. */
  onClose: () => void;
};

const FILL = { flex: 1 } as const;

export default function ScenarioFlow({ flow, session, onChange, onClose }: ScenarioFlowProps) {
  const { state } = useStore();
  const { t } = useI18n();
  const { step, projectId } = flow;

  const [results, setResults] = useState<RunDraft>({});
  const [testerDisplayName, setTesterDisplayName] = useState<string | null>(null);
  const displayNameRequested = useRef(false);
  const mountedRef = useRef(true);

  // Phase 6: mode overlay diputuskan sekali. Hook dipanggil tanpa syarat (aturan hooks), tetapi
  // di luar mode native ia memakai bridge tanpa port, sehingga tidak ada pemanggilan native.
  // Phase 8: overlay tidak dioper ke ScenarioRunScreen; stopOverlay saat keluar run tetap aman (no-op).
  const [overlaySetup] = useState(() => {
    const decision = resolveOverlayMode({
      platform: Platform.OS,
      executionEnvironment: Constants.executionEnvironment,
    });
    const native = OVERLAY_ENABLED && decision.mode === 'native';
    return {
      native,
      skipMessage: OVERLAY_ENABLED && decision.mode === 'skip' ? decision.message : null,
      bridge: native ? createDefaultOverlayBridge() : createOverlayBridge(null),
    };
  });
  const overlayTestCases = scenarioTestCasesForProject(state, projectId ?? '').map((tc) => ({
    id: tc.id,
    name: tc.name,
  }));
  const overlay = useRunOverlay({
    projectId: projectId ?? '',
    projectTitle: state.projects.find((p) => p.id === projectId)?.title ?? '',
    testCases: overlayTestCases,
    results,
    onResultsChange: setResults,
    bridge: overlaySetup.bridge,
  });
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const uploadBusyRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Penanda operasi untuk SessionGuard (Req 12.16-12.18): 'run' aktif selama step run,
  // dilepas saat step berganti atau unmount. 'upload' dilepas juga saat unmount.
  useEffect(() => {
    if (step !== 'run') return;
    setOperationBusy('run', true);
    return () => setOperationBusy('run', false);
  }, [step]);
  useEffect(() => () => setOperationBusy('upload', false), []);

  // Nama tampilan diminta sekali, saat pertama kali masuk run. Hasil null bila gagal.
  useEffect(() => {
    if (step !== 'run' || displayNameRequested.current) return;
    displayNameRequested.current = true;
    fetchDisplayName(session.tokenId)
      .then((name) => {
        if (mountedRef.current) setTesterDisplayName(name);
      })
      .catch(() => {
        // fetchDisplayName tidak melempar; nama tetap null bila terjadi kesalahan lain.
      });
  }, [step, session.tokenId]);

  const project = projectId ? state.projects.find((p) => p.id === projectId) : undefined;
  const hasDraft = Object.values(results).some((r) => r.result !== null || r.evidence.length > 0);

  // Keluar dari run: overlay dihentikan tanpa menunggu rekaman (R1.4). No-op bila tidak aktif.
  const closeRun = () => {
    overlayRef.current.stopOverlay().catch(() => undefined);
    onClose();
  };

  const leaveRun = () => {
    if (!hasDraft) {
      closeRun();
      return;
    }
    Alert.alert(t('sc.flow.discardTitle'), t('sc.flow.discardBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('sc.flow.leave'), style: 'destructive', onPress: closeRun },
    ]);
  };

  /** Satu langkah mundur untuk tombol back Android. */
  const stepBack = () => {
    // Selama upload berjalan, tombol back diabaikan (Phase 8, Requirement 13).
    if (uploadBusyRef.current) return;
    switch (step) {
      case 'run':
        leaveRun();
        return;
      case 'review':
        // Review hanya kembali ke edit selama project masih Draft.
        if (project?.status === 'Draft') onChange({ step: 'editor', projectId });
        else onClose();
        return;
      case 'editor':
      case 'import':
      case 'new':
        onClose();
        return;
    }
  };

  // Ref agar listener tunggal selalu memanggil versi stepBack terbaru.
  const stepBackRef = useRef(stepBack);
  stepBackRef.current = stepBack;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      stepBackRef.current();
      return true; // Tombol back tidak pernah menutup aplikasi saat alur terbuka.
    });
    return () => subscription.remove();
  }, []);

  if (step === 'new') {
    return (
      <View style={FILL}>
        <NewProjectScreen
          onCreated={(createdId) => onChange({ step: 'editor', projectId: createdId })}
          onSavedDraft={onClose}
          onCancel={onClose}
        />
      </View>
    );
  }

  if (step === 'import') {
    return (
      <View style={FILL}>
        <ScenarioImportScreen
          onImported={(importedId) => onChange({ step: 'review', projectId: importedId })}
          onSavedDraft={onClose}
          onCancel={onClose}
        />
      </View>
    );
  }

  if (!projectId || !project) {
    return <MissingProject onClose={onClose} />;
  }

  if (step === 'editor') {
    return (
      <View style={FILL}>
        <ScenarioEditorScreen
          projectId={projectId}
          onReview={() => onChange({ step: 'review', projectId })}
          onBack={onClose}
          deleteLocked={isDeleteLocked(flow, projectId)}
        />
      </View>
    );
  }

  if (step === 'review') {
    return (
      <View style={FILL}>
        <ScenarioReviewScreen
          projectId={projectId}
          session={session}
          onBackToEdit={() => onChange({ step: 'editor', projectId })}
          onApproved={() => onChange({ step: 'run', projectId })}
          onClose={onClose}
        />
      </View>
    );
  }

  if (step === 'run') {
    return (
      <View style={FILL}>
        <ScenarioRunScreen
          projectId={projectId}
          results={results}
          onResultsChange={setResults}
          session={session}
          testerDisplayName={testerDisplayName}
          onBusyChange={(busy) => {
            uploadBusyRef.current = busy;
            setOperationBusy('upload', busy);
          }}
          onClose={onClose}
          onBack={stepBack}
        />
      </View>
    );
  }

  return null;
}

function MissingProject({ onClose }: { onClose: () => void }) {
  const { t, tm } = useI18n();
  return (
    <Screen>
      <AppBar title={t('sc.lbl.scenario')} onBack={onClose} backLabel={t('common.back')} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
        <Txt variant="title" style={{ textAlign: 'center' }}>
          {tm(SCENARIO_MESSAGES.projectNotFound)}
        </Txt>
        <Button label={t('sc.flow.backToDashboard')} variant="secondary" onPress={onClose} />
      </View>
    </Screen>
  );
}
