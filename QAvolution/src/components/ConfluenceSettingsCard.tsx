import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';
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

const EMPTY_VIEW: PatView = { ready: false, lockState: 'missing', hint: '' };

const LINK_PLACEHOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/...';

const HOW_TO_TEXT =
  'Cara membuat PAT: buka profil Confluence Anda, pilih "Personal Access Tokens", lalu klik "Create token". ' +
  'Salin token dan tempel di kolom ini. Setelah disimpan, token tidak ditampilkan lagi.';

const EXPIRED_TEXT = 'PAT Confluence ditolak atau kedaluwarsa. Ganti PAT.';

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
  const pn = session ? session.personalNumber : '';
  const lastLink =
    state.activeProductId !== null ? state.lastFolderUrlByProduct[state.activeProductId] ?? '' : '';

  const [link, setLink] = useState<string>(lastLink);
  const edited = useRef(false);

  const [pat, setPat] = useState<PatView>(EMPTY_VIEW);
  const [replacing, setReplacing] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenNote, setTokenNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [connectedName, setConnectedName] = useState<string | null>(null);

  const [gate, setGate] = useState<PatGatePurpose | null>(null);
  // Tujuan gerbang dibaca dari ref saat verifikasi selesai, agar tidak bergantung pada closure lama.
  const gateRef = useRef<PatGatePurpose | null>(null);

  const [testing, setTesting] = useState(false);
  const [testNote, setTestNote] = useState<{ text: string; ok: boolean } | null>(null);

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
      ? 'Belum ada PAT'
      : connectedName
        ? `Terhubung sebagai ${connectedName}`
        : 'PAT tersimpan dan terkunci';

  const onSave = async () => {
    if (tokenBusy) return;
    setTokenNote(null);
    if (tokenInput.trim() === '') {
      setTokenNote({ text: PAT_VALIDATOR_MESSAGES.tokenBlank, ok: false });
      return;
    }
    // Validator memerlukan host Confluence dari link folder yang sudah valid.
    const parsed = parseConfluenceFolderUrl(link);
    if (!parsed.ok) {
      setTokenNote({ text: parsed.message, ok: false });
      return;
    }
    setTokenBusy(true);
    try {
      // Validasi ke Confluence dulu; PAT yang ditolak tidak pernah ditulis.
      const r = await validateAndStorePat(patDeps, pn, parsed.link.baseUrl, tokenInput);
      if (r.ok) {
        setTokenInput('');
        setReplacing(false);
        setConnectedName(r.displayName);
        setTokenNote({ text: 'Token Confluence tersimpan dan terkunci', ok: true });
      } else {
        // Input dibiarkan agar pengguna bisa memperbaiki token. PAT lama tidak tersentuh.
        setTokenNote({ text: r.message, ok: false });
      }
      await refreshPat();
    } catch {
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
        await confluenceCredentials.markVerified(pn, Date.now());
        setConnectedName(r.displayName);
        setTestNote({ text: CONFLUENCE_MESSAGES.connectedAs(r.displayName), ok: true });
      } else {
        setConnectedName(null);
        setTestNote({ text: r.message, ok: false });
      }
      await refreshPat();
    } catch {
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
      setTokenNote({ text: 'PAT dihapus', ok: true });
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
      Alert.alert(
        'Hapus PAT Confluence?',
        'PAT yang tersimpan di perangkat ini akan dihapus. Anda perlu memasukkan PAT baru untuk publish.',
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Hapus', style: 'destructive', onPress: () => void deletePat() },
        ],
      );
    }
  };

  const cancelReplace = () => {
    setReplacing(false);
    setTokenInput('');
    setTokenNote(null);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="key-outline" size={18} color={colors.accent2} />
        <Text style={styles.title}>Personal Access Token Confluence</Text>
      </View>

      <Text style={styles.statusText}>{statusText}</Text>

      {showInput ? (
        <View>
          {replacing ? (
            <Text style={styles.subtle}>
              Masukkan PAT baru. PAT lama tetap dipakai sampai PAT baru lolos validasi dan tersimpan.
            </Text>
          ) : (
            <Text style={styles.subtle}>{HOW_TO_TEXT}</Text>
          )}
          <TextInput
            value={tokenInput}
            onChangeText={setTokenInput}
            placeholder="Personal Access Token"
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            editable={!tokenBusy}
            style={styles.input}
            accessibilityLabel="Personal Access Token"
          />
          <View style={styles.btnRow}>
            <Pressable
              onPress={onSave}
              disabled={tokenBusy}
              accessibilityRole="button"
              accessibilityLabel="Simpan & Kunci"
              accessibilityState={{ disabled: tokenBusy, busy: tokenBusy }}
              style={({ pressed }) => [styles.primaryBtn, styles.flex, (pressed || tokenBusy) && styles.pressed]}
            >
              {tokenBusy ? (
                <ActivityIndicator size="small" color={colors.accent2} />
              ) : (
                <Text style={styles.primaryText}>Simpan & Kunci</Text>
              )}
            </Pressable>
            {replacing ? (
              <Pressable
                onPress={cancelReplace}
                disabled={tokenBusy}
                accessibilityRole="button"
                accessibilityLabel="Batal ganti PAT"
                style={({ pressed }) => [styles.secondaryBtn, styles.flex, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryText}>Batal</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {ready && !showInput ? (
        <View>
          {lockState === 'expired' ? <Text style={styles.expiredText}>{EXPIRED_TEXT}</Text> : null}
          <View style={styles.hintRow}>
            <Ionicons name="lock-closed-outline" size={16} color={colors.muted} />
            <Text style={styles.hintText} accessibilityLabel="Petunjuk PAT tersimpan">
              {hint}
            </Text>
          </View>
          <View style={styles.btnRow}>
            <Pressable
              onPress={() => openGate('replace')}
              disabled={tokenBusy}
              accessibilityRole="button"
              accessibilityLabel="Ganti PAT"
              style={({ pressed }) => [styles.primaryBtn, styles.flex, (pressed || tokenBusy) && styles.pressed]}
            >
              <Text style={styles.primaryText}>Ganti PAT</Text>
            </Pressable>
            <Pressable
              onPress={() => openGate('delete')}
              disabled={tokenBusy}
              accessibilityRole="button"
              accessibilityLabel="Hapus PAT"
              style={({ pressed }) => [styles.dangerBtn, styles.flex, (pressed || tokenBusy) && styles.pressed]}
            >
              <Text style={styles.dangerText}>Hapus PAT</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {tokenNote !== null ? (
        <Text style={[styles.message, { color: tokenNote.ok ? colors.accent2 : colors.danger }]}>
          {tokenNote.text}
        </Text>
      ) : null}

      <View style={styles.divider} />

      <Text style={styles.label}>Link folder Confluence</Text>
      <TextInput
        value={link}
        onChangeText={(t) => {
          edited.current = true;
          setLink(t);
        }}
        placeholder={LINK_PLACEHOLDER}
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        style={styles.input}
        accessibilityLabel="Link folder Confluence"
      />

      <Pressable
        onPress={onTest}
        disabled={testing}
        accessibilityRole="button"
        accessibilityLabel="Tes koneksi"
        style={({ pressed }) => [styles.secondaryBtn, styles.mt, (pressed || testing) && styles.pressed]}
      >
        {testing ? (
          <ActivityIndicator size="small" color={colors.accent2} />
        ) : (
          <Ionicons name="pulse-outline" size={18} color={colors.accent2} />
        )}
        <Text style={styles.secondaryText}>Tes koneksi</Text>
      </Pressable>
      {testNote !== null ? (
        <Text style={[styles.message, { color: testNote.ok ? colors.accent2 : colors.danger }]}>
          {testNote.text}
        </Text>
      ) : null}

      <PatGateModal
        visible={gate !== null}
        personalNumber={pn}
        purpose={gate ?? 'replace'}
        onVerified={onGateVerified}
        onCancel={closeGate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    marginTop: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  statusText: { color: colors.muted, fontSize: 13, marginTop: 6, marginBottom: 12 },
  subtle: { color: colors.muted, fontSize: 12, marginBottom: 10 },
  expiredText: { color: colors.danger, fontSize: 13, fontWeight: '600', marginBottom: 10 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  hintText: { color: colors.text, fontSize: 15, letterSpacing: 1 },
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
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: 'rgba(34,211,238,0.12)',
  },
  primaryText: { color: colors.accent2, fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
  },
  secondaryText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  dangerBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.55)',
    backgroundColor: 'rgba(255,107,107,0.12)',
  },
  dangerText: { color: colors.danger, fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
  mt: { marginTop: 12 },
  btnRow: { flexDirection: 'row', gap: 10 },
  message: { fontSize: 13, marginTop: 10 },
  divider: { height: 1, backgroundColor: colors.cardBorder, marginVertical: 18 },
});
