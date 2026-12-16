// src/screens/DashboardScreen.tsx
// Dashboard tab of the Main Menu: Product_Picker, Quick_History and Sprint_Summary
// (Req 2, 3, 4). MainTabNavigator owns only the tab bar; this screen renders its own AppBar.

import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppCard from '../components/AppCard';
import CalendarPicker from '../components/CalendarPicker';
import { BrandIcon } from '../components/brand/Brand';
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
import { getProductLogo } from '../constants/productLogos';
import { PRODUCT_APPS, SPRINT_WORKING_DAYS, type ProductApp } from '../constants/config';
import { openProductApp } from '../services/openApp';
import { setActiveProduct } from '../store/mutations';
import { quickHistory } from '../store/selectors';
import { sprintScenarioSummary } from '../store/sprintScenarioSummary';
import { projectsForResume } from '../store/scenario';
import { sprintRangeFor } from '../store/sprintRange';
import { useSnackbar } from '../components/SnackbarProvider';
import {
  computeSprintWindow,
  countWorkingDays,
  formatSprintDate,
  formatSprintInput,
  validateSprintRange,
  windowFromRange,
  type SprintRangeError,
} from '../utils/sprint';
import { useStore } from '../store/StoreProvider';
import { useI18n } from '../i18n/I18nProvider';
import { font, radius } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';
import type { Activity } from '../types/workspace';
import type { Session } from '../utils/tokenStorage';
import type { ScenarioStep } from './scenario/ScenarioFlow';

/**
 * Tinggi maksimum daftar Recent History (Requirement 112.2): kira-kira lima entri terlihat, sisanya
 * (hingga 10 entri, Requirement 112.1) di-scroll. Satu entri satu baris deskripsi = padding 14x2 +
 * Tag ~20 + gap 6 + sub 19 + gap 6 + meta 17 = ~96, plus garis pemisah 1. Lima entri + border
 * kartu 2 = ~486, dibulatkan ke 490 agar entri keenam tidak ikut terlihat.
 */
const HISTORY_MAX_HEIGHT = 490;

type Props = {
  /** Opens the new-project form for the given product (the active product). */
  onStartScenario?: (productId: string) => void;
  /** Opens a Draft project at `editor` or an Approved project at `run`. */
  onResumeScenario?: (projectId: string, step: ScenarioStep) => void;
  /** Phase 8: opens the import screen (Tombol_Generate). Only called when a Draft project exists. */
  onStartImport?: () => void;
  /** Logged-in session; its personal number is shown in the app bar. */
  session?: Session;
};

