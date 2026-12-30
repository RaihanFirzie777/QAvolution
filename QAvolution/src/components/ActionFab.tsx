// src/components/ActionFab.tsx
// Phase 12 Part 2 (Requirement 54): FAB generik di kanan bawah layar dengan menu inline (bukan Modal). Isi berasal
// dari WorkspaceFab (Phase 11 Part 4, Requirement 25.1 sampai 25.3, 29.2) dengan nilai tetap diganti props, dipakai
// WorkspaceFab dan DefectFab. Dirender di dalam View root layar dengan position absolute; tab bar dirender
// MainTabNavigator di luar layar, jadi FAB selalu berada di atas tab bar.
// Menu terdaftar di OverlayStack saat terbuka, jadi back sistem menutupnya. Lapisan memakai ACTION_FAB_Z (di bawah
// overlay coachmark, zIndex 9999). Tur mini menu (props tourScope dan tour) berjalan saat FAB pertama kali diketuk.

import React, { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useCoachmark } from './coach/CoachmarkProvider';
import CoachTarget from './coach/CoachTarget';
import { CoachGateContext } from '../hooks/useScreenTour';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable, useOverlayStackRef } from '../navigation/OverlayStack';
import { loadCoachSeen, shouldStartTour, type CoachStep } from '../utils/coachmark';
import { font, radius } from '../theme/palette';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { ACTION_FAB_Z, canPickFabItem, toggleFabMenu, type ActionFabItem } from '../utils/actionFab';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export type ActionFabEntry<K extends string> = ActionFabItem<K> & { icon: IconName; disabled?: boolean };

export type ActionFabProps<K extends string> = {
  /** Item menu berurutan dari atas ke bawah. */
  items: readonly ActionFabEntry<K>[];
  /** Id CoachTarget tombol FAB. */
  fabTargetId: string;
  /** Kunci i18n label aksesibilitas tombol FAB. */
  fabA11yKey: string;
  /** Kunci i18n label aksesibilitas penutup transparan. */
  closeA11yKey: string;
  /** Lingkup tur mini menu (aksi openMenu/closeMenu dan penanda dilihat). */
  tourScope: string;
  /** Langkah tur mini menu (CoachStep[] agar langsung cocok dengan startTour di CoachmarkProvider). */
  tour: CoachStep[];
  /** Dipanggil setelah menu ditutup, dengan kunci item yang dipilih. */
  onPick: (key: K) => void;
};

const FAB_SIZE = 56;
const FAB_OFFSET = 16;
/** Jeda setelah menu terbuka sebelum tur mini mulai (ms), agar item sudah terpasang dan terukur. */
const FAB_TOUR_DELAY_MS = 400;

