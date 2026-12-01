import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Divider, ErrorText, Field, Input, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { haptic } from '../utils/haptics';
import { useStore } from '../store/StoreProvider';
import { confluenceClient, CONFLUENCE_MESSAGES } from '../services/confluence';
import { resolveAuth } from '../services/confluencePublish';
import { PAT_VALIDATOR_MESSAGES, validateAndStorePat } from '../services/patValidator';
import { confluenceCredentials } from '../utils/confluenceCredentials';
import { parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import { deriveLockState, maskedHint } from '../utils/patLock';
import type { PatLockState } from '../utils/patLock';
import PatGateModal from './PatGateModal';
import type { PatGatePurpose } from './PatGateModal';

export type ConfluenceSettingsCardProps = {
  session: { personalNumber: string; tokenId: string } | null;
};

// Keadaan PAT yang dibaca dari penyimpanan. Token asli tidak disimpan di state, hanya hint-nya.
type PatView = { ready: boolean; lockState: PatLockState; hint: string };

// Catatan hasil. `local` berarti `text` adalah key i18n; selain itu teks dari service (lewat tm).
type Note = { text: string; ok: boolean; local?: boolean };

const EMPTY_VIEW: PatView = { ready: false, lockState: 'missing', hint: '' };

const LINK_PLACEHOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/...';

const patDeps = {
  client: confluenceClient,
  credentials: confluenceCredentials,
  now: () => Date.now(),
};

async function readPatView(personalNumber: string): Promise<PatView> {
  if (personalNumber === '') return { ready: true, lockState: 'missing', hint: '' };
  try {
    const [cred, meta] = await Promise.all([
      confluenceCredentials.load(personalNumber),
      confluenceCredentials.loadMeta(personalNumber),
    ]);
    return {
      ready: true,
      lockState: deriveLockState(cred !== null, meta),
      hint: cred !== null ? maskedHint(cred.token) : '',
    };
  } catch {
    return { ready: true, lockState: 'missing', hint: '' };
  }
}

/** Kartu PAT Confluence: PAT terkunci di balik gerbang password + OTP, lalu tes koneksi. */
export default function ConfluenceSettingsCard({ session }: ConfluenceSettingsCardProps) {
  const { state } = useStore();
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const pn = session ? session.personalNumber : '';
  const lastLink =
    state.activeProductId !== null ? state.lastFolderUrlByProduct[state.activeProductId] ?? '' : '';

  const [link, setLink] = useState<string>(lastLink);
  const edited = useRef(false);

  const [pat, setPat] = useState<PatView>(EMPTY_VIEW);
  const [replacing, setReplacing] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenNote, setTokenNote] = useState<Note | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [connectedName, setConnectedName] = useState<string | null>(null);

  const [gate, setGate] = useState<PatGatePurpose | null>(null);
  // Tujuan gerbang dibaca dari ref saat verifikasi selesai, agar tidak bergantung pada closure lama.
  const gateRef = useRef<PatGatePurpose | null>(null);

  const [testing, setTesting] = useState(false);
  const [testNote, setTestNote] = useState<Note | null>(null);

  // Isi awal dari link terakhir produk aktif, selama pengguna belum mengubahnya.
  useEffect(() => {
    if (!edited.current) setLink(lastLink);
  }, [lastLink]);

  const refreshPat = useCallback(async () => {
    setPat(await readPatView(pn));
  }, [pn]);

  useEffect(() => {
    void refreshPat();
  }, [refreshPat]);

  const { ready, lockState, hint } = pat;
  const showInput = ready && (lockState === 'missing' || replacing);

  const statusText = !ready
    ? ''
    : lockState === 'missing'
      ? t('conf.status.missing')
      : connectedName
        ? t('conf.status.connected', { name: connectedName })
        : t('conf.status.locked');

  const noteText = (n: Note) => (n.local ? t(n.text) : tm(n.text));

  const onSave = async () => {
    if (tokenBusy) return;
    setTokenNote(null);
    if (tokenInput.trim() === '') {
      haptic.error();
      setTokenNote({ text: PAT_VALIDATOR_MESSAGES.tokenBlank, ok: false });
      return;
    }
    // Validator memerlukan host Confluence dari link folder yang sudah valid.
    const parsed = parseConfluenceFolderUrl(link);
    if (!parsed.ok) {
      haptic.error();
      setTokenNote({ text: parsed.message, ok: false });
      return;
    }
    setTokenBusy(true);
    try {
      // Validasi ke Confluence dulu; PAT yang ditolak tidak pernah ditulis.
      const r = await validateAndStorePat(patDeps, pn, parsed.link.baseUrl, tokenInput);
      if (r.ok) {
        haptic.success();
        setTokenInput('');
        setReplacing(false);
        setConnectedName(r.displayName);
        setTokenNote({ text: 'conf.saved', ok: true, local: true });
      } else {
        haptic.error();
        // Input dibiarkan agar pengguna bisa memperbaiki token. PAT lama tidak tersentuh.
        setTokenNote({ text: r.message, ok: false });
      }
      await refreshPat();
    } catch {
      haptic.error();
      setTokenNote({ text: CONFLUENCE_MESSAGES.network, ok: false });
    } finally {
      setTokenBusy(false);
    }
  };

  const onTest = async () => {
    if (testing) return;
    setTestNote(null);
    const parsed = parseConfluenceFolderUrl(link);
    if (!parsed.ok) {
      haptic.error();
      setTestNote({ text: parsed.message, ok: false });
      return;
    }
    setTesting(true);
    try {
      const r = await resolveAuth(
        confluenceClient,
        parsed.link.baseUrl,
        session ? { tokenId: session.tokenId } : null,
        () => confluenceCredentials.load(pn),
        () => confluenceCredentials.markExpired(pn),
      );
      if (r.ok) {
        haptic.success();
        await confluenceCredentials.markVerified(pn, Date.now());
        setConnectedName(r.displayName);
        setTestNote({ text: CONFLUENCE_MESSAGES.connectedAs(r.displayName), ok: true });
      } else {
        haptic.error();
        setConnectedName(null);
        setTestNote({ text: r.message, ok: false });
      }
      await refreshPat();
    } catch {
      haptic.error();
      setTestNote({ text: CONFLUENCE_MESSAGES.network, ok: false });
    } finally {
      setTesting(false);
    }
  };

  const openGate = (purpose: PatGatePurpose) => {
    if (tokenBusy) return;
    gateRef.current = purpose;
    setGate(purpose);
  };

  const closeGate = () => {
    gateRef.current = null;
    setGate(null);
  };

  const deletePat = async () => {
    if (tokenBusy) return;
    setTokenBusy(true);
    try {
      await confluenceCredentials.clear(pn);
      setTokenInput('');
      setReplacing(false);
      setConnectedName(null);
      await refreshPat();
      haptic.success();
      setTokenNote({ text: 'conf.deleted', ok: true, local: true });
    } finally {
      setTokenBusy(false);
    }
  };

  // Dipanggil hanya setelah password dan OTP berhasil di PatGateModal.
  const onGateVerified = () => {
    const purpose = gateRef.current;
    closeGate();
    if (purpose === 'replace') {
      setTokenInput('');
      setTokenNote(null);
      setReplacing(true);
    } else if (purpose === 'delete') {
      Alert.alert(t('conf.alert.title'), t('conf.alert.body'), [
        { text: t('conf.alert.cancel'), style: 'cancel' },
        { text: t('conf.alert.confirm'), style: 'destructive', onPress: () => void deletePat() },
      ]);
    }
  };

  const cancelReplace = () => {
    setReplacing(false);
    setTokenInput('');
    setTokenNote(null);
  };

  const noteView = (n: Note | null) =>
    n === null ? null : n.ok ? (
      <Txt variant="sub" color={c.ok} accessibilityLiveRegion="polite">
        {noteText(n)}
      </Txt>
    ) : (
      <ErrorText text={noteText(n)} />
    );

  return (
    <Card style={{ marginTop: 0 }}>
      <Txt variant="title">{t('conf.title')}</Txt>

      {statusText !== '' ? <Txt variant="sub">{statusText}</Txt> : null}

      {showInput ? (
        <View style={{ gap: 12 }}>
          <Txt variant="small">{replacing ? t('conf.replaceHint') : t('conf.howTo')}</Txt>
          <Input
            value={tokenInput}
            onChangeText={setTokenInput}
            placeholder={t('conf.token')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            editable={!tokenBusy}
            accessibilityLabel={t('conf.token')}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              label={t('conf.saveLock')}
              onPress={onSave}
              disabled={tokenBusy}
              loading={tokenBusy}
            />
            {replacing ? (
              <Button
                style={{ flex: 1 }}
                variant="secondary"
                label={t('conf.cancel')}
                accessibilityLabel={t('conf.cancelReplace')}
                onPress={cancelReplace}
                disabled={tokenBusy}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {ready && !showInput ? (
        <View style={{ gap: 12 }}>
          {lockState === 'expired' ? <ErrorText text={t('conf.expired')} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="lock-closed-outline" size={16} color={c.ink3} />
            <Txt variant="mono" accessibilityLabel={t('conf.hintA11y')}>
              {hint}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              label={t('conf.replace')}
              onPress={() => openGate('replace')}
              disabled={tokenBusy}
            />
            <Button
              style={{ flex: 1 }}
              variant="danger"
              label={t('conf.delete')}
              onPress={() => openGate('delete')}
              disabled={tokenBusy}
            />
          </View>
        </View>
      ) : null}

      {noteView(tokenNote)}

      <Divider />

      <Field label={t('conf.link')}>
        <Input
          value={link}
          onChangeText={(v) => {
            edited.current = true;
            setLink(v);
          }}
          placeholder={LINK_PLACEHOLDER}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel={t('conf.link')}
        />
      </Field>

      <Button
        variant="secondary"
        icon="pulse-outline"
        label={t('conf.test')}
        onPress={onTest}
        disabled={testing}
        loading={testing}
      />
      {noteView(testNote)}

      <PatGateModal
        visible={gate !== null}
        personalNumber={pn}
        purpose={gate ?? 'replace'}
        onVerified={onGateVerified}
        onCancel={closeGate}
      />
    </Card>
  );
}
