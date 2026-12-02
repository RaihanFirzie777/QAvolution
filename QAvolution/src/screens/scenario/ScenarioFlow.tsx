// src/screens/scenario/ScenarioFlow.tsx
// Phase 4: pengendali alur scenario, dipasang sebagai overlay layar penuh oleh
// MainTabNavigator (Req 1.2, 5.3, 6.1, 7.2, 7.5, 7.6).
//
// - Memilih layar berdasarkan flow.step: new, editor, review, run, confirm.
// - Menyimpan draft hasil run dan finishedAt di state lokal. Draft hanya sampai
//   ke store lewat confirmRun di layar konfirmasi.
// - Mengambil nama tampilan BRIAM sekali saat masuk confirm (fetchDisplayName).
// - BackHandler Android: melangkah satu layar mundur, atau menutup alur.

import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, View } from 'react-native';

import { Button, Screen, Txt } from '../../components/ui';
import { OVERLAY_ENABLED } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import { useRunOverlay } from '../../hooks/useRunOverlay';
import { createDefaultOverlayBridge, createOverlayBridge, resolveOverlayMode } from '../../services/overlay/bridge';
import { removeEvidenceFromDraft } from '../../services/overlay/draftEvidence';
import { fetchDisplayName } from '../../services/profile';
import { isDeleteLocked } from '../../store/deletion';
import { SCENARIO_MESSAGES, scenarioTestCasesForProject } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
import type { Session } from '../../types/session';
import GuidedRunScreen, { type RunDraft } from './GuidedRunScreen';
import NewProjectScreen from './NewProjectScreen';
import RunConfirmationScreen from './RunConfirmationScreen';
import ScenarioEditorScreen from './ScenarioEditorScreen';
import ScenarioReviewScreen from './ScenarioReviewScreen';

export type ScenarioStep = 'new' | 'editor' | 'review' | 'run' | 'confirm';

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
  const [finishedAt, setFinishedAt] = useState<Date | null>(null);
  const [openMessage, setOpenMessage] = useState<string | null>(null);
  const [confirmedRunId, setConfirmedRunId] = useState<string | null>(null);
  const [testerDisplayName, setTesterDisplayName] = useState<string | null>(null);
  const displayNameRequested = useRef(false);
  const mountedRef = useRef(true);

  // Phase 6: mode overlay diputuskan sekali. Hook dipanggil tanpa syarat (aturan hooks), tetapi
  // di luar mode native ia memakai bridge tanpa port, sehingga tidak ada pemanggilan native.
  // Di luar mode native, overlay juga tidak dioper ke GuidedRunScreen (perilaku Phase 4).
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
  const finishingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Nama tampilan diminta sekali, saat pertama kali masuk confirm. Hasil null bila gagal.
  useEffect(() => {
    if (step !== 'confirm' || displayNameRequested.current) return;
    displayNameRequested.current = true;
    fetchDisplayName(session.tokenId)
      .then((name) => {
        if (mountedRef.current) setTesterDisplayName(name);
      })
      .catch(() => {
        // fetchDisplayName tidak melempar; nama tetap null bila terjadi kesalahan lain.
      });
  }, [step, session.tokenId]);

  // Confirm tanpa waktu selesai tidak valid; kembali ke run.
  const confirmWithoutFinish = step === 'confirm' && finishedAt === null;
  useEffect(() => {
    if (confirmWithoutFinish) onChange({ step: 'run', projectId });
  }, [confirmWithoutFinish, projectId, onChange]);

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

  // Urutan berhenti: rekaman dihentikan dan event terakhir diterapkan, overlay disembunyikan,
  // baru lanjut ke konfirmasi.
  const finishRun = async (at: Date) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    try {
      await overlayRef.current.finishRun();
    } catch {
      // finishRun tidak melempar; tetap lanjut ke konfirmasi.
    } finally {
      finishingRef.current = false;
    }
    if (!mountedRef.current) return;
    setFinishedAt(at);
    onChange({ step: 'confirm', projectId });
  };

  /** Satu langkah mundur untuk tombol back Android. */
  const stepBack = () => {
    switch (step) {
      case 'confirm':
        // Setelah run tersimpan, tidak ada jalan kembali ke run.
        if (confirmedRunId !== null) onClose();
        else onChange({ step: 'run', projectId });
        return;
      case 'run':
        leaveRun();
        return;
      case 'review':
        // Review hanya kembali ke edit selama project masih Draft.
        if (project?.status === 'Draft') onChange({ step: 'editor', projectId });
        else onClose();
        return;
      case 'editor':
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
          onBackToEdit={() => onChange({ step: 'editor', projectId })}
          onApproved={(message) => {
            setOpenMessage(message);
            onChange({ step: 'run', projectId });
          }}
        />
      </View>
    );
  }

  if (step === 'run') {
    return (
      <View style={FILL}>
        <GuidedRunScreen
          projectId={projectId}
          results={results}
          onResultsChange={setResults}
          onFinish={(at) => {
            void finishRun(at);
          }}
          initialMessage={openMessage}
          overlay={overlaySetup.native ? overlay : undefined}
          overlaySkipMessage={overlaySetup.skipMessage ?? undefined}
        />
      </View>
    );
  }

  // step === 'confirm'. Saat finishedAt belum ada, efek di atas mengembalikan ke run.
  if (finishedAt === null) return null;
  return (
    <View style={FILL}>
      <RunConfirmationScreen
        projectId={projectId}
        results={results}
        finishedAt={finishedAt}
        session={session}
        testerDisplayName={testerDisplayName}
        onBackToRun={() => stepBack()}
        onRemoveEvidence={(testCaseId, evidenceId) =>
          setResults((prev) => removeEvidenceFromDraft(prev, testCaseId, evidenceId))
        }
        onConfirmed={(runId) => setConfirmedRunId(runId)}
        onClose={onClose}
      />
    </View>
  );
}

function MissingProject({ onClose }: { onClose: () => void }) {
  const { t, tm } = useI18n();
  return (
    <Screen style={{ alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
      <Txt variant="title" style={{ textAlign: 'center' }}>
        {tm(SCENARIO_MESSAGES.projectNotFound)}
      </Txt>
      <Button label={t('sc.flow.backToDashboard')} variant="secondary" onPress={onClose} />
    </Screen>
  );
}
