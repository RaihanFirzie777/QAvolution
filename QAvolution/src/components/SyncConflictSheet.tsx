// src/components/SyncConflictSheet.tsx
// Phase 11 task 8.1 (Requirement 3.2): bottom sheet daftar TC bentrok. Per TC: hasil di aplikasi dan hasil di halaman SC,
// dengan dua aksi "Pakai Confluence" (hasil halaman diterapkan) dan "Kirim punya saya" (hasil lokal dipertahankan dan
// dikirim pada pengiriman berikutnya). Pola sheet sama dengan DefectFilterSheet. Sheet menutup sendiri saat tidak ada
// bentrok tersisa. Komponen tidak memanggil store: pilihan lewat onResolve.
// Phase 13 Part 2 (Requirement 88.5): animasi sama dengan FilterSheetFrame (backdrop fade, sheet naik).
import React, { useEffect } from 'react';
import { Animated, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import type { ConflictRow } from '../utils/sharedSyncView';
import { Button, Notice, Txt } from './ui';
import { useSheetAnimation } from './useSheetAnimation';

export type SyncConflictChoice = 'remote' | 'local';

export type SyncConflictSheetProps = {
  visible: boolean;
  onClose: () => void;
  rows: readonly ConflictRow[];
  onResolve: (row: ConflictRow, choice: SyncConflictChoice) => void;
};

const SHEET_MAX_RATIO = 0.85;

const useStyles = makeStyles((c) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  fill: { flex: 1 },
  sheet: {
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, marginTop: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 4,
  },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 10 },
  item: { borderWidth: 1, borderColor: c.line, borderRadius: radius.md, padding: 12, gap: 6 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  flex: { flex: 1 },
}));

function BackGuard({ active, onBack }: { active: boolean; onBack: () => void }) {
  useBackClosable(active, onBack);
  return null;
}

type ContentProps = Omit<SyncConflictSheetProps, 'visible'> & { visible: boolean; progress: Animated.Value };

function SheetContent({ visible, progress, onClose, rows, onResolve }: ContentProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [windowHeight, 0] });

  // Semua bentrok selesai: sheet tidak punya isi lagi.
  useEffect(() => {
    if (visible && rows.length === 0) onClose();
  }, [visible, rows.length, onClose]);

  const resultLabel = (value: string | null | undefined) =>
    value === undefined ? '...' : value === null ? t('result.none') : t(`result.${value}`);

  return (
    <View style={s.root}>
      <BackGuard active={visible} onBack={onClose} />
      <Animated.View style={[s.backdrop, { opacity: progress }]}>
        <Pressable
          style={s.fill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('sc.sync.sheet.close')}
        />
      </Animated.View>
      <Animated.View
        style={[
          s.sheet,
          { maxHeight: windowHeight * SHEET_MAX_RATIO, paddingBottom: insets.bottom, transform: [{ translateY }] },
        ]}
      >
        <View style={s.handle} />
        <View style={s.header}>
          <Txt variant="title">{t('sc.sync.sheet.title')}</Txt>
          <Pressable
            onPress={onClose}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t('sc.sync.sheet.close')}
            style={s.closeBtn}
          >
            <Ionicons name="close" size={22} color={c.ink2} />
          </Pressable>
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Txt variant="sub">{t('sc.sync.sheet.hint')}</Txt>
          {rows.map((row) => (
            <View key={row.tcId} style={s.item}>
              <Txt variant="rowTitle">{`TC ${String(row.number).padStart(2, '0')} - ${row.name.trim() || '-'}`}</Txt>
              <Txt variant="sub">{t('sc.sync.sheet.mine', { result: resultLabel(row.local) })}</Txt>
              <Txt variant="sub">{t('sc.sync.sheet.remote', { result: resultLabel(row.remote) })}</Txt>
              {!row.canResolve ? <Notice text={t('sc.sync.sheet.waiting')} tone="neutral" /> : null}
              <View style={s.actions}>
                <Button
                  label={t('sc.sync.useRemote')}
                  variant="secondary"
                  size="sm"
                  disabled={!row.canResolve}
                  onPress={() => onResolve(row, 'remote')}
                  style={s.flex}
                />
                <Button
                  label={t('sc.sync.keepMine')}
                  size="sm"
                  disabled={!row.canResolve}
                  onPress={() => onResolve(row, 'local')}
                  style={s.flex}
                />
              </View>
            </View>
          ))}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

export default function SyncConflictSheet({ visible, ...rest }: SyncConflictSheetProps) {
  const { mounted, progress } = useSheetAnimation(visible);
  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={rest.onClose}
    >
      {mounted ? (
        <SafeAreaProvider>
          <SheetContent visible={visible} progress={progress} {...rest} />
        </SafeAreaProvider>
      ) : null}
    </Modal>
  );
}
