import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';

// Dialog konfirmasi logout pada Dashboard (Phase 7, Requirement 9).
// Saat busy, tombol Logout dan Batal nonaktif, sehingga logout kedua tidak bisa dikirim
// selama Logout_Flow berjalan (Requirement 9.8). Back sistem diabaikan saat busy.

export type LogoutDialogProps = {
  visible: boolean;
  busy: boolean;
  onLogout: () => void;
  onCancel: () => void;
};

export default function LogoutDialog({ visible, busy, onLogout, onCancel }: LogoutDialogProps) {
  function handleRequestClose() {
    if (!busy) onCancel();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            Keluar dari QAvolution?
          </Text>
          <Text style={styles.message}>Anda akan keluar dari akun BRIAM.</Text>

          <View style={styles.btnRow}>
            <Pressable
              onPress={onCancel}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Batal"
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [
                styles.secondaryBtn,
                styles.flex,
                (pressed || busy) && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryText}>Batal</Text>
            </Pressable>
            <Pressable
              onPress={onLogout}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Logout"
              accessibilityState={{ disabled: busy, busy }}
              style={({ pressed }) => [
                styles.dangerBtn,
                styles.flex,
                (pressed || busy) && styles.pressed,
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={colors.danger} />
              ) : (
                <Text style={styles.dangerText}>Logout</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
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
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  message: { color: colors.muted, fontSize: 13, marginTop: 8 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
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
  dangerBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: 'rgba(255,107,107,0.12)',
  },
  dangerText: { color: colors.danger, fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
});
