import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';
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

export type PatGateModalProps = {
  visible: boolean;
  personalNumber: string;
  purpose: PatGatePurpose;
  onVerified: () => void;
  onCancel: () => void;
};

const COOLDOWN_MESSAGE = 'Terlalu banyak percobaan, coba lagi nanti';

const PURPOSE_TEXT: Record<PatGatePurpose, string> = {
  replace: 'untuk mengganti PAT Confluence',
  delete: 'untuk menghapus PAT Confluence',
};

const verifier = createBriamVerifier();
const attemptStore = createAttemptStore(AsyncStorage);

type Stage = 'password' | 'otp';

export default function PatGateModal({
  visible,
  personalNumber,
  purpose,
  onVerified,
  onCancel,
}: PatGateModalProps) {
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

      if (r.stage === 'otp') {
        setChallenge(r.challenge);
        setStage('otp');
        return;
      }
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

  const isPassword = stage === 'password';
  const canSubmit = !busy && (isPassword ? password !== '' : otp !== '');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.accent2} />
            <Text style={styles.title} accessibilityRole="header">
              Verifikasi BRIAM
            </Text>
          </View>

          <Text style={styles.subtitle}>
            {isPassword
              ? `Masukkan password BRIAM ${PURPOSE_TEXT[purpose]}.`
              : 'Masukkan kode OTP dari authenticator Anda.'}
          </Text>

          {isPassword ? (
            <>
              <Text style={styles.label}>Password BRIAM</Text>
              <TextInput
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
                placeholder="Password"
                placeholderTextColor={colors.muted}
                style={styles.input}
                accessibilityLabel="Password BRIAM"
              />
            </>
          ) : (
            <>
              <Text style={styles.label}>Kode OTP</Text>
              <TextInput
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
                placeholder="Kode OTP"
                placeholderTextColor={colors.muted}
                style={styles.input}
                accessibilityLabel="Kode OTP"
              />
            </>
          )}

          {message !== null ? (
            <Text style={styles.message} accessibilityLiveRegion="polite">
              {message}
            </Text>
          ) : null}

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleCancel}
              accessibilityRole="button"
              accessibilityLabel="Batal"
              style={({ pressed }) => [styles.secondaryBtn, styles.flex, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryText}>Batal</Text>
            </Pressable>
            <Pressable
              onPress={isPassword ? submitPassword : submitOtp}
              disabled={!canSubmit}
              accessibilityRole="button"
              accessibilityLabel={isPassword ? 'Lanjut' : 'Verifikasi'}
              accessibilityState={{ disabled: !canSubmit, busy }}
              style={({ pressed }) => [
                styles.primaryBtn,
                styles.flex,
                (pressed || !canSubmit) && styles.pressed,
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={colors.accent2} />
              ) : (
                <Text style={styles.primaryText}>{isPassword ? 'Lanjut' : 'Verifikasi'}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(6,19,48,0.85)',
  },
  sheet: {
    backgroundColor: colors.bg2,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 8, marginBottom: 12 },
  label: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  input: {
    backgroundColor: colors.inputBg,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  message: { color: colors.danger, fontSize: 13, marginTop: 10 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: 'rgba(34,211,238,0.12)',
  },
  primaryText: { color: colors.accent2, fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
  },
  secondaryText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
});
