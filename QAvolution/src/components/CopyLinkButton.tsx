// Tombol ikon salin dengan area sentuh minimal 44x44. Dipakai layar Continue testing dan halaman hasil tiket.
import React from 'react';
import { Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '../theme/ThemeProvider';

export type CopyLinkButtonProps = { label: string; onPress: () => void };

export default function CopyLinkButton({ label, onPress }: CopyLinkButtonProps) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
        backgroundColor: pressed ? c.surface2 : 'transparent',
      })}
    >
      <Ionicons name="copy-outline" size={22} color={c.ink2} />
    </Pressable>
  );
}
