// src/screens/DashboardScreen.tsx
// Dashboard tab of the Main Menu: Product_Picker, Quick_History and Sprint_Summary
// (Req 2, 3, 4). MainTabNavigator owns only the tab bar; this screen renders its own AppBar.

import React, { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import CalendarPicker from '../components/CalendarPicker';
import { BrandIcon } from '../components/brand/Brand';
import RecentProjectsTable from '../components/RecentProjectsTable';
import { useCoachmark } from '../components/coach/CoachmarkProvider';
import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import {
  AppBar,
  Button,
  Card,
  Content,
  EmptyState,
  Field,
  ListGroup,
  Notice,
  Row,
  Screen,
  SectionLabel,
  Stats,
  Tag,
  Txt,
} from '../components/ui';
import { PRODUCT_APPS, SPRINT_WORKING_DAYS, type ProductApp } from '../constants/config';
import { openProductApp } from '../services/openApp';
import { setActiveProduct } from '../store/mutations';
import { quickHistory } from '../store/selectors';
import { sprintScenarioSummary } from '../store/sprintScenarioSummary';
import { recentProjects } from '../store/projectActivity';
import { isoToLocalDate, sprintRangeFor, sprintWindowFor } from '../store/sprintRange';
import { useSnackbar } from '../components/SnackbarProvider';
import {
  countWorkingDays,
  formatSprintDate,
  formatSprintInput,
  validateSprintRange,
  type SprintRangeError,
} from '../utils/sprint';
import { useStore } from '../store/StoreProvider';
import {
  formatHistoryTime,
  formatPercent1,
  historyDescriptionParts,
  sprintExecution,
  type SprintExecution,
} from '../utils/dashboardView';
import {
  NEW_PROJECT_MENU_ITEMS,
  runNewProjectMenuItem,
  toggleMenu,
  type NewProjectMenuKey,
} from '../utils/newProjectMenu';
import { useBackClosable, useOverlayStackRef } from '../navigation/OverlayStack';
import { DASHBOARD_MENU_SCOPE, DASHBOARD_MENU_TOUR } from '../constants/coachSteps';
import { CoachGateContext } from '../hooks/useScreenTour';
import { loadCoachSeen, shouldStartTour } from '../utils/coachmark';
import SelectProductScreen, { ProductLogo } from './SelectProductScreen';
import { useI18n } from '../i18n/I18nProvider';
import { font, radius } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';
import type { Project } from '../types/scenario';
import type { Activity } from '../types/workspace';
import { recentOpenTarget } from '../utils/recentProjectOpen';
import type { Session } from '../utils/tokenStorage';
import type { ScenarioStep } from './scenario/ScenarioFlow';

/**
 * Tinggi maksimum daftar Riwayat_Terakhir (Requirement 112.2): kira-kira lima entri terlihat, sisanya
 * (hingga 10 entri, Requirement 112.1) di-scroll. Satu entri (Tag dan waktu sebaris, deskripsi satu baris)
 * = padding 14x2 (28) + baris 1 max(Tag ~20, meta 17) (20) + gap 6 + sub 19 = 73. Lima entri + 4 garis
 * pemisah (1) + border ListGroup 2 = 5 x 73 + 4 + 2 = 371, dibulatkan ke 376 agar garis pemisah dan
 * sedikit isi entri keenam terlihat sebagai tanda masih bisa di-scroll.
 */
const HISTORY_MAX_HEIGHT = 376;

/** Jeda (ms) setelah menu terbuka sebelum tur mini item dimulai, agar item sudah terpasang dan terukur. */
const MENU_TOUR_DELAY_MS = 400;

type Props = {
  /** Opens the new-project form for the given product (the active product). */
  onStartScenario?: (productId: string) => void;
  /** Opens a Draft project at `editor` or an Approved project at `run`. */
  onResumeScenario?: (projectId: string, step: ScenarioStep) => void;
  /** Phase 8: opens the import screen (Tombol_Generate). Only called when a Draft project exists. */
  onStartImport?: () => void;
  /** Phase 11 Part 3b: opens Collab - Join Project ('collab') or Restore From SC Page (Creator) ('restore'). */
  onStartShareImport?: (mode: 'collab' | 'restore') => void;
  /** Phase 11 Part 3 findings: membuka Detail project (tab Workspace) untuk project Completed dari tabel terbaru. */
  onOpenProjectDetail?: (projectId: string) => void;
  /** Phase 11 Part 3 findings: tautan "Lihat semua di Workspace". */
  onOpenWorkspace?: () => void;
  /** Logged-in session; its personal number is shown in the app bar. */
  session?: Session;
};

/** Local Date to ISO YYYY-MM-DD. */
function dateToIso(d: Date): string {
  const p = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${String(d.getFullYear()).padStart(4, '0')}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function DashboardScreen({
  onStartScenario,
  onResumeScenario,
  onStartImport,
  onStartShareImport,
  onOpenProjectDetail,
  onOpenWorkspace,
  session,
}: Props = {}) {
  const { state, dispatch } = useStore();
  const { t, tm } = useI18n();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ productId: string; text: string } | null>(null);
  // True after "Buat Scenario Baru" was pressed with no active product. The next
  // product picked in the picker then opens the new-project form.
  const [pendingStart, setPendingStart] = useState(false);
  const [selectOpen, setSelectOpen] = useState(false);
  // Hook dipanggil sebelum return bersyarat (pola ProfileScreen).
  useBackClosable(selectOpen, () => setSelectOpen(false));
  const busy = useRef(false);
  const coachScroll = useCoachScroller('dashboard');

  const activeProduct: ProductApp | undefined = PRODUCT_APPS.find(
    (p) => p.id === state.activeProductId,
  );
  // Tabel "Scenario Projects": 3 project terakhir yang dibuka atau diubah user (semua status) di produk aktif.
  const recent = activeProduct ? recentProjects(state, activeProduct.id) : [];
  const openRecent = (project: Project) => {
    const target = recentOpenTarget(project.status);
    if (target === 'detail') onOpenProjectDetail?.(project.id);
    else onResumeScenario?.(project.id, target);
  };

  const handleSelect = (id: string) => {
    dispatch((s) => setActiveProduct(s, id));
    setSelectOpen(false);
    if (pendingStart) {
      setPendingStart(false);
      onStartScenario?.(id);
    }
  };

  const handleStartScenario = () => {
    if (activeProduct) {
      onStartScenario?.(activeProduct.id);
      return;
    }
    setPendingStart(true);
    setSelectOpen(true);
  };

  // Generate membuka form project dan impor. Project Draft dibuat di layar itu (Revisi R1).
  const handleGenerate = () => {
    onStartImport?.();
  };

  const handleOpen = async (app: ProductApp) => {
    if (busy.current) return;
    busy.current = true;
    setOpeningId(app.id);
    setMessage(null);
    try {
      const res = await openProductApp(app);
      if (!res.ok) setMessage({ productId: app.id, text: res.message });
    } finally {
      busy.current = false;
      setOpeningId(null);
    }
  };

  const { c } = useTheme();
  // Menu "+ New Project" (dropdown inline, bukan Modal). Posisi diukur terhadap View root agar tidak terpotong ScrollView.
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 0, right: 16 });
  const rootRef = useRef<React.ElementRef<typeof View>>(null);
  const menuBtnRef = useRef<React.ElementRef<typeof View>>(null);
  useBackClosable(menuOpen, () => setMenuOpen(false));
  const openNewProjectMenu = () => {
    const root = rootRef.current;
    const btn = menuBtnRef.current;
    if (!root || !btn) {
      setMenuOpen(true);
      return;
    }
    root.measureInWindow((rx, ry, rw) => {
      btn.measureInWindow((bx, by, bw, bh) => {
        setMenuPos({ top: by - ry + bh + 4, right: Math.max(8, rw - (bx - rx + bw)) });
        setMenuOpen(true);
      });
    });
  };
  // Tur coachmark: tur Dashboard dan "Fitur baru" berhenti di tombol dan TIDAK membuka menu. Tur mini item menu
  // (DASHBOARD_MENU_TOUR) berjalan saat user mengetuk tombol untuk pertama kali; ia membuka dan menutup menu lewat aksi
  // yang didaftarkan di lingkup DASHBOARD_MENU_SCOPE (dilepas saat unmount).
  const { registerCoachActions, startTour, active: coachActive } = useCoachmark();
  const coachBusy = coachActive !== null;
  const coachBusyRef = useRef(coachBusy);
  coachBusyRef.current = coachBusy;
  // Selama tur berjalan, tombol dan item menu tidak merespons ketukan: ketukan di lubang sorotan tidak boleh membuka
  // menu, menjalankan item, atau menutup menu di tengah tur.
  const toggleNewProjectMenu = () => {
    if (coachBusy) return;
    if (menuOpen) setMenuOpen(toggleMenu(menuOpen));
    else openNewProjectMenu();
  };
  const openMenuRef = useRef(openNewProjectMenu);
  openMenuRef.current = openNewProjectMenu;
  useEffect(
    () =>
      registerCoachActions(DASHBOARD_MENU_SCOPE, {
        openMenu: () => openMenuRef.current(),
        closeMenu: () => setMenuOpen(false),
      }),
    [registerCoachActions],
  );
  // Pemicu tur mini: sekali per kemunculan layar, saat menu terbuka karena ketukan user dan penanda
  // qavolution.coach.dashboard.menu.v1 belum ada. Menunggu sampai item terpasang. Menu terdaftar di OverlayStack
  // (useBackClosable di atas), jadi satu entri itu tidak dihitung sebagai penghalang.
  const { bannerShown } = useContext(CoachGateContext);
  const overlayStack = useOverlayStackRef();
  const menuTourStartedRef = useRef(false);
  useEffect(() => {
    if (!menuOpen || menuTourStartedRef.current || coachBusy) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void loadCoachSeen(DASHBOARD_MENU_SCOPE).then((seen) => {
      if (cancelled) return;
      timer = setTimeout(() => {
        if (cancelled || menuTourStartedRef.current) return;
        const blocked = bannerShown || overlayStack.count() > 1 || coachBusyRef.current;
        if (!shouldStartTour({ seen, ready: true, blocked })) return;
        menuTourStartedRef.current = true;
        startTour(DASHBOARD_MENU_SCOPE, DASHBOARD_MENU_TOUR, 'screen');
      }, MENU_TOUR_DELAY_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [menuOpen, coachBusy, bannerShown, overlayStack, startTour]);
  const pickMenuItem = (key: NewProjectMenuKey) => {
    if (coachBusyRef.current) return;
    setMenuOpen(false);
    runNewProjectMenuItem(key, {
      onManual: handleStartScenario,
      onGenerate: handleGenerate,
      onShareImport: (mode) => onStartShareImport?.(mode),
    });
  };

  if (selectOpen) {
    return (
      <SelectProductScreen
        activeProductId={activeProduct?.id ?? null}
        onSelect={handleSelect}
        onBack={() => setSelectOpen(false)}
      />
    );
  }
  return (
    <View ref={rootRef} collapsable={false} style={{ flex: 1 }}>
    <Screen>
      <AppBar
        title={t('dash.title')}
        left={<BrandIcon size={28} />}
        right={session ? <Tag label={t('dash.pn', { pn: session.personalNumber })} mono /> : undefined}
      />
      <Content gap={20} {...coachScroll}>
        {/* Product_Picker: satu baris. Tanpa produk aktif = baris pilih; dengan produk aktif = baris produk + Open. */}
        <View>
          {/* Sasaran coachmark: judul + baris (selalu terdaftar agar tur tidak melewati langkah ini). */}
          <CoachTarget id="dash.product">
            <SectionLabel text={t('dash.pickTitle')} />
            <ListGroup>
              {activeProduct ? (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Row
                      onPress={() => setSelectOpen(true)}
                      accessibilityLabel={t('dash.changeA11y', { name: activeProduct.name })}
                      leading={<ProductLogo id={activeProduct.id} name={activeProduct.name} size={40} selected />}
                      title={activeProduct.name}
                      subtitle={t('dash.activeProduct')}
                      chevron
                    />
                  </View>
                  <View style={{ paddingRight: 14 }}>
                    <Button
                      label={t('dash.open')}
                      accessibilityLabel={t('dash.openA11y', { name: activeProduct.name })}
                      variant="secondary"
                      size="sm"
                      disabled={openingId !== null}
                      onPress={() => handleOpen(activeProduct)}
                    />
                  </View>
                </View>
              ) : (
                <Row
                  onPress={() => setSelectOpen(true)}
                  accessibilityLabel={t('dash.selectProduct')}
                  title={t('dash.selectProduct')}
                  chevron
                />
              )}
            </ListGroup>
          </CoachTarget>
          {activeProduct && message?.productId === activeProduct.id && (
            <View style={{ marginTop: 8 }}>
              <Notice text={tm(message.text)} tone="danger" icon="alert-circle-outline" />
            </View>
          )}
        </View>
        {/* Scenario projects: judul di kiri, tombol "+ New Project" (dropdown inline) di kanan. */}
        <View style={{ gap: 10 }}>
          <SectionLabel
            text={t('dash.scenarioTitle')}
            right={
              <CoachTarget id="dash.newProject">
                <View ref={menuBtnRef} collapsable={false}>
                  <Button
                    label={`${t('dash.newProject')} \u25BE`}
                    size="sm"
                    accessibilityLabel={t('dash.newProject')}
                    onPress={toggleNewProjectMenu}
                  />
                </View>
              </CoachTarget>
            }
          />
          {pendingStart && <Notice text={t('dash.noProduct')} tone="danger" icon="alert-circle-outline" />}
          {/* Tabel 3 project terbaru. Area selalu tampil dengan tinggi tetap, walau kosong. */}
          <CoachTarget id="dash.recent">
            <RecentProjectsTable
              rows={recent}
              emptyText={activeProduct ? t('dash.recent.empty') : t('dash.recent.noProduct')}
              onOpen={openRecent}
              hintFor={(project) =>
                project.status === 'Draft'
                  ? t('dash.resumeDraft')
                  : project.status === 'Approved'
                    ? t('dash.resumeApproved')
                    : undefined
              }
            />
          </CoachTarget>
          <View style={{ alignItems: 'flex-end' }}>
            <CoachTarget id="dash.viewAll">
              <Pressable
                onPress={() => onOpenWorkspace?.()}
                accessibilityRole="link"
                accessibilityLabel={t('dash.viewAll')}
                style={{ paddingVertical: 6 }}
              >
                <Text
                  style={{ fontFamily: font.medium, fontSize: 14, color: c.brand }}
                >
                  {t('dash.viewAll')}
                </Text>
              </Pressable>
            </CoachTarget>
          </View>
        </View>

        {activeProduct ? (
          <ActiveProductSections productId={activeProduct.id} productName={activeProduct.name} />
        ) : (
          <CoachTarget id="dash.sprint">
            <EmptyState title={t('dash.noActiveTitle')} body={t('dash.noActiveBody')} />
          </CoachTarget>
        )}
      </Content>
    </Screen>
    {menuOpen && (
      <>
        <Pressable
          accessibilityLabel={t('dash.newProject')}
          onPress={() => setMenuOpen(false)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 40, elevation: 6 }}
        />
        <View
          style={{
            position: 'absolute',
            top: menuPos.top,
            right: menuPos.right,
            minWidth: 220,
            zIndex: 50,
            elevation: 8,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.lineStrong,
            borderRadius: radius.md,
            overflow: 'hidden',
          }}
        >
          {NEW_PROJECT_MENU_ITEMS.map((item) => (
            <CoachTarget key={item.key} id={item.targetId}>
              <Pressable
                accessibilityRole="menuitem"
                accessibilityLabel={t(item.labelKey)}
                onPress={() => pickMenuItem(item.key)}
                style={{ minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' }}
              >
                <Text style={{ fontFamily: font.regular, fontSize: 15, color: c.ink }}>{t(item.labelKey)}</Text>
              </Pressable>
            </CoachTarget>
          ))}
        </View>
      </>
    )}
    </View>
  );
}

/** Field-shaped button showing the chosen date; opens a CalendarPicker on press. */
function DateField({
  value,
  placeholder,
  invalid,
  accessibilityLabel,
  onPress,
}: {
  value: Date | null;
  placeholder: string;
  invalid?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{
        minHeight: 48,
        borderWidth: 1,
        borderRadius: radius.md,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: c.surface,
        borderColor: invalid ? c.danger : c.lineStrong,
      }}
    >
      <Text style={{ fontFamily: font.regular, fontSize: 15, color: value ? c.ink : c.placeholder }}>
        {value ? formatSprintDate(value) : placeholder}
      </Text>
      <Ionicons name="calendar-outline" size={20} color={c.ink2} />
    </Pressable>
  );
}

/** Progres_Sprint: label + "<done> / <total> (<pct>)" dan bar bertumpuk Pass/Fail/Blocked (Requirement 103). */
function SprintProgress({ execution }: { execution: SprintExecution }) {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const vars = { done: execution.executed, total: execution.total, pct: formatPercent1(execution.percent, lang) };
  const seg = execution.segments;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Txt variant="sub" style={{ flexShrink: 1 }}>{t('dash.sprintProgress')}</Txt>
        <Txt variant="sub" style={{ fontFamily: font.semibold, color: c.ink }}>
          {t('dash.sprintProgressValue', vars)}
        </Txt>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('dash.sprintProgressA11y', vars)}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(execution.percent) }}
        style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.neutralTile }}
      >
        <View style={{ width: `${seg.pass}%`, backgroundColor: c.ok }} />
        <View style={{ width: `${seg.fail}%`, backgroundColor: c.danger }} />
        <View style={{ width: `${seg.blocked}%`, backgroundColor: c.warn }} />
      </View>
    </View>
  );
}

