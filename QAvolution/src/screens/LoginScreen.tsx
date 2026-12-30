import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Field, Input, Notice, TextButton, Txt } from '../components/ui';
import OtpInput from '../components/ui/OtpInput';
import { Lockup } from '../components/brand/Brand';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { font, radius } from '../theme/palette';
import { useI18n } from '../i18n/I18nProvider';
import { haptic } from '../utils/haptics';
import { AuthStep, BriamError, submitCredentials, submitOtp } from '../services/briam';
import { loadSession, saveSession, Session } from '../utils/tokenStorage';
import {
  authenticateBiometric,
  canStartBiometricLogin,
  checkBiometricDevice,
  detectBiometricSupport,
  loadBiometricEnabled,
  sessionAfterBiometric,
  shouldShowBiometricLogin,
  type BiometricSupport,
} from '../utils/biometric';
import { MOCK_CREDENTIALS, USE_MOCK_BRIAM } from '../constants/config';
import { clearLastPn, loadLastPn, saveLastPn } from '../utils/lastPn';
import { isValidPn, maskPn } from '../utils/pnFormat';

type Props = { onLoggedIn: (s: Session) => void };

export default function LoginScreen({ onLoggedIn }: Props) {
  const { isDark, c } = useTheme();
  const { t, tm } = useI18n();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [personalNumber, setPersonalNumber] = useState('');
  const [pnLocked, setPnLocked] = useState(false);
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [session, setSession] = useState<AuthStep | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Jenis biometrik perangkat. 'none' berarti tombol biometrik tidak tampil.
  const [bioType, setBioType] = useState<BiometricSupport>('none');
  const [bioBusy, setBioBusy] = useState(false);
  // Pesan validasi bila tombol biometrik ditekan sebelum login pertama dan biometrik aktif.
  const [bioMsg, setBioMsg] = useState<string | null>(null);
  const pwRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    loadLastPn().then((pn) => {
      if (pn) {
        setPersonalNumber((cur) => cur || pn);
        setPnLocked(true);
      }
    });
  }, []);

  // Tombol biometrik tampil selama perangkat mendukung. Sesi dan flag Profile tidak diperiksa di sini,
  // jadi tetap tampil setelah logout (Requirement 86.1 dan 86.6).
  useEffect(() => {
    let active = true;
    checkBiometricDevice()
      .then((info) => {
        if (active) setBioType(detectBiometricSupport(info));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Sesi dan flag dibaca saat tombol ditekan, sehingga nilainya selalu terbaru setelah logout.
  // Bila belum ada sesi atau biometrik belum aktif, tampilkan pesan dan tidak memulai verifikasi (Requirement 86.2).
  // Verifikasi biometrik lalu buka sesi tersimpan. Gagal atau dibatalkan: form PN dan password tetap tampil.
  const handleBiometric = async () => {
    if (bioBusy || loading) return;
    const [saved, enabled] = await Promise.all([loadSession(), loadBiometricEnabled()]);
    if (!canStartBiometricLogin(saved, enabled)) {
      haptic.error();
      setBioMsg(t('auth.bio.firstLogin'));
      return;
    }
    setBioMsg(null);
    setBioBusy(true);
    try {
      const res = await authenticateBiometric(t('auth.bio.prompt'));
      // Sesi dibaca hanya setelah verifikasi berhasil, sehingga tidak ada sesi yang dibuka tanpa verifikasi.
      const current = res.success ? await loadSession() : null;
      const opened = sessionAfterBiometric(res.success, current);
      if (!opened) {
        if (res.success) setBioMsg(t('auth.bio.firstLogin'));
        return;
      }
      haptic.success();
      onLoggedIn(opened);
    } catch {
      // Error biometrik dianggap batal; form biasa tetap tampil.
    } finally {
      setBioBusy(false);
    }
  };

  const changePn = () => {
    haptic.select();
    clearLastPn();
    setPnLocked(false);
    setPersonalNumber('');
  };

  const fail = (msg: string) => {
    haptic.error();
    setError(msg);
  };

  const finish = async (tokenId: string) => {
    const s: Session = { personalNumber: personalNumber.trim(), tokenId, loginAt: new Date().toISOString() };
    await saveSession(s);
    await saveLastPn(s.personalNumber);
    setPassword('');
    haptic.success();
    onLoggedIn(s);
  };

  // Langkah 1: PN dan password dikirim ke BRIAM. Permintaan tidak dikirim bila PN kurang dari 8 digit.
  const handleCredentials = async () => {
    if (!personalNumber.trim() || !password) {
      fail(t('auth.err.required'));
      return;
    }
    if (!isValidPn(personalNumber)) {
      fail(t('auth.err.pnLength'));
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
      fail(e instanceof BriamError ? tm(e.message) : t('common.genericError'));
    } finally {
      setLoading(false);
    }
  };

  // Langkah 2: OTP dikirim ke BRIAM. tokenId dari BRIAM yang disimpan sebagai sesi.
  const handleOtp = async () => {
    if (!/^\d{6}$/.test(otp)) {
      fail(t('auth.err.otp'));
      return;
    }
    Keyboard.dismiss();
    setError(null);
    setLoading(true);
    try {
      let current = session;
      if (!current) {
        // Langkah OTP BRIAM hanya sekali pakai. Setelah OTP salah, sesi dibuang dan dibuat ulang
        // dari PN dan password yang masih ada di state (tidak dikosongkan).
        const res = await submitCredentials(personalNumber.trim(), password);
        if (res.status !== 'otp_required') {
          await finish(res.result.tokenId);
          return;
        }
        current = res.session;
        setSession(current);
      }
      const res = await submitOtp(current, otp);
      await finish(res.tokenId);
    } catch (e) {
      setSession(null);
      fail(e instanceof BriamError ? tm(e.message) : t('common.genericError'));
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

  const pnInvalid = !!error && step === 'credentials' && !isValidPn(personalNumber);
  const missingPw = !!error && step === 'credentials' && !password;

  return (
    <View style={s.fill}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Lockup height={36} tone={isDark ? 'inverse' : 'brand'} />

          {step === 'credentials' ? (
            <>
              <View style={s.head}>
                <Txt variant="h1" accessibilityRole="header">
                  {t('auth.title')}
                </Txt>
                <Txt variant="body">{t('auth.subtitle')}</Txt>
              </View>

              <View style={s.form}>
                {bioMsg && <Notice text={bioMsg} tone="warn" icon="alert-circle-outline" />}

                <Field label={t('auth.pn')} nativeID="pnLabel">
                  <View>
                    <Input
                      accessibilityLabelledBy="pnLabel"
                      accessibilityLabel={t('auth.pn')}
                      mono
                      invalid={pnInvalid}
                      style={pnLocked ? s.pnFilled : undefined}
                      value={pnLocked ? maskPn(personalNumber) : personalNumber}
                      onChangeText={setPersonalNumber}
                      placeholder={t('auth.pnPlaceholder')}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="username"
                      textContentType="username"
                      keyboardType="number-pad"
                      returnKeyType="next"
                      onSubmitEditing={() => pwRef.current?.focus()}
                      editable={!loading && !pnLocked}
                    />
                    {pnLocked && (
                      <View style={s.reveal}>
                        <TextButton label={t('auth.changePn')} onPress={changePn} />
                      </View>
                    )}
                  </View>
                </Field>

                <Field label={t('auth.password')} nativeID="pwLabel">
                  <View>
                    <Input
                      ref={pwRef}
                      accessibilityLabelledBy="pwLabel"
                      accessibilityLabel={t('auth.password')}
                      invalid={missingPw}
                      style={{ paddingRight: 116 }}
                      value={password}
                      onChangeText={setPassword}
                      placeholder={t('auth.password')}
                      secureTextEntry={!showPw}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="current-password"
                      textContentType="password"
                      returnKeyType="go"
                      onSubmitEditing={handleCredentials}
                      editable={!loading}
                    />
                    <View style={s.reveal}>
                      <TextButton
                        label={showPw ? t('auth.hide') : t('auth.show')}
                        accessibilityLabel={showPw ? t('auth.hideA11y') : t('auth.showA11y')}
                        onPress={() => setShowPw((v) => !v)}
                      />
                    </View>
                  </View>
                </Field>

                {error && <Notice text={error} tone="danger" icon="alert-circle-outline" />}

                <View style={s.actionRow}>
                  <View style={s.continueWrap}>
                    <Button label={t('auth.continue')} onPress={handleCredentials} loading={loading} />
                  </View>
                  {shouldShowBiometricLogin(bioType) && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('auth.bio.login', { type: bioType === 'face' ? t('prof.bio.face') : t('prof.bio.fingerprint') })}
                      accessibilityState={{ disabled: loading || bioBusy, busy: bioBusy }}
                      disabled={loading || bioBusy}
                      onPress={handleBiometric}
                      style={({ pressed }) => [
                        s.bioBtn,
                        pressed && !loading && !bioBusy && { backgroundColor: c.surface2 },
                        (loading || bioBusy) && s.bioBtnOff,
                      ]}
                    >
                      {bioBusy ? (
                        <ActivityIndicator size="small" color={c.ink} />
                      ) : (
                        <Ionicons name={bioType === 'face' ? 'scan-outline' : 'finger-print-outline'} size={22} color={c.ink} />
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            </>
          ) : (
            <>
              <View style={s.head}>
                <Txt variant="h1" accessibilityRole="header">
                  {t('auth.otpTitle')}
                </Txt>
                <Txt variant="body">
                  {t('auth.otpDesc')} <Text style={s.pn}>{personalNumber}</Text>.
                </Txt>
              </View>

              <View style={s.form}>
                <OtpInput
                  value={otp}
                  onChange={setOtp}
                  onSubmit={handleOtp}
                  editable={!loading}
                  invalid={!!error}
                  accessibilityLabel={t('auth.otpA11y')}
                />
                {error && <Notice text={error} tone="danger" icon="alert-circle-outline" />}
                <Button label={t('auth.verify')} onPress={handleOtp} loading={loading} />
                <Button label={t('auth.changeAccount')} variant="ghost" onPress={backToCredentials} disabled={loading} />
              </View>
            </>
          )}

          {USE_MOCK_BRIAM && (
            <View style={s.demo}>
              <View style={s.demoHead}>
                <Text style={s.demoTitle}>{t('auth.demo.title')}</Text>
                {step === 'credentials' && (
                  <TextButton
                    label={t('auth.demo.fill')}
                    onPress={() => {
                      haptic.select();
                      setPersonalNumber(MOCK_CREDENTIALS.personalNumber);
                      setPassword(MOCK_CREDENTIALS.password);
                      setError(null);
                    }}
                  />
                )}
              </View>
              <DemoRow k={t('auth.pn')} v={MOCK_CREDENTIALS.personalNumber} />
              <DemoRow k={t('auth.password')} v={MOCK_CREDENTIALS.password} />
              <DemoRow k="OTP" v={MOCK_CREDENTIALS.otp} />
            </View>
          )}

          <Txt variant="small" style={s.footer}>
            © BRI · QAvolution v1.0
          </Txt>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function DemoRow({ k, v }: { k: string; v: string }) {
  const s = useStyles();
  return (
    <View style={s.demoRow}>
      <Text style={s.demoKey}>{k}</Text>
      <Text style={s.demoVal}>{v}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  fill: { flex: 1, backgroundColor: c.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 24, gap: 28, width: '100%', maxWidth: 480, alignSelf: 'center' },
  head: { gap: 6 },
  form: { gap: 16 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  continueWrap: { flex: 1 },
  bioBtn: { width: 48, height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: c.lineStrong, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  bioBtnOff: { opacity: 0.5 },
  reveal: { position: 'absolute', right: 10, top: 0, bottom: 0, justifyContent: 'center' },
  pnFilled: { color: c.ink2 },
  pn: { fontFamily: font.mono, color: c.ink },
  demo: { borderWidth: 1, borderColor: c.warnLine, backgroundColor: c.warnBg, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, gap: 3 },
  demoHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  demoTitle: { fontFamily: font.semibold, fontSize: 13, color: c.warn },
  demoRow: { flexDirection: 'row', gap: 12 },
  demoKey: { fontFamily: font.regular, fontSize: 13, color: c.warn, width: 130 },
  demoVal: { fontFamily: font.mono, fontSize: 13, color: c.ink },
  footer: { marginTop: 'auto' },
}));