const useStyles = makeStyles((c) => ({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: ACTION_FAB_Z.backdrop,
    elevation: 6,
  },
  menu: {
    position: 'absolute',
    right: FAB_OFFSET,
    bottom: FAB_OFFSET + FAB_SIZE + 12,
    minWidth: 220,
    maxWidth: 300,
    zIndex: ACTION_FAB_Z.menu,
    elevation: 8,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.lineStrong,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  item: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  itemBody: { flexShrink: 1, gap: 2 },
  itemText: { fontFamily: font.medium, fontSize: 15, color: c.ink },
  itemSub: { fontFamily: font.regular, fontSize: 12, color: c.ink3 },
  fabWrap: {
    position: 'absolute',
    right: FAB_OFFSET,
    bottom: FAB_OFFSET,
    zIndex: ACTION_FAB_Z.fab,
    elevation: 10,
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.brand,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
}));

export default function ActionFab<K extends string>({
  items,
  fabTargetId,
  fabA11yKey,
  closeA11yKey,
  tourScope,
  tour,
  onPick,
}: ActionFabProps<K>) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  useBackClosable(menuOpen, () => setMenuOpen(false));

  // Tur mini menu (pola sama dengan menu "+ New Project" di Dashboard). Tur lengkap layar berhenti di FAB dan tidak
  // membuka menu; tur ini berjalan saat user pertama kali mengetuk FAB, lalu membuka dan menutup menu lewat aksi yang
  // didaftarkan di lingkup tourScope (dilepas saat unmount). Tur selesai, dilewati, atau ditutup dengan back menutup
  // menu lewat closeMenu (after langkah terakhir atau teardown).
  const { registerCoachActions, startTour, active: coachActive } = useCoachmark();
  const coachBusy = coachActive !== null;
  const coachBusyRef = useRef(coachBusy);
  coachBusyRef.current = coachBusy;
  useEffect(
    () =>
      registerCoachActions(tourScope, {
        openMenu: () => setMenuOpen(true),
        closeMenu: () => setMenuOpen(false),
      }),
    [registerCoachActions, tourScope],
  );
  // Pemicu: sekali per kemunculan FAB, saat menu terbuka karena ketukan user (ketukan diabaikan selama tur lain
  // berjalan) dan penanda lingkup tourScope belum ada. Menunggu sampai item terpasang. Menu terdaftar di OverlayStack
  // (useBackClosable di atas), jadi satu entri itu tidak dihitung sebagai penghalang.
  const { bannerShown } = useContext(CoachGateContext);
  const overlayStack = useOverlayStackRef();
  const fabTourStartedRef = useRef(false);
  useEffect(() => {
    if (!menuOpen || fabTourStartedRef.current || coachBusy) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void loadCoachSeen(tourScope).then((seen) => {
      if (cancelled) return;
      timer = setTimeout(() => {
        if (cancelled || fabTourStartedRef.current) return;
        const blocked = bannerShown || overlayStack.count() > 1 || coachBusyRef.current;
        if (!shouldStartTour({ seen, ready: true, blocked })) return;
        fabTourStartedRef.current = true;
        startTour(tourScope, tour, 'screen');
      }, FAB_TOUR_DELAY_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [menuOpen, coachBusy, bannerShown, overlayStack, startTour, tourScope, tour]);

  // Selama tur berjalan, FAB, penutup, dan item tidak merespons ketukan: ketukan di lubang sorotan tidak boleh
  // membuka, menutup, atau menjalankan item di tengah tur. Item nonaktif juga tidak menjalankan apa pun.
  const toggleMenu = () => {
    if (coachBusy) return;
    setMenuOpen(toggleFabMenu(menuOpen));
  };

  const closeMenu = () => {
    if (coachBusyRef.current) return;
    setMenuOpen(false);
  };

  const pickItem = (key: K, disabled: boolean) => {
    if (!canPickFabItem({ coachBusy: coachBusyRef.current, disabled })) return;
    setMenuOpen(false);
    onPick(key);
  };

  return (
    <>
      {menuOpen && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(closeA11yKey)}
            onPress={closeMenu}
            style={s.backdrop}
          />
          <View style={s.menu} accessibilityRole="menu">
            {items.map((item) => {
              const disabled = item.disabled === true;
              return (
                <CoachTarget key={item.key} id={item.targetId}>
                  <Pressable
                    accessibilityRole="menuitem"
                    accessibilityLabel={t(item.a11yKey)}
                    accessibilityState={disabled ? { disabled: true } : undefined}
                    onPress={() => pickItem(item.key, disabled)}
                    style={({ pressed }) => [s.item, pressed && !disabled && { backgroundColor: c.surface2 }]}
                  >
                    <Ionicons name={item.icon} size={20} color={disabled ? c.ink3 : c.brand} />
                    <View style={s.itemBody}>
                      <Text style={[s.itemText, disabled && { color: c.ink3 }]}>{t(item.labelKey)}</Text>
                      <Text style={s.itemSub}>{t(item.subtitleKey)}</Text>
                    </View>
                  </Pressable>
                </CoachTarget>
              );
            })}
          </View>
        </>
      )}
      <View style={s.fabWrap} pointerEvents="box-none">
        <CoachTarget id={fabTargetId}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(fabA11yKey)}
            accessibilityState={{ expanded: menuOpen }}
            onPress={toggleMenu}
            style={({ pressed }) => [s.fab, pressed && { backgroundColor: c.brandPress }]}
          >
            <Ionicons name={menuOpen ? 'close' : 'add'} size={28} color={c.onBrand} />
          </Pressable>
        </CoachTarget>
      </View>
    </>
  );
}
