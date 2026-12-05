import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Field, Input, Notice, TextButton, Txt } from '../components/ui';
import OtpInput from '../components/ui/OtpInput';
import { Lockup } from '../components/brand/Brand';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { font, radius } from '../theme/palette';
import { useI18n } from '../i18n/I18nProvider';
import { haptic } from '../utils/haptics';
import { AuthStep, BriamError, submitCredentials, submitOtp } from '../services/briam';
import { saveSession, Session } from '../utils/tokenStorage';
import { MOCK_CREDENTIALS, USE_MOCK_BRIAM } from '../constants/config';
import { clearLastPn, loadLastPn, saveLastPn } from '../utils/lastPn';

type Props = { onLoggedIn: (s: Session) => void };

export default function LoginScreen({ onLoggedIn }: Props) {
  const { isDark } = useTheme();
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
  const pwRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    loadLastPn().then((pn) => {
      if (pn) {
        setPersonalNumber((cur) => cur || pn);
        setPnLocked(true);
      }
    });
  }, []);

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

  const handleCredentials = async () => {
    if (!personalNumber.trim() || !password) {
      fail(t('auth.err.required'));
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
        // dari PN dan password yang masih tersimpan di state (tidak dikosongkan).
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

  const missingPn = !!error && step === 'credentials' && !personalNumber.trim();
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
                <Field label={t('auth.pn')} nativeID="pnLabel">
                  <View>
                    <Input
                      accessibilityLabelledBy="pnLabel"
                      accessibilityLabel={t('auth.pn')}
                      mono
                      invalid={missingPn}
                      style={pnLocked ? s.pnFilled : undefined}
                      value={personalNumber}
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

                <Button label={t('auth.continue')} onPress={handleCredentials} loading={loading} />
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
