import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { font } from '../theme/palette';
import { useI18n } from '../i18n/I18nProvider';
import { haptic } from '../utils/haptics';

export type MainTab = 'dashboard' | 'workspace' | 'history' | 'profil';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export const MAIN_TABS: { key: MainTab; label: string; icon: IconName; iconOn: IconName }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'home-outline', iconOn: 'home' },
  { key: 'workspace', label: 'Workspace', icon: 'folder-open-outline', iconOn: 'folder-open' },
  { key: 'history', label: 'History', icon: 'time-outline', iconOn: 'time' },
  { key: 'profil', label: 'Profil', icon: 'person-circle-outline', iconOn: 'person-circle' },
];

type Props = { active: MainTab; onChange: (tab: MainTab) => void };

export default function MainTabBar({ active, onChange }: Props) {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View
      style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 10) }]}
      accessibilityRole="tablist"
    >
      {MAIN_TABS.map((tab) => {
        const on = tab.key === active;
        const label = t(`tab.${tab.key}`);
        return (
          <Pressable
            key={tab.key}
            style={styles.tab}
            onPress={() => {
              if (!on) haptic.select();
              onChange(tab.key);
            }}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
          >
            <View style={[styles.indicator, { backgroundColor: on ? c.brand : 'transparent' }]} />
            <Ionicons name={on ? tab.iconOn : tab.icon} size={22} color={on ? c.brand : c.ink3} />
            <Text style={[styles.label, { color: on ? c.brand : c.ink3, fontFamily: on ? font.semibold : font.medium }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1 },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingBottom: 2 },
  indicator: { height: 2, width: 28, borderRadius: 1, marginBottom: 6 },
  label: { fontSize: 11 },
});
