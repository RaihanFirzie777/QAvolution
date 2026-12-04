import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { font, radius } from '../../theme/palette';
import { useTheme } from '../../theme/ThemeProvider';
import { maskOtp } from '../../utils/otpMask';

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: () => void;
  editable?: boolean;
  invalid?: boolean;
  length?: number;
  accessibilityLabel: string;
};

// 6 kotak tampilan dengan satu TextInput transparan di atasnya.
// Autofill (oneTimeCode / one-time-code) dan paste tetap jalan karena input-nya satu.
export default function OtpInput({ value, onChange, onSubmit, editable = true, invalid, length = 6, accessibilityLabel }: Props) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, length - 1);
  const masked = maskOtp(value, length);

  return (
    <View>
      <View style={styles.row} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        {Array.from({ length }).map((_, i) => {
          const on = focused && i === active;
          return (
            <View
              key={i}
              style={[
                styles.box,
                { backgroundColor: c.surface, borderColor: invalid ? c.danger : on ? c.brand : c.lineStrong },
                on && { borderWidth: 2 },
              ]}
            >
              <Text style={[styles.digit, { color: c.ink }]}>{masked[i]}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus
        editable={editable}
        caretHidden
        secureTextEntry
        accessibilityLabel={accessibilityLabel}
        style={styles.overlay}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  box: { flex: 1, height: 56, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: font.monoMedium, fontSize: 22 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, color: 'transparent', opacity: 0.02, fontSize: 1 },
});