type SectionsProps = { productId: string; productName: string };

function ActiveProductSections({ productId, productName }: SectionsProps) {
  const { state, setSprintRange, clearSprintRange } = useStore();
  const { t, tm, lang } = useI18n();
  const { c } = useTheme();
  const snackbar = useSnackbar();
  // Waktu ringkas Riwayat_Terakhir dibandingkan dengan saat render (tahun hanya bila berbeda).
  const now = new Date();

  const [editing, setEditing] = useState(false);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);
  const [errors, setErrors] = useState<SprintRangeError>({});

  // Custom range (Req 7.6) when stored, otherwise the automatic window (Req 7.7).
  // Recomputed on every render so the window and counts always reflect today (Req 4.5).
  const customRange = sprintRangeFor(state, productId);
  const customStart = customRange ? isoToLocalDate(customRange.start) : null;
  const customEnd = customRange ? isoToLocalDate(customRange.end) : null;
  const sprintWindow = sprintWindowFor(state, productId, new Date());
  const workingDayCount =
    customStart && customEnd ? countWorkingDays(customStart, customEnd) : SPRINT_WORKING_DAYS;

  const openForm = () => {
    setStartDate(customStart);
    setEndDate(customEnd);
    setPicker(null);
    setErrors({});
    setEditing(true);
  };

  // D18: a start date after the chosen end date clears the end date (shown as required on save).
  const handlePickStart = (d: Date) => {
    setStartDate(d);
    if (endDate && d.getTime() > endDate.getTime()) setEndDate(null);
    setErrors((e) => ({ ...e, start: undefined, order: undefined }));
    setPicker(null);
  };

  const handlePickEnd = (d: Date) => {
    setEndDate(d);
    setErrors((e) => ({ ...e, end: undefined, order: undefined }));
    setPicker(null);
  };

  const handleSave = () => {
    const result = validateSprintRange({
      start: startDate ? formatSprintInput(startDate) : '',
      end: endDate ? formatSprintInput(endDate) : '',
    });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSprintRange(productId, dateToIso(result.start), dateToIso(result.end));
    setErrors({});
    setEditing(false);
    snackbar.show(t('dash.sprintSaved'));
  };

  const handleReset = () => {
    clearSprintRange(productId);
    setErrors({});
    setEditing(false);
    snackbar.show(t('dash.sprintResetDone'));
  };

  const errorText = (code?: 'required' | 'invalid' | 'end_before_start'): string | undefined =>
    code === 'required'
      ? t('dash.sprintErrRequired')
      : code === 'invalid'
        ? t('dash.sprintErrInvalid')
        : code === 'end_before_start'
          ? t('dash.sprintErrOrder')
          : undefined;

  const counts = sprintScenarioSummary(state, productId, sprintWindow);
  const history: Activity[] = quickHistory(state, productId);
  const execution = sprintExecution({ pass: counts.pass, fail: counts.fail, blocked: counts.blocked, total: counts.testCases });

  return (
    <>
      {/* Sprint_Summary */}
      <CoachTarget id="dash.sprint">
        <SectionLabel text={t('dash.sprintTitle')} />
        <Card>
          {/* Header Kartu_Sprint: teks di kiri, tombol kecil "Atur tanggal" di kanan atas (disembunyikan saat form terbuka). */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt variant="title">{productName}</Txt>
              <Txt variant="rowTitle">
                {formatSprintDate(sprintWindow.startDate)} – {formatSprintDate(sprintWindow.endDate)}
              </Txt>
              <Txt variant="small">{t('dash.sprintDays', { n: workingDayCount })}</Txt>
            </View>
            {!editing && (
              <Button label={t('dash.sprintSet')} variant="secondary" size="sm" onPress={openForm} />
            )}
          </View>
          {editing && (
            <View style={{ gap: 12 }}>
              <Field label={t('dash.sprintStart')} error={errorText(errors.start)}>
                <DateField
                  value={startDate}
                  placeholder={t('dash.sprintSelectDate')}
                  invalid={!!errors.start}
                  accessibilityLabel={t('dash.sprintStart')}
                  onPress={() => setPicker('start')}
                />
              </Field>
              <Field
                label={t('dash.sprintEnd')}
                error={errorText(errors.end ?? errors.order)}
              >
                <DateField
                  value={endDate}
                  placeholder={t('dash.sprintSelectDate')}
                  invalid={!!errors.end || !!errors.order}
                  accessibilityLabel={t('dash.sprintEnd')}
                  onPress={() => setPicker('end')}
                />
              </Field>
              <CalendarPicker
                visible={picker === 'start'}
                value={startDate}
                title={t('dash.sprintPickStart')}
                onSelect={handlePickStart}
                onClose={() => setPicker(null)}
              />
              <CalendarPicker
                visible={picker === 'end'}
                value={endDate}
                minDate={startDate}
                title={t('dash.sprintPickEnd')}
                onSelect={handlePickEnd}
                onClose={() => setPicker(null)}
              />
              <Button label={t('dash.sprintSave')} onPress={handleSave} />
              <Button label={t('dash.sprintReset')} variant="secondary" onPress={handleReset} />
              <Button label={t('dash.sprintCancel')} variant="ghost" onPress={() => setEditing(false)} />
            </View>
          )}
        </Card>
        <View style={{ gap: 12, marginTop: 12 }}>
          <Card>
            <Stats
              items={[
                { label: t('dash.statProject'), value: counts.projects },
                { label: t('dash.statDone'), value: counts.doneProjects },
                { label: t('dash.statInProgress'), value: counts.inProgressProjects },
                { label: t('dash.statDraft'), value: counts.draftProjects },
              ]}
            />
          </Card>
          <Card>
            <SprintProgress execution={execution} />
            <Stats
              items={[
                { label: t('dash.statTestCase'), value: counts.testCases, wrap: true },
                { label: t('result.Pass'), value: counts.pass, tone: 'ok' },
                { label: t('result.Fail'), value: counts.fail, tone: 'danger' },
                { label: t('dash.statNotYet'), value: counts.notYet },
              ]}
            />
          </Card>
        </View>
      </CoachTarget>

      {/* Quick_History */}
      <View>
        <SectionLabel text={t('dash.historyTitle')} />
        {history.length === 0 ? (
          <EmptyState body={t('dash.historyEmpty')} />
        ) : (
          // Requirement 112.2: tinggi maksimum sehingga kira-kira lima entri terlihat; sisanya di-scroll dalam kartu.
          <ScrollView
            style={{ maxHeight: HISTORY_MAX_HEIGHT }}
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
            <ListGroup>
              {history.map((a) => (
                <View key={a.id} style={{ padding: 14, gap: 6 }}>
                  {/* Baris 1: Tag jenis di kiri, waktu ringkas di kanan. */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Tag label={tm(a.type)} tone="brand" />
                    <Txt variant="meta" numberOfLines={1}>{formatHistoryTime(a.createdAt, lang, now)}</Txt>
                  </View>
                  {/* Baris 2: deskripsi; judul scenario tebal, key Jira monospace. */}
                  <Txt variant="sub">
                    {historyDescriptionParts(tm(a.description)).map((p, i) =>
                      p.kind === 'bold' ? (
                        <Txt key={`${a.id}-${i}`} variant="sub" style={{ fontFamily: font.semibold, color: c.ink }}>
                          {p.text}
                        </Txt>
                      ) : p.kind === 'mono' ? (
                        <Txt key={`${a.id}-${i}`} variant="sub" style={{ fontFamily: font.mono }}>
                          {p.text}
                        </Txt>
                      ) : (
                        <React.Fragment key={`${a.id}-${i}`}>{p.text}</React.Fragment>
                      ),
                    )}
                  </Txt>
                </View>
              ))}
            </ListGroup>
          </ScrollView>
        )}
      </View>
    </>
  );
}
