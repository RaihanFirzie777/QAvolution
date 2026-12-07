import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBar, Button, ErrorText, Field, Input, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { haptic } from '../utils/haptics';
import type { AuthStep } from '../services/briam';
import {
  createBriamVerifier,
  VERIFY_MESSAGES,
  type StartResult,
} from '../services/briamVerify';
import {
  createAttemptStore,
  isBlocked,
  recordFailure,
  emptyAttempts,
} from '../utils/verifyAttempts';
import { attemptsKey } from '../utils/patLock';
import { useBackClosable } from '../navigation/OverlayStack';

// Gerbang password + OTP sebelum PAT Confluence diganti atau dihapus (Phase 5, Requirement 3, 4, 8).
// Modal hanya memanggil onVerified setelah verifikasi BRIAM berhasil. Password dan OTP
// hanya ada di state komponen dan dikosongkan setelah setiap pemanggilan.
// PAT tersimpan tidak pernah ditampilkan di sini.

export type PatGatePurpose = 'replace' | 'delete';

// Layanan PAT yang dijaga gerbang ini. Hanya memengaruhi teks tujuan di layar.
export type PatGateTarget = 'confluence' | 'jira';

export type PatGateModalProps = {
  visible: boolean;
  personalNumber: string;
  purpose: PatGatePurpose;
  /** Default 'confluence'. Menentukan kalimat tujuan: "untuk menghapus PAT Jira", dst. */
  target?: PatGateTarget;
  /**
   * Default true: password lalu OTP (Phase 5). False: password saja, tanpa OTP (Req 71.2).
   * Pada mode false, tantangan OTP yang diminta BRIAM dibuang tanpa diselesaikan, karena
   * password yang benar sudah cukup untuk melanjutkan. Tantangan itu belum punya sesi SSO.
   */
  requireOtp?: boolean;
  onVerified: () => void;
  onCancel: () => void;
};

// Penanda pesan lokal; ditampilkan lewat t('gate.cooldown'). Pesan lain dari service lewat tm().
const COOLDOWN_MESSAGE = 'gate.cooldown';

const verifier = createBriamVerifier();
const attemptStore = createAttemptStore(AsyncStorage);

type Stage = 'password' | 'otp';

