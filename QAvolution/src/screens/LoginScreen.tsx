import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';
import { AuthStep, BriamError, submitCredentials, submitOtp } from '../services/briam';
import { saveSession, Session } from '../utils/tokenStorage';
import { MOCK_CREDENTIALS, USE_MOCK_BRIAM } from '../constants/config';

type Props = { onLoggedIn: (s: Session) => void };

export default function LoginScreen({ onLoggedIn }: Props) {
  const [personalNumber, setPersonalNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [session, setSession] = useState<AuthStep | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pwRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const finish = async (tokenId: string) => {
    const s: Session = { personalNumber: personalNumber.trim(), tokenId, loginAt: new Date().toISOString() };
    await saveSession(s);
    setPassword('');
    onLoggedIn(s);
  };

  const handleCredentials = async () => {
    if (!personalNumber.trim() || !password) {
      setError('Personal Number dan Password wajib diisi.');
      return;
    }
    Keyboard.dismiss();
    setError(null);
    setLoading(true);
    try {
      const res = await submitCredentials(personalNumber.trim(), password);
      if (res.status === 'otp_required') {
        setSession(res.session);
        setStep('otp');
      } else {
        await finish(res.result.tokenId);
      }
    } catch (e) {
      setError(e instanceof BriamError ? e.message : 'Terjadi kesalahan. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtp = async () => {
    if (!/^\d{6}$/.test(otp) || !session) {
      setError('Masukkan 6 digit kode OTP dari authenticator.');
      return;
    }
    Keyboard.dismiss();
    setError(null);
    setLoading(true);
    try {
      const res = await submitOtp(session, otp);
      await finish(res.tokenId);
    } catch (e) {
      setError(e instanceof BriamError ? e.message : 'Terjadi kesalahan. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const backToCredentials = () => {
    setStep('credentials');
    setSession(null);
    setOtp('');
    setError(null);
  };

  return (
    <LinearGradient colors={[colors.bg1, colors.bg2, colors.bg3]} style={styles.fill}>
      {/* dekorasi lingkaran */}
      <View style={[styles.blob, { top: -80, right: -60, backgroundColor: colors.accent, opacity: 0.18 }]} />
      <View style={[styles.blob, { bottom: -100, left: -80, backgroundColor: colors.accent2, opacity: 0.14, width: 300, height: 300 }]} />

      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Logo & judul */}
          <View style={styles.header}>
            <LinearGradient colors={[colors.accent2, colors.accent]} style={styles.logo}>
              <Ionicons name="shield-checkmark" size={42} color="#06224F" />
            </LinearGradient>
            <Text style={styles.title}>
              QA<Text style={{ color: colors.accent2 }}>volution</Text>
            </Text>
            <Text style={styles.subtitle}>Masuk dengan akun BRIAM Anda</Text>
          </View>

          {/* Kartu login */}
          <View style={styles.card}>
            {step === 'credentials' ? (
              <>
                <Text style={styles.label}>Personal Number</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="person-outline" size={20} color={colors.muted} />
                  <TextInput
                    style={styles.input}
                    value={personalNumber}
                    onChangeText={setPersonalNumber}
                    placeholder="Contoh: 00123456"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="number-pad"
                    returnKeyType="next"
                    onSubmitEditing={() => pwRef.current?.focus()}
                    editable={!loading}
                  />
                </View>

                <Text style={styles.label}>Password</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="lock-closed-outline" size={20} color={colors.muted} />
                  <TextInput
                    ref={pwRef}
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Password"
                    placeholderTextColor={colors.muted}
                    secureTextEntry={!showPw}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="go"
                    onSubmitEditing={handleCredentials}
                    editable={!loading}
                  />
                  <Pressable onPress={() => setShowPw((v) => !v)} hitSlop={10}>
                    <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <View style={styles.otpIcon}>
                  <Ionicons name="keypad-outline" size={28} color={colors.accent2} />
                </View>
                <Text style={styles.otpTitle}>Verifikasi OTP</Text>
                <Text style={styles.otpDesc}>
                  Buka aplikasi authenticator Anda dan masukkan 6 digit kode untuk{' '}
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{personalNumber}</Text>.
                </Text>
                <TextInput
                  style={styles.otpInput}
                  value={otp}
                  onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  placeholderTextColor={colors.muted}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus
                  textContentType="oneTimeCode"
                  editable={!loading}
                  onSubmitEditing={handleOtp}
                />
              </>
            )}

            {error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color={colors.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Pressable
              onPress={step === 'credentials' ? handleCredentials : handleOtp}
              disabled={loading}
              style={({ pressed }) => [{ opacity: pressed || loading ? 0.8 : 1 }]}
            >
              <LinearGradient
                colors={[colors.accent2, colors.accent]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.button}
              >
                {loading ? (
                  <ActivityIndicator color="#06224F" />
                ) : (
                  <Text style={styles.buttonText}>{step === 'credentials' ? 'Lanjut' : 'Verifikasi & Masuk'}</Text>
                )}
              </LinearGradient>
            </Pressable>

            {step === 'otp' && (
              <Pressable onPress={backToCredentials} disabled={loading} style={styles.back}>
                <Ionicons name="arrow-back" size={16} color={colors.muted} />
                <Text style={styles.backText}>Kembali</Text>
              </Pressable>
            )}
          </View>

          {USE_MOCK_BRIAM && (
            <View style={styles.demoBox}>
              <View style={styles.demoHeader}>
                <Ionicons name="flask-outline" size={16} color="#FBBF24" />
                <Text style={styles.demoTitle}>Mode Demo (tanpa BRIAM)</Text>
              </View>
              <Text style={styles.demoText}>Personal Number: {MOCK_CREDENTIALS.personalNumber}</Text>
              <Text style={styles.demoText}>Password: {MOCK_CREDENTIALS.password}</Text>
              <Text style={styles.demoText}>OTP: {MOCK_CREDENTIALS.otp}</Text>
              {step === 'credentials' && (
                <Pressable
                  onPress={() => {
                    setPersonalNumber(MOCK_CREDENTIALS.personalNumber);
                    setPassword(MOCK_CREDENTIALS.password);
                    setError(null);
                  }}
                  style={styles.demoBtn}
                >
                  <Text style={styles.demoBtnText}>Isi otomatis</Text>
                </Pressable>
              )}
            </View>
          )}

          <Text style={styles.footer}>© BRI · QAvolution v1.0</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  blob: { position: 'absolute', width: 240, height: 240, borderRadius: 999 },
  header: { alignItems: 'center', marginBottom: 28 },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: colors.accent2,
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  title: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: 0.5 },
  subtitle: { marginTop: 6, fontSize: 14, color: colors.muted },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  label: { color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 8, marginTop: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.inputBg,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    marginBottom: 10,
  },
  input: { flex: 1, color: colors.text, fontSize: 16 },
  button: { height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  buttonText: { color: '#06224F', fontSize: 16, fontWeight: '800' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
  otpIcon: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(34,211,238,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  otpTitle: { color: colors.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  otpDesc: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 6, marginBottom: 16, lineHeight: 19 },
  otpInput: {
    backgroundColor: colors.inputBg,
    borderRadius: 14,
    height: 60,
    textAlign: 'center',
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 12,
  },
  back: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 },
  backText: { color: colors.muted, fontSize: 14 },
  footer: { color: colors.muted, textAlign: 'center', marginTop: 24, fontSize: 12 },
  demoBox: {
    marginTop: 18,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(251,191,36,0.6)',
    backgroundColor: 'rgba(251,191,36,0.08)',
    padding: 14,
  },
  demoHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  demoTitle: { color: '#FBBF24', fontWeight: '700', fontSize: 13 },
  demoText: { color: colors.muted, fontSize: 12, marginTop: 2 },
  demoBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(251,191,36,0.2)',
  },
  demoBtnText: { color: '#FBBF24', fontWeight: '700', fontSize: 12 },
});
