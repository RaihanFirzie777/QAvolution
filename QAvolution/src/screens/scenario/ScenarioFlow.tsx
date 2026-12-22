// src/screens/scenario/ScenarioFlow.tsx
// Phase 4: pengendali alur scenario, dipasang sebagai layar penuh di atas tab oleh
// MainTabNavigator (Req 1.2, 5.3, 6.1, 7.2, 7.5, 7.6).
//
// - Memilih layar berdasarkan flow.step: new, import, shareImport (Collab - Join Project), restoreImport (Restore From SC Page, Creator), editor, review, run.
// - Draft hasil run dibaca dari store saat project dibuka dan disimpan ke store setiap status
//   atau evidence berubah (saveRunDraft, Phase 9 Req 10.1). Keluar dari run tidak menghapus draft.
//   Status Completed tidak diubah di sini; hanya tombol "Tandai selesai" yang melakukannya.
// - Mengambil nama tampilan BRIAM sekali saat masuk run (fetchDisplayName).
// - Phase 8 (D3): step run merender ScenarioRunScreen.
// - BackHandler Android: melangkah satu layar mundur, atau menutup alur.

import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { AppBar, Button, Screen, Txt } from '../../components/ui';
import ScCreatedDialog from '../../components/ScCreatedDialog';
import { useSnackbar } from '../../components/SnackbarProvider';
import { PRODUCT_APPS } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import { openProductApp } from '../../services/openApp';
import { fetchDisplayName } from '../../services/profile';
import { isDeleteLocked } from '../../store/deletion';
import { SCENARIO_MESSAGES } from '../../store/scenario';
import { savedResultsOf } from '../../store/projectProgress';
import { useStore } from '../../store/StoreProvider';
import type { Session } from '../../types/session';
import type { AppState } from '../../types/workspace';
import { setOperationBusy } from '../../utils/operationBusy';
import { runBackTarget } from '../../navigation/scenarioBack';
import NewProjectScreen from './NewProjectScreen';
import ScenarioEditorScreen from './ScenarioEditorScreen';
import ScenarioImportScreen from './ScenarioImportScreen';
import ScenarioReviewScreen from './ScenarioReviewScreen';
import ScenarioShareImportScreen from './ScenarioShareImportScreen';
import ScenarioRunScreen, { type RunDraft } from './ScenarioRunScreen';

export type ScenarioStep = 'new' | 'import' | 'shareImport' | 'restoreImport' | 'editor' | 'review' | 'run';

/**
 * fromGenerate: run dibuka tepat setelah generate (persetujuan review) berhasil. Back dari run
 * kembali ke Dashboard (Req 67.1). scChoice: dialog pilihan setelah halaman SC dibuat masih
 * perlu ditampilkan. Disimpan di state flow agar tidak hilang saat layar di-remount.
 */
export type ScenarioFlowState = {
  step: ScenarioStep;
  projectId: string | null;
  fromGenerate?: boolean;
  scChoice?: boolean;
  /**
   * Asal alur. 'workspace': menutup editor atau review kembali ke tab Workspace.
   * 'dashboard': run dibuka dari My scenarios; back dari run menutup alur ke Dashboard (Req 116).
   */
  from?: 'workspace' | 'dashboard';
};

export type ScenarioFlowProps = {
  flow: ScenarioFlowState;
  session: Session;
  onChange: (next: ScenarioFlowState) => void;
  /** Menutup alur dan kembali ke tab Dashboard. */
  onClose: () => void;
  /** Menutup alur dan membuka Detail_Project project ini di tab Workspace. Dipakai saat keluar dari run. */
  onOpenProject: (projectId: string) => void;
};

const FILL = { flex: 1 } as const;

/** Draft tersimpan project dalam bentuk kunci id test case. Kosong bila tidak ada projectId. */
function draftOf(state: AppState, projectId: string | null): RunDraft {
  const draft: RunDraft = {};
  if (!projectId) return draft;
  for (const r of savedResultsOf(state, projectId)) draft[r.scenarioTestCaseId] = r;
  return draft;
}

