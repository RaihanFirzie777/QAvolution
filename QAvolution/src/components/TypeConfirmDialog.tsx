import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Platform, View } from 'react-native';

import { Button, Input, Txt } from './ui';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { haptic } from '../utils/haptics';

// Dialog konfirmasi dengan mengetik kata (Phase 11 Part 2 task 22.2, Requirement 14.4). Gaya sama dengan
// ConfirmDialog (kartu di tengah layar, tanpa tutup lewat sentuhan di luar), ditambah satu Input.
// Tombol konfirmasi nonaktif sampai pemanggil menyatakan teks cocok (`matches`). Back sistem sama dengan Batal.

export type TypeConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  /** Petunjuk di atas input, mis. "Ketik HAPUS untuk melanjutkan." */
  prompt: string;
  placeholder?: string;
  inputAccessibilityLabel: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Teks yang diketik sudah cocok: tombol konfirmasi aktif. */
  matches: boolean;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

const useStyles = makeStyles((c) => ({
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: c.overlay },
  sheet: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: 20,
    gap: 10,
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  flex: { flex: 1 },
}));

export default function TypeConfirmDialog({
  visible,
  title,
  message,
  prompt,
  placeholder,
  inputAccessibilityLabel,
  value,
  onChangeText,
  matches,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: TypeConfirmDialogProps) {
  const { c } = useTheme();
  const s = useStyles();

  useEffect(() => {
    if (visible) haptic.warning();
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.overlay}>
          <View style={s.sheet} accessibilityViewIsModal>
            <Txt variant="title" accessibilityRole="header">
              {title}
            </Txt>
            <Txt variant="body" color={c.ink}>
              {message}
            </Txt>
            <Txt variant="sub">{prompt}</Txt>
            <Input
              value={value}
              onChangeText={onChangeText}
              placeholder={placeholder}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              accessibilityLabel={inputAccessibilityLabel}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (matches) onConfirm();
              }}
            />
            <View style={s.btnRow}>
              <Button label={cancelLabel} variant="secondary" onPress={onCancel} style={s.flex} />
              <Button label={confirmLabel} variant="danger" onPress={onConfirm} disabled={!matches} style={s.flex} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
