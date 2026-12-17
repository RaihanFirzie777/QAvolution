// Phase 10 Part 3 (revisi) task 11.4: kerangka Defect_Wizard (Info, Review, Kirim).
// Requirement 11.1 sampai 11.4 dan 12.2. Layar penuh (Modal) yang terdaftar di tumpukan overlay lewat
// BackGuard + useBackClosable, sehingga back sistem menutupnya lebih dulu sebelum pindah tab. Back mengikuti
// wizardBack(step, busy). Kelompok selalu dibaca dari store (defectGroupById) agar Review dan Kirim melihat
// data terbaru setelah saveDefectGroup dan markDefectCreated. Aturan murni ada di utils/defectWizard.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppBar, Content, Notice, TextButton, Txt } from '../ui';
import ModalFrame from './ModalFrame';
import { useConfirmDialog } from '../useConfirmDialog';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { defectGroupById } from '../../store/defectGroups';
import { useStore } from '../../store/StoreProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { hasJiraKey, type DefectGroup } from '../../utils/defectGroup';
import { WIZARD_STEPS, wizardBack, wizardStepState, type WizardStep } from '../../utils/defectWizard';
import { setOperationBusy } from '../../utils/operationBusy';
import DefectInfoStep, { type DefectInfoCreated } from './DefectInfoStep';
import DefectReviewStep from './DefectReviewStep';
import DefectSendStep from './DefectSendStep';

export type DefectWizardProps = {
  visible: boolean;
  /** PN user login, untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  /** Bila ada: buka langkah Review untuk kelompok itu (lanjut draft, Req 12.2). */
  groupId?: string | null;
  /** changed = true bila ada kelompok disimpan atau tiket dibuat selama wizard terbuka. */
  onClose: (changed: boolean) => void;
};

/** Nama penanda operationBusy selama wizard sibuk (sama dengan modal defect lama). */
export const DEFECT_WIZARD_BUSY_NAME = 'defect';

/**
 * Mendaftar ke tumpukan overlay. closeTop() menghapus entri sebelum memanggil onBack, jadi bila wizard
 * tidak ditutup (pindah langkah, sibuk, atau menunggu konfirmasi) induk mengganti `key` agar entri didaftarkan lagi.
 */
function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

function createdCount(group: DefectGroup | null): number {
  return group === null ? 0 : group.defects.filter(hasJiraKey).length;
}