export default function ScenarioFlow({ flow, session, onChange, onClose, onOpenProject }: ScenarioFlowProps) {
  const { state, saveRunDraft } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  const { step, projectId } = flow;

  // Pilihan setelah halaman SC dibuat (Requirement 24). Muncul sekali per pembuatan SC, di layar run.
  // Disimpan di state flow, bukan state lokal: layar ini di-remount saat step berganti review -> run.
  const scChoiceOpen = flow.scChoice === true;
  const closeScChoice = () => onChange({ ...flow, scChoice: false });

  // Draft dibaca dari store (Req 10.1) dan dibaca ulang bila projectId berganti.
  const [results, setResults] = useState<RunDraft>(() => draftOf(state, projectId));
  const loadedProjectRef = useRef(projectId);
  useEffect(() => {
    if (loadedProjectRef.current === projectId) return;
    loadedProjectRef.current = projectId;
    setResults(draftOf(state, projectId));
  }, [projectId, state]);

  // Setiap perubahan draft juga disimpan ke store, sehingga tetap ada saat user keluar dari run.
  const handleResultsChange = (next: RunDraft) => {
    setResults(next);
    if (projectId) saveRunDraft(projectId, Object.values(next));
  };
  const [testerDisplayName, setTesterDisplayName] = useState<string | null>(null);
  const displayNameRequested = useRef(false);
  const mountedRef = useRef(true);

  const uploadBusyRef = useRef(false);
  const runBackGuardRef = useRef<(() => boolean) | null>(null);
  const registerRunBackGuard = React.useCallback((guard: (() => boolean) | null) => {
    runBackGuardRef.current = guard;
  }, []);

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

  // Keluar dari run: draft hasil sudah tersimpan di store, jadi tidak ada dialog buang draft.
  // Run setelah generate kembali ke Dashboard (Req 67.1). Run lain kembali ke Detail_Project
  // project ini (Req 44.4).
  const closeRun = () => {
    if (projectId && runBackTarget({ fromGenerate: flow.fromGenerate, from: flow.from }) === 'projectDetail') onOpenProject(projectId);
    else onClose();
  };

  /** Satu langkah mundur untuk tombol back Android. */
  const stepBack = () => {
    // Selama upload berjalan, tombol back diabaikan (Phase 8, Requirement 13).
    if (uploadBusyRef.current) return;
    // Di run, penjaga milik ScenarioRunScreen menangani status TC yang belum dikirim (Requirement 105).
    // Bila ia mengembalikan true, back sudah ditangani (pop-up tampil atau ditahan).
    if (step === 'run' && runBackGuardRef.current?.() === true) return;
    // Back saat pilihan SC terbuka ikut keluar dari run setelah generate (Req 67.1).
    if (scChoiceOpen) {
      closeRun();
      return;
    }
    switch (step) {
      case 'run':
        closeRun();
        return;
      case 'review':
        // Review hanya kembali ke edit selama project masih Draft.
        if (project?.status === 'Draft') onChange({ step: 'editor', projectId });
        else onClose();
        return;
      case 'editor':
      case 'import':
      case 'shareImport':
      case 'restoreImport':
      case 'new':
        onClose();
        return;
    }
  };

  // Phase 11 (Requirement 8.5, 8.6): setelah import dari link, project yang dibuat (atau yang sudah ada)
  // dibuka. Approved langsung ke testing, Draft ke editor, Completed ke Detail project.
  const openSharedProject = (openedId: string) => {
    const opened = state.projects.find((p) => p.id === openedId);
    if (opened?.status === 'Draft') onChange({ step: 'editor', projectId: openedId });
    else if (opened?.status === 'Completed') onOpenProject(openedId);
    else onChange({ step: 'run', projectId: openedId, from: 'dashboard' });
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
          session={session}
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
          session={session}
          onImported={(importedId) => onChange({ step: 'review', projectId: importedId })}
          onSavedDraft={onClose}
          onCancel={onClose}
        />
      </View>
    );
  }

  if (step === 'shareImport' || step === 'restoreImport') {
    return (
      <View style={FILL}>
        <ScenarioShareImportScreen
          session={session}
          mode={step === 'restoreImport' ? 'restore' : 'collab'}
          onOpened={(openedId, existing) =>
            // Project baru selalu Approved: langsung ke testing. Project yang sudah ada dibuka sesuai statusnya.
            existing ? openSharedProject(openedId) : onChange({ step: 'run', projectId: openedId, from: 'dashboard' })
          }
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
          onApproved={(_openMessage, scCreated, scLinked) => {
            onChange({ step: 'run', projectId, fromGenerate: true, scChoice: scCreated });
            if (scCreated) snackbar.show(t('sc.snack.scPageCreated'));
            else if (scLinked) snackbar.show(t('sc.snack.scLinkedExisting'));
          }}
          onClose={onClose}
        />
      </View>
    );
  }

  if (step === 'run') {
    // Requirement 24.3: buka produk memakai openProductApp. Pilihan ditutup sebelum aplikasi dibuka.
    const openProductFromChoice = async () => {
      closeScChoice();
      const app = PRODUCT_APPS.find((a) => a.id === project.productId);
      if (!app) return;
      const opened = await openProductApp(app);
      if (!opened.ok) snackbar.show(tm(opened.message));
    };
    return (
      <View style={FILL}>
        <ScCreatedDialog
          visible={scChoiceOpen}
          onStay={closeScChoice}
          onOpenProduct={openProductFromChoice}
          onBack={closeRun}
        />
        <ScenarioRunScreen
          projectId={projectId}
          results={results}
          onResultsChange={handleResultsChange}
          session={session}
          testerDisplayName={testerDisplayName}
          onBusyChange={(busy) => {
            uploadBusyRef.current = busy;
            setOperationBusy('upload', busy);
          }}
          onClose={closeRun}
          onBack={stepBack}
          onRegisterBackGuard={registerRunBackGuard}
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
