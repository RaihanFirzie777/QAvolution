import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';

// Dialog konfirmasi sebelum data scenario dihapus (Phase 7, Requirement 13.2, 14.2).
// Tombol "Hapus" dan "Batal" nonaktif saat busy, agar penghapusan tidak terkirim dua kali.

export type HapusDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export const HAPUS_WARNING = 'Tindakan ini tidak dapat dibatalkan.';

export default function HapusDialog({
  visible,
  title,
  message,
  busy,
  onConfirm,
  onCancel,
}: HapusDialogProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          </View>

          <Text style={styles.message}>{message}</Text>
          <Text style={styles.warning}>{HAPUS_WARNING}</Text>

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
              onPress={onConfirm}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Hapus"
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
                <Text style={styles.dangerText}>Hapus</Text>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  message: { color: colors.text, fontSize: 14, marginTop: 10 },
  warning: { color: colors.danger, fontSize: 13, marginTop: 8 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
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
