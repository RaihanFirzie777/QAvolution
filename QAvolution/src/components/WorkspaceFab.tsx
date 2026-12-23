// src/components/WorkspaceFab.tsx
// Phase 11 Part 4 (Requirement 25.1 sampai 25.3): tombol melayang (FAB) di kanan bawah tab Workspace dengan Menu_FAB
// inline (bukan Modal) berisi Doc Trasher dan SQA Generate. Dirender di dalam View root WorkspaceScreen dengan
// position absolute; tab bar dirender MainTabNavigator di luar layar, jadi FAB selalu berada di atas tab bar.
// Menu terdaftar di OverlayStack saat terbuka, jadi back sistem menutupnya. Lapisan memakai WORKSPACE_FAB_Z (di bawah
// overlay coachmark, zIndex 9999). Requirement 29.2: tur mini Menu_FAB (WORKSPACE_FAB_TOUR) saat FAB pertama kali diketuk.

import React, { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useCoachmark } from './coach/CoachmarkProvider';
import CoachTarget from './coach/CoachTarget';
import { WORKSPACE_FAB_SCOPE, WORKSPACE_FAB_TOUR } from '../constants/coachSteps';
import { CoachGateContext } from '../hooks/useScreenTour';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable, useOverlayStackRef } from '../navigation/OverlayStack';
import { loadCoachSeen, shouldStartTour } from '../utils/coachmark';
import { font, radius } from '../theme/palette';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import {
  WORKSPACE_FAB_ITEMS,
  WORKSPACE_FAB_TARGET,
  WORKSPACE_FAB_Z,
  runWorkspaceFabItem,
  toggleFabMenu,
  type WorkspaceFabKey,
} from '../utils/workspaceFab';

export type WorkspaceFabProps = {
  /** Item "Doc Trasher": membuka sub-layar Doc Trasher di Workspace. */
  onTrasher: () => void;
  /** Item "SQA Generate": membuka sub-layar SQA Generate di Workspace. */
  onSqa: () => void;
};

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const ICON_OF: Record<WorkspaceFabKey, IconName> = {
  trasher: 'trash-outline',
  sqa: 'git-network-outline',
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
    zIndex: WORKSPACE_FAB_Z.backdrop,
    elevation: 6,
  },
  menu: {
    position: 'absolute',
    right: FAB_OFFSET,
    bottom: FAB_OFFSET + FAB_SIZE + 12,
    minWidth: 220,
    maxWidth: 300,
    zIndex: WORKSPACE_FAB_Z.menu,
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
    zIndex: WORKSPACE_FAB_Z.fab,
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

export default function WorkspaceFab({ onTrasher, onSqa }: WorkspaceFabProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  useBackClosable(menuOpen, () => setMenuOpen(false));

  // Tur mini Menu_FAB (Requirement 29.2, pola sama dengan menu "+ New Project" di Dashboard). Tur lengkap Workspace
  // berhenti di FAB dan tidak membuka menu; tur ini berjalan saat user pertama kali mengetuk FAB, lalu membuka dan
  // menutup menu lewat aksi yang didaftarkan di lingkup WORKSPACE_FAB_SCOPE (dilepas saat unmount). Tur selesai,
  // dilewati, atau ditutup dengan back menutup menu lewat closeMenu (after langkah terakhir atau teardown).
  const { registerCoachActions, startTour, active: coachActive } = useCoachmark();
  const coachBusy = coachActive !== null;
  const coachBusyRef = useRef(coachBusy);
  coachBusyRef.current = coachBusy;
  useEffect(
    () =>
      registerCoachActions(WORKSPACE_FAB_SCOPE, {
        openMenu: () => setMenuOpen(true),
        closeMenu: () => setMenuOpen(false),
      }),
    [registerCoachActions],
  );
  // Pemicu: sekali per kemunculan FAB, saat menu terbuka karena ketukan user (ketukan diabaikan selama tur lain
  // berjalan) dan penanda qavolution.coach.workspace.fab.v1 belum ada. Menunggu sampai item terpasang. Menu terdaftar
  // di OverlayStack (useBackClosable di atas), jadi satu entri itu tidak dihitung sebagai penghalang.
  const { bannerShown } = useContext(CoachGateContext);
  const overlayStack = useOverlayStackRef();
  const fabTourStartedRef = useRef(false);
  useEffect(() => {
    if (!menuOpen || fabTourStartedRef.current || coachBusy) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void loadCoachSeen(WORKSPACE_FAB_SCOPE).then((seen) => {
      if (cancelled) return;
      timer = setTimeout(() => {
        if (cancelled || fabTourStartedRef.current) return;
        const blocked = bannerShown || overlayStack.count() > 1 || coachBusyRef.current;
        if (!shouldStartTour({ seen, ready: true, blocked })) return;
        fabTourStartedRef.current = true;
        startTour(WORKSPACE_FAB_SCOPE, WORKSPACE_FAB_TOUR, 'screen');
      }, FAB_TOUR_DELAY_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [menuOpen, coachBusy, bannerShown, overlayStack, startTour]);

  // Selama tur berjalan, FAB, penutup, dan item tidak merespons ketukan: ketukan di lubang sorotan tidak boleh
  // membuka, menutup, atau menjalankan item di tengah tur.
  const toggleMenu = () => {
    if (coachBusy) return;
    setMenuOpen(toggleFabMenu(menuOpen));
  };

  const closeMenu = () => {
    if (coachBusyRef.current) return;
    setMenuOpen(false);
  };

  const pickItem = (key: WorkspaceFabKey) => {
    if (coachBusyRef.current) return;
    setMenuOpen(false);
    runWorkspaceFabItem(key, { onTrasher, onSqa });
  };

  return (
    <>
      {menuOpen && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ws.fab.close')}
            onPress={closeMenu}
            style={s.backdrop}
          />
          <View style={s.menu} accessibilityRole="menu">
            {WORKSPACE_FAB_ITEMS.map((item) => (
              <CoachTarget key={item.key} id={item.targetId}>
                <Pressable
                  accessibilityRole="menuitem"
                  accessibilityLabel={t(item.a11yKey)}
                  onPress={() => pickItem(item.key)}
                  style={({ pressed }) => [s.item, pressed && { backgroundColor: c.surface2 }]}
                >
                  <Ionicons name={ICON_OF[item.key]} size={20} color={c.brand} />
                  <View style={s.itemBody}>
                    <Text style={s.itemText}>{t(item.labelKey)}</Text>
                    <Text style={s.itemSub}>{t(item.subtitleKey)}</Text>
                  </View>
                </Pressable>
              </CoachTarget>
            ))}
          </View>
        </>
      )}
      <View style={s.fabWrap} pointerEvents="box-none">
        <CoachTarget id={WORKSPACE_FAB_TARGET}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ws.fab.a11y')}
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