export default function PatGateModal({
  visible,
  personalNumber,
  purpose,
  target = 'confluence',
  requireOtp = true,
  onVerified,
  onCancel,
}: PatGateModalProps) {
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState<Stage>('password');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [challenge, setChallenge] = useState<AuthStep | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Naik setiap kali dialog ditutup, sehingga hasil permintaan yang masih berjalan
  // tidak memanggil onVerified setelah pengguna membatalkan.
  const runRef = useRef(0);

  function resetAll() {
    setStage('password');
    setPassword('');
    setOtp('');
    setChallenge(null);
    setBusy(false);
    setMessage(null);
  }

  // Saat dibuka: bersihkan state, lalu tampilkan masa tunggu bila masih berlaku.
  // Saat ditutup: hapus semua input dan tantangan OTP.
  useEffect(() => {
    if (!visible) {
      runRef.current += 1;
      resetAll();
      return;
    }
    resetAll();
    let active = true;
    if (attemptsKey(personalNumber) !== null) {
      attemptStore
        .load(personalNumber)
        .then((s) => {
          if (active && isBlocked(s, Date.now())) setMessage(COOLDOWN_MESSAGE);
        })
        .catch(() => {
          /* abaikan: batas dicek ulang saat pengiriman */
        });
    }
    return () => {
      active = false;
    };
    // resetAll hanya memakai setter state yang stabil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, personalNumber]);

  // Saat komponen dilepas: hapus password, OTP, dan tantangan dari memori.
  useEffect(() => {
    return () => {
      runRef.current += 1;
      setPassword('');
      setOtp('');
      setChallenge(null);
    };
  }, []);

  function handleCancel() {
    runRef.current += 1;
    resetAll();
    onCancel();
  }

  // Back Android menutup gerbang ini lebih dulu (Req 8.2). Memakai handleCancel yang sama
  // dengan onRequestClose, sehingga input password dan OTP tetap dibersihkan.
  useBackClosable(visible, handleCancel);

  async function markVerified(run: number) {
    // Verifikasi berhasil: hitungan gagal direset. Kegagalan simpan tidak membatalkan hasil.
    await attemptStore.save(personalNumber, emptyAttempts()).catch(() => {});
    if (run !== runRef.current) return;
    setChallenge(null);
    onVerified();
  }

  async function submitPassword() {
    if (busy || password === '') return;
    const run = runRef.current;
    setBusy(true);
    setMessage(null);
    try {
      const now = Date.now();
      const current = await attemptStore.load(personalNumber);
      if (isBlocked(current, now)) {
        setMessage(COOLDOWN_MESSAGE);
        return;
      }
      // Tidak ada permintaan ke BRIAM bila Personal Number tidak valid (batas tidak bisa disimpan).
      if (attemptsKey(personalNumber) === null) {
        setMessage(VERIFY_MESSAGES.network);
        return;
      }

      const r: StartResult = await verifier.start(personalNumber, password);
      if (run !== runRef.current) return;

      if (!r.ok) {
        if (r.reason === 'wrong_password') {
          const next = recordFailure(current, now);
          await attemptStore.save(personalNumber, next);
          if (run !== runRef.current) return;
          setMessage(isBlocked(next, now) ? COOLDOWN_MESSAGE : VERIFY_MESSAGES.wrong_password);
        } else {
          setMessage(VERIFY_MESSAGES.network);
        }
        return;
      }

      if (r.stage === 'otp' && requireOtp) {
        setChallenge(r.challenge);
        setStage('otp');
        return;
      }
      // Password saja (requireOtp false): tantangan OTP dibuang. Belum ada token SSO yang perlu diakhiri.
      await markVerified(run);
    } catch {
      if (run === runRef.current) setMessage(VERIFY_MESSAGES.network);
    } finally {
      setPassword('');
      if (run === runRef.current) setBusy(false);
    }
  }

  async function submitOtp() {
    if (busy || otp === '' || challenge === null) return;
    const run = runRef.current;
    setBusy(true);
    setMessage(null);
    try {
      const current = await attemptStore.load(personalNumber);
      if (isBlocked(current, Date.now())) {
        setChallenge(null);
        setStage('password');
        setMessage(COOLDOWN_MESSAGE);
        return;
      }

      const r = await verifier.finish(challenge, otp);
      if (run !== runRef.current) return;

      if (r.ok) {
        await markVerified(run);
        return;
      }
      // Kode OTP salah tidak mengubah hitungan password. Pengguna bisa mencoba lagi dengan kode baru.
      setMessage(VERIFY_MESSAGES[r.reason]);
    } catch {
      if (run === runRef.current) setMessage(VERIFY_MESSAGES.network);
    } finally {
      setOtp('');
      if (run === runRef.current) setBusy(false);
    }
  }

  // Umpan balik getar saat ada pesan kegagalan baru.
  useEffect(() => {
    if (message !== null) haptic.error();
  }, [message]);

  const isPassword = stage === 'password';
  const canSubmit = !busy && (isPassword ? password !== '' : otp !== '');
  const shownMessage = message === null ? null : message === COOLDOWN_MESSAGE ? t(COOLDOWN_MESSAGE) : tm(message);
  const purposeText = t(
    target === 'jira'
      ? purpose === 'replace'
        ? 'gate.purpose.jiraReplace'
        : 'gate.purpose.jiraDelete'
      : `gate.purpose.${purpose}`,
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={handleCancel}
    >
      {/* Panel dijangkar ke bawah. Di Android, behavior "height" menaikkan panel saat keyboard muncul,
          supaya field password tetap terlihat (Req 71.4). */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.overlay }}
      >
        <Pressable
          style={{ flex: 1 }}
          onPress={handleCancel}
          accessible={false}
          importantForAccessibility="no"
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderColor: c.line,
            borderWidth: 1,
            borderBottomWidth: 0,
            paddingHorizontal: 20,
            paddingTop: 20,
            paddingBottom: insets.bottom + 20,
            gap: 12,
          }}
        >
          {/* Tombol back kiri atas: sama dengan "Batal" dan onRequestClose (handleCancel). */}
          <View style={{ marginHorizontal: -20, marginTop: -20 }}>
            <AppBar
              title={t('gate.title')}
              onBack={handleCancel}
              backLabel={t('common.back')}
              border={false}
              safeTop={false}
            />
          </View>

          <Txt variant="sub">
            {isPassword
              ? t('gate.askPassword', { purpose: purposeText })
              : t('gate.askOtp')}
          </Txt>

          {isPassword ? (
            <Field label={t('gate.password')}>
              <Input
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={submitPassword}
                editable={!busy}
                secureTextEntry
                autoCorrect={false}
                autoCapitalize="none"
                autoComplete="off"
                textContentType="none"
                returnKeyType="go"
                placeholder={t('gate.passwordPlaceholder')}
                accessibilityLabel={t('gate.password')}
              />
            </Field>
          ) : (
            <Field label={t('gate.otp')}>
              <Input
                value={otp}
                onChangeText={setOtp}
                onSubmitEditing={submitOtp}
                editable={!busy}
                secureTextEntry
                keyboardType="number-pad"
                autoCorrect={false}
                autoCapitalize="none"
                autoComplete="off"
                textContentType="none"
                returnKeyType="go"
                placeholder={t('gate.otp')}
                accessibilityLabel={t('gate.otp')}
              />
            </Field>
          )}

          {shownMessage !== null ? (
            <View accessibilityLiveRegion="polite">
              <ErrorText text={shownMessage} />
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              label={t('gate.cancel')}
              onPress={handleCancel}
            />
            <Button
              style={{ flex: 1 }}
              label={isPassword ? t('gate.next') : t('gate.verify')}
              onPress={isPassword ? submitPassword : submitOtp}
              disabled={!canSubmit}
              loading={busy}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