export default function DefectWizard({ visible, personalNumber, groupId, onClose }: DefectWizardProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { state, loading, saveDefectGroup } = useStore();
  const { confirm, dialog } = useConfirmDialog();

  const [step, setStep] = useState<WizardStep>(groupId ? 'review' : 'info');
  const [activeId, setActiveId] = useState<string | null>(groupId ?? null);
  // Salinan terakhir yang disimpan wizard, hanya dipakai bila store belum memuatnya.
  const [localGroup, setLocalGroup] = useState<DefectGroup | null>(null);
  const [infoBusy, setInfoBusy] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [infoDirty, setInfoDirty] = useState(false);
  const [importInfo, setImportInfo] = useState<DefectInfoCreated | null>(null);
  const [guardKey, setGuardKey] = useState(0);
  const [session, setSession] = useState(0);

  const changedRef = useRef(false);
  const baselineRef = useRef<{ id: string; created: number } | null>(null);
  const closingRef = useRef(false);

  // Setiap kali dibuka: sesi baru. Dengan groupId langsung ke Review (Req 12.2). Disesuaikan saat render
  // (bukan di effect) agar effect dan langkah anak tidak melihat state sesi sebelumnya.
  const openKey = visible ? `open:${groupId ?? ''}` : null;
  const [seenOpenKey, setSeenOpenKey] = useState<string | null>(null);
  if (openKey !== seenOpenKey) {
    setSeenOpenKey(openKey);
    if (openKey !== null) {
      setStep(groupId ? 'review' : 'info');
      setActiveId(groupId ?? null);
      setLocalGroup(null);
      setInfoBusy(false);
      setSendBusy(false);
      setInfoDirty(false);
      setImportInfo(null);
      setSession((s) => s + 1);
      changedRef.current = false;
      baselineRef.current = null;
      closingRef.current = false;
    }
  }

  const storeGroup = activeId !== null ? defectGroupById(state, activeId) : null;
  const group: DefectGroup | null = storeGroup ?? (localGroup !== null && localGroup.id === activeId ? localGroup : null);

  const busy = visible && (infoBusy || sendBusy);
  const busyRef = useRef(false);
  busyRef.current = busy;

  // Penundaan sesi selama sibuk; dilepas saat selesai, saat ditutup, atau saat unmount.
  useEffect(() => {
    if (!busy) return;
    setOperationBusy(DEFECT_WIZARD_BUSY_NAME, true);
    return () => setOperationBusy(DEFECT_WIZARD_BUSY_NAME, false);
  }, [busy]);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    onClose(changedRef.current);
  }, [onClose]);

  // Tiket yang dibuat di langkah Kirim (markDefectCreated) juga dihitung sebagai perubahan.
  useEffect(() => {
    if (group === null) return;
    const now = createdCount(group);
    const base = baselineRef.current;
    if (base === null || base.id !== group.id) {
      baselineRef.current = { id: group.id, created: now };
      return;
    }
    if (now > base.created) changedRef.current = true;
  }, [group]);

  // Kelompok tidak ditemukan (groupId salah atau terhapus): tutup tanpa menunggu data yang tidak ada.
  useEffect(() => {
    if (!visible || loading || activeId === null || group !== null) return;
    close();
  }, [visible, loading, activeId, group, close]);

  const handleCreate = useCallback(
    (created: DefectGroup, info: DefectInfoCreated) => {
      saveDefectGroup(created);
      changedRef.current = true;
      setLocalGroup(created);
      setActiveId(created.id);
      setInfoDirty(false);
      setImportInfo(info.skipped > 0 || info.duplicates > 0 ? info : null);
      setStep('review');
    },
    [saveDefectGroup],
  );

  const handleChange = useCallback(
    (next: DefectGroup) => {
      // Simpan otomatis setiap perubahan Review (Req 5.6).
      saveDefectGroup(next);
      changedRef.current = true;
      setLocalGroup(next);
    },
    [saveDefectGroup],
  );

  const goStep = (next: WizardStep) => {
    setImportInfo(null); // info impor hanya tampil sekali, saat pertama masuk Review
    setStep(next);
  };

  /** Back sistem, tombol back AppBar, dan onRequestClose (Req 11.2 sampai 11.4). */
  const handleBack = () => {
    const action = wizardBack(step, busyRef.current);
    if (action === 'close') {
      if (step === 'info' && activeId === null && infoDirty) {
        confirm({
          title: t('defect.wiz.shell.discard.title'),
          message: t('defect.wiz.shell.discard.message'),
          confirmLabel: t('defect.wiz.shell.discard.confirm'),
          cancelLabel: t('defect.wiz.shell.discard.keep'),
          tone: 'danger',
          onConfirm: close,
        });
        setGuardKey((k) => k + 1);
        return;
      }
      close();
      return;
    }
    if (action === 'review') goStep('review');
    // 'stay' atau pindah langkah: entri overlay didaftarkan lagi.
    setGuardKey((k) => k + 1);
  };

  const renderHeader = () => (
    <View
      accessibilityRole="progressbar"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: c.line,
        backgroundColor: c.surface,
      }}
    >
      {WIZARD_STEPS.map((s, i) => {
        const st = wizardStepState(s, step);
        const label = t(`defect.wiz.shell.step.${s}`);
        const vars = { n: i + 1, total: WIZARD_STEPS.length, label };
        const on = st === 'active';
        return (
          <React.Fragment key={s}>
            {i > 0 ? <View style={{ flex: 1, height: 1, backgroundColor: st === 'todo' ? c.line : c.brand }} /> : null}
            <View
              accessible
              accessibilityLabel={on ? t('defect.wiz.shell.step.a11yActive', vars) : t('defect.wiz.shell.step.a11y', vars)}
              accessibilityState={{ selected: on }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: st === 'todo' ? c.surface2 : on ? c.brand : c.brandTint,
                }}
              >
                {st === 'done' ? (
                  <Ionicons name="checkmark" size={14} color={c.brand} />
                ) : (
                  <Txt variant="small" color={on ? c.onBrand : c.ink3}>
                    {String(i + 1)}
                  </Txt>
                )}
              </View>
              <Txt variant={on ? 'rowTitle' : 'small'} color={st === 'todo' ? c.ink3 : undefined}>
                {label}
              </Txt>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );

  const renderBody = () => {
    if (step === 'info' || group === null) {
      if (activeId !== null) return null; // menunggu store atau segera ditutup
      return (
        <DefectInfoStep
          key={`info-${session}`}
          personalNumber={personalNumber}
          onBusyChange={setInfoBusy}
          onDirtyChange={setInfoDirty}
          onCreate={handleCreate}
        />
      );
    }
    if (step === 'review') {
      return (
        <View style={{ gap: 12 }}>
          {importInfo !== null ? (
            <View style={{ gap: 4 }}>
              {importInfo.skipped > 0 ? (
                <Notice tone="warn" icon="information-circle-outline" text={t('defect.wiz.shell.skipped', { n: importInfo.skipped })} />
              ) : null}
              {importInfo.duplicates > 0 ? (
                <Notice
                  tone="warn"
                  icon="information-circle-outline"
                  text={t('defect.wiz.shell.duplicates', { n: importInfo.duplicates })}
                />
              ) : null}
              <TextButton label={t('defect.wiz.shell.dismiss')} tone="muted" onPress={() => setImportInfo(null)} />
            </View>
          ) : null}
          <DefectReviewStep
            key={`review-${session}-${group.id}`}
            group={group}
            onChange={handleChange}
            onNext={() => goStep('send')}
            disabled={busy}
            personalNumber={personalNumber}
          />
        </View>
      );
    }
    return (
      <DefectSendStep
        key={`send-${session}-${group.id}`}
        group={group}
        personalNumber={personalNumber}
        onBusyChange={setSendBusy}
        onBack={() => {
          if (!busyRef.current) goStep('review');
        }}
        onFinish={close}
      />
    );
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={handleBack}>
      {visible ? <BackGuard key={guardKey} onBack={handleBack} /> : null}
      <ModalFrame>
        <AppBar
          title={t('defect.wiz.shell.title')}
          subtitle={group !== null ? group.title : undefined}
          onBack={handleBack}
          backLabel={t('defect.wiz.shell.back')}
        />
        {renderHeader()}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          {visible ? <Content keyboardShouldPersistTaps="handled">{renderBody()}</Content> : null}
        </KeyboardAvoidingView>
        {dialog}
      </ModalFrame>
    </Modal>
  );
}