/** Localized date-time, e.g. "5 Jan 2025 14.30". Falls back to the raw value. */
function formatTimestamp(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** ISO YYYY-MM-DD to a local-midnight Date; null when unreadable. */
function isoToDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Local Date to ISO YYYY-MM-DD. */
function dateToIso(d: Date): string {
  const p = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${String(d.getFullYear()).padStart(4, '0')}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function DashboardScreen({
  onStartScenario,
  onResumeScenario,
  onStartImport,
  session,
}: Props = {}) {
  const { state, dispatch } = useStore();
  const { t, tm } = useI18n();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ productId: string; text: string } | null>(null);
  // True after "Buat Scenario Baru" was pressed with no active product. The next
  // product picked in the picker then opens the new-project form.
  const [pendingStart, setPendingStart] = useState(false);
  const busy = useRef(false);
  const coachScroll = useCoachScroller('dashboard');

  const activeProduct: ProductApp | undefined = PRODUCT_APPS.find(
    (p) => p.id === state.activeProductId,
  );
  const resumable = activeProduct ? projectsForResume(state, activeProduct.id) : [];

  const handleSelect = (id: string) => {
    dispatch((s) => setActiveProduct(s, id));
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

  return (
    <Screen>
      <AppBar
        title={t('dash.title')}
        left={<BrandIcon size={28} />}
        right={session ? <Tag label={t('dash.pn', { pn: session.personalNumber })} mono /> : undefined}
      />
      <Content gap={20} {...coachScroll}>
        {/* Product_Picker */}
        <View>
          {/* Sasaran coachmark hanya judul dan petunjuk (kecil), bukan seluruh kartu produk. */}
          <CoachTarget id="dash.product">
            <SectionLabel text={t('dash.pickTitle')} />
            <Txt variant="sub" style={{ marginBottom: 10 }}>
              {t('dash.pickHint')}
            </Txt>
          </CoachTarget>
          <ListGroup>
            {PRODUCT_APPS.map((app) => {
              const selected = app.id === activeProduct?.id;
              return (
                <View key={app.id}>
                  <AppCard
                    name={app.name}
                    subtitle={selected ? t('dash.activeProduct') : t('dash.tapToSelect')}
                    selected={selected}
                    logo={getProductLogo(app.id)}
                    loading={openingId === app.id}
                    onPress={() => handleSelect(app.id)}
                    trailing={
                      <Button
                        label={t('dash.open')}
                        accessibilityLabel={t('dash.openA11y', { name: app.name })}
                        variant="secondary"
                        size="sm"
                        icon="open-outline"
                        disabled={openingId !== null}
                        onPress={() => handleOpen(app)}
                      />
                    }
                  />
                  {message?.productId === app.id && (
                    <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
                      <Notice text={tm(message.text)} tone="danger" icon="alert-circle-outline" />
                    </View>
                  )}
                </View>
              );
            })}
          </ListGroup>
        </View>

        {/* Scenario_Testing */}
        <View style={{ gap: 10 }}>
          <SectionLabel text={t('dash.scenarioTitle')} />
          <CoachTarget id="dash.createManual">
            <Button label={t('dash.newScenario')} icon="add" onPress={handleStartScenario} />
          </CoachTarget>
          {pendingStart && <Notice text={t('dash.noProduct')} tone="danger" icon="alert-circle-outline" />}
          <CoachTarget id="dash.generate">
            <Button
              label={t('dash.generate')}
              icon="document-text-outline"
              variant="secondary"
              onPress={handleGenerate}
            />
          </CoachTarget>
        </View>

        {resumable.length > 0 && (
          <CoachTarget id="dash.myScenarios">
            <SectionLabel text={t('dash.myScenarios')} count={resumable.length} />
            <ListGroup>
              {resumable.map((project) => (
                <Row
                  key={project.id}
                  title={project.title}
                  subtitle={project.status === 'Approved' ? t('dash.resumeApproved') : t('dash.resumeDraft')}
                  chevron
                  onPress={() =>
                    onResumeScenario?.(project.id, project.status === 'Approved' ? 'run' : 'editor')
                  }
                />
              ))}
            </ListGroup>
          </CoachTarget>
        )}

        {activeProduct ? (
          <ActiveProductSections productId={activeProduct.id} productName={activeProduct.name} />
        ) : (
          <CoachTarget id="dash.sprint">
            <EmptyState title={t('dash.noActiveTitle')} body={t('dash.noActiveBody')} />
          </CoachTarget>
        )}
      </Content>
    </Screen>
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

type SectionsProps = { productId: string; productName: string };

function ActiveProductSections({ productId, productName }: SectionsProps) {
  const { state, setSprintRange, clearSprintRange } = useStore();
  const { t, tm, locale } = useI18n();
  const snackbar = useSnackbar();

  const [editing, setEditing] = useState(false);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);
  const [errors, setErrors] = useState<SprintRangeError>({});

  // Custom range (Req 7.6) when stored, otherwise the automatic window (Req 7.7).
  // Recomputed on every render so the window and counts always reflect today (Req 4.5).
  const customRange = sprintRangeFor(state, productId);
  const customStart = customRange ? isoToDate(customRange.start) : null;
  const customEnd = customRange ? isoToDate(customRange.end) : null;
  const sprintWindow =
    customStart && customEnd ? windowFromRange(customStart, customEnd) : computeSprintWindow(new Date());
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

  return (
    <>
      {/* Sprint_Summary */}
      <CoachTarget id="dash.sprint">
        <SectionLabel text={t('dash.sprintTitle')} />
        <Card>
          <Txt variant="title">{productName}</Txt>
          <View style={{ gap: 2 }}>
            <Txt variant="rowTitle">
              {formatSprintDate(sprintWindow.startDate)} – {formatSprintDate(sprintWindow.endDate)}
            </Txt>
            <Txt variant="small">{t('dash.sprintDays', { n: workingDayCount })}</Txt>
          </View>
          {editing ? (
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
          ) : (
            <Button
              label={t('dash.sprintSet')}
              icon="calendar-outline"
              variant="secondary"
              size="sm"
              onPress={openForm}
            />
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
                  <Tag label={tm(a.type)} tone="brand" />
                  <Txt variant="sub">{tm(a.description)}</Txt>
                  <Txt variant="meta">{formatTimestamp(a.createdAt, locale)}</Txt>
                </View>
              ))}
            </ListGroup>
          </ScrollView>
        )}
      </View>
    </>
  );
}
