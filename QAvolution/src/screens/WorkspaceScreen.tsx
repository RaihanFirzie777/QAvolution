// src/screens/WorkspaceScreen.tsx
// Phase 10 Requirement 49: project produk aktif dalam satu tabel (Nama Project, Status, Test Case,
// Tanggal Dibuat) dengan pencarian nama, filter status, dan filter tanggal buat From/To.
// Logika penyaringan murni ada di store/workspaceSummary.ts. State pencarian tidak dipersistenkan.
// Hasil run, evidence, dan hapus ada di detail project. Ketukan baris memanggil onOpenProject.
// The screen draws its own AppBar; MainTabNavigator owns only the tab bar.
// Phase 11 Part 4 (Requirement 25): FAB kanan bawah dengan Menu_FAB (Doc Trasher dan SQA Generate). Doc Trasher dan
// SQA Generate dirender sebagai sub-layar Workspace; Detail project dirender MainTabNavigator menggantikan layar ini, jadi FAB
// otomatis tidak tampil di sana.

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import CalendarPicker from '../components/CalendarPicker';
import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import WorkspaceFab from '../components/WorkspaceFab';
import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { AppBar, Button, Card, Chip, Content, EmptyState, ErrorText, Input, Screen, Stats, Tag, Txt, type Tone } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import DocTrasherScreen from './DocTrasherScreen';
import SqaGenerateScreen from './SqaGenerateScreen';
import { isFabVisible } from '../utils/workspaceFab';
import { projectProgress } from '../store/projectProgress';
import { useStore } from '../store/StoreProvider';
import {
  EMPTY_WORKSPACE_FILTER,
  filterWorkspaceRows,
  formatCreatedDate,
  isDateRangeInvalid,
  workspaceSummary,
  type WorkspaceFilter,
  type WorkspaceGroupKey,
  type WorkspaceStatusFilter,
} from '../store/workspaceSummary';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { fromIsoDate, toIsoDate } from '../utils/calendarGrid';
import type { Session } from '../types/session';

export type WorkspaceScreenProps = {
  /** BRIAM login session from MainTabNavigator. Dipakai sub-layar Doc Trasher (PAT Jira per PN). */
  session: Session | null;
  /** Not used here: delete moved to the project detail screen. */
  isLocked: (projectId: string) => boolean;
  /** Opens the Dashboard tab (call to action when no product is selected). */
  onOpenDashboard: () => void;
  /** Called when a project row is tapped. Wired by MainTabNavigator in task 3.3. */
  onOpenProject?: (projectId: string) => void;
  /** Back button of the tab AppBar (to Dashboard). Omitted: no button. */
  onBack?: () => void;
};

const STATUS_TONE: Record<WorkspaceGroupKey, Tone> = { done: 'ok', inProgress: 'brand', draft: 'neutral' };
const STATUS_OPTIONS: WorkspaceStatusFilter[] = ['all', 'done', 'inProgress', 'draft'];

const COL_STATUS = 112;
const COL_TC = 84;
const COL_DATE = 112;
const COL_NAME_MIN = 190;
const TABLE_MIN_WIDTH = COL_NAME_MIN + COL_STATUS + COL_TC + COL_DATE + 28;

type DateField = 'dateFrom' | 'dateTo';

const useStyles = makeStyles((c) => ({
  // View root: wadah posisi FAB (position absolute) di atas tab bar.
  root: { flex: 1 },
  // Ruang bawah agar baris terakhir tabel tidak tertutup FAB.
  contentPad: { paddingBottom: 96 },
  filters: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateCell: { flex: 1, minWidth: 140, gap: 4 },
  dateWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  clearBtn: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  table: {
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    overflow: 'hidden',
  },
  tableInner: { flexGrow: 1, minWidth: TABLE_MIN_WIDTH },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: c.surface2,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  bodyRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: c.line },
  colName: { flex: 1, minWidth: COL_NAME_MIN, paddingRight: 8, gap: 3 },
  colStatus: { width: COL_STATUS, alignItems: 'flex-start' },
  colTc: { width: COL_TC },
  colDate: { width: COL_DATE },
}));

/** dd/mm/yyyy of a YYYY-MM-DD string, or the empty text. */
function displayDate(iso: string | null, empty: string): string {
  if (iso === null || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return empty;
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Product of the active product id, or undefined when none is set or the id is unknown. */
function findActiveProduct(activeProductId: string | null): ProductApp | undefined {
  return PRODUCT_APPS.find((p) => p.id === activeProductId);
}

export default function WorkspaceScreen({ session, onOpenDashboard, onOpenProject, onBack }: WorkspaceScreenProps) {
  const { state } = useStore();
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const coachScroll = useCoachScroller('workspace');

  // Sub-layar dari Menu_FAB (Requirement 25.3). Terdaftar di OverlayStack saat terbuka, jadi back sistem Android
  // (resolveBackAction: closeTopOverlay) menutupnya dan tetap di tab Workspace. Satu entri ini cocok dengan
  // hostOverlays 1 pada useScreenTour('trasher', ...) di DocTrasherScreen. Dipanggil sebelum return bersyarat.
  const [trasherOpen, setTrasherOpen] = useState<boolean>(false);
  useBackClosable(trasherOpen, () => setTrasherOpen(false));
  // SQA Generate (task 36.3): sub-layar seperti Doc Trasher. Selama Generate berjalan, layar SQA memasang entri back
  // sendiri di atas entri ini sehingga back sistem tidak menutupnya.
  const [sqaOpen, setSqaOpen] = useState<boolean>(false);
  useBackClosable(sqaOpen, () => setSqaOpen(false));
  const openTrasher = () => {
    if (session !== null) setTrasherOpen(true);
  };
  const openSqa = () => {
    if (session !== null) setSqaOpen(true);
  };

  const [filter, setFilter] = useState<WorkspaceFilter>(EMPTY_WORKSPACE_FILTER);
  const [picking, setPicking] = useState<DateField | null>(null);

  const activeProduct = findActiveProduct(state.activeProductId);
  const summary = useMemo(
    () => workspaceSummary(state, activeProduct ? activeProduct.id : null),
    [state, activeProduct],
  );
  const shown = useMemo(() => filterWorkspaceRows(summary.rows, filter), [summary.rows, filter]);

  const update = (patch: Partial<WorkspaceFilter>) => setFilter((f) => ({ ...f, ...patch }));
  const reset = () => setFilter(EMPTY_WORKSPACE_FILTER);
  const dateInvalid = isDateRangeInvalid(filter.dateFrom, filter.dateTo);

  function renderDate(field: DateField, label: string) {
    const value = filter[field];
    const text = displayDate(value, t('ws.filter.pickDate'));
    return (
      <View style={s.dateCell}>
        <Txt variant="small">{label}</Txt>
        <View style={s.dateWrap}>
          <Pressable
            onPress={() => setPicking(field)}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${text}`}
            style={s.dateBtn}
          >
            <Ionicons name="calendar-outline" size={18} color={c.ink3} />
            <Txt variant="body" style={s.flex} numberOfLines={1} color={value !== null ? c.ink : c.ink3}>
              {text}
            </Txt>
          </Pressable>
          {value !== null ? (
            <Pressable
              onPress={() => update({ [field]: null })}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={t('ws.filter.clearDate', { label })}
              style={s.clearBtn}
            >
              <Ionicons name="close-circle" size={20} color={c.ink3} />
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  const pickerValue = picking !== null && filter[picking] !== null ? fromIsoDate(filter[picking] as string) : null;

  if (trasherOpen && session !== null) {
    return <DocTrasherScreen session={session} onBack={() => setTrasherOpen(false)} />;
  }
  if (sqaOpen && session !== null) {
    return (
      <SqaGenerateScreen
        session={session}
        onBack={() => setSqaOpen(false)}
        onOpenProject={
          onOpenProject
            ? (projectId) => {
                setSqaOpen(false);
                onOpenProject(projectId);
              }
            : undefined
        }
      />
    );
  }

  return (
    <View style={s.root}>
    <Screen>
      <AppBar title={t('ws.title')} onBack={onBack} backLabel={t('common.back')} />
      <Content contentContainerStyle={s.contentPad} {...coachScroll}>
        <CoachTarget id="ws.summary">
        <Card>
          <Stats
            items={[
              { label: t('ws.totalProject'), value: summary.total },
              { label: t('ws.activeProduct'), value: activeProduct ? activeProduct.name : '-' },
            ]}
          />
        </Card>
        </CoachTarget>

        <CoachTarget id="ws.projects" style={{ gap: 12 }}>
        {!activeProduct ? (
          <EmptyState
            body={t('ws.pickFirst')}
            action={<Button label={t('ws.openDashboard')} onPress={onOpenDashboard} />}
          />
        ) : summary.total === 0 ? (
          <EmptyState title={t('ws.noProject')} body={t('ws.noProjectBody')} />
        ) : (
          <>
            <View style={s.filters}>
              <Input
                value={filter.query}
                onChangeText={(query) => update({ query })}
                placeholder={t('ws.search.placeholder')}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel={t('ws.search.label')}
              />
              <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={t('ws.filter.status')}>
                {STATUS_OPTIONS.map((key) => (
                  <Chip
                    key={key}
                    label={key === 'all' ? t('ws.filter.all') : t(`ws.status.${key}`)}
                    selected={filter.status === key}
                    tone={key === 'all' ? 'brand' : STATUS_TONE[key]}
                    onPress={() => update({ status: key })}
                  />
                ))}
              </View>
              <View style={{ gap: 4 }}>
                <Txt variant="small">{t('ws.filter.created')}</Txt>
                <View style={s.dateRow}>
                  {renderDate('dateFrom', t('ws.filter.from'))}
                  {renderDate('dateTo', t('ws.filter.to'))}
                </View>
              </View>
              {dateInvalid ? <ErrorText text={t('ws.filter.dateInvalid')} /> : null}
            </View>

            <Txt variant="sub" accessibilityLiveRegion="polite">
              {t('ws.showing', { n: shown.length, total: summary.total })}
            </Txt>

            {shown.length === 0 ? (
              <EmptyState
                body={t('ws.noMatch')}
                action={<Button label={t('ws.resetFilters')} variant="secondary" onPress={reset} />}
              />
            ) : (
              <View style={s.table}>
                <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ minWidth: '100%' }}>
                  <View style={s.tableInner}>
                    <View style={s.headRow}>
                      <View style={s.colName}>
                        <Txt variant="label">{t('ws.table.name')}</Txt>
                      </View>
                      <View style={s.colStatus}>
                        <Txt variant="label">{t('ws.table.status')}</Txt>
                      </View>
                      <View style={s.colTc}>
                        <Txt variant="label">{t('ws.table.tc')}</Txt>
                      </View>
                      <View style={s.colDate}>
                        <Txt variant="label">{t('ws.table.created')}</Txt>
                      </View>
                    </View>
                    {shown.map((row, i) => {
                      const p = projectProgress(state, row.id);
                      const statusLabel = t(`ws.status.${row.status}`);
                      const created = formatCreatedDate(row.createdAt);
                      return (
                        <Pressable
                          key={row.id}
                          onPress={() => onOpenProject?.(row.id)}
                          accessibilityRole="button"
                          accessibilityLabel={t('ws.table.rowLabel', {
                            title: row.title,
                            status: statusLabel,
                            n: row.tcCount,
                            date: created,
                          })}
                          style={({ pressed }) => [
                            s.bodyRow,
                            i > 0 && s.rowBorder,
                            pressed && { backgroundColor: c.surface2 },
                          ]}
                        >
                          <View style={s.colName}>
                            <Txt variant="rowTitle" numberOfLines={2}>
                              {row.title}
                            </Txt>
                            <Txt variant="sub">
                              {t('ws.progress', { pass: p.pass, fail: p.fail, blocked: p.blocked, total: p.total })}
                            </Txt>
                          </View>
                          <View style={s.colStatus}>
                            <Tag label={statusLabel} tone={STATUS_TONE[row.status]} />
                          </View>
                          <View style={s.colTc}>
                            <Txt variant="body" color={c.ink}>
                              {row.tcCount}
                            </Txt>
                          </View>
                          <View style={s.colDate}>
                            <Txt variant="body">{created}</Txt>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            )}
          </>
        )}
        </CoachTarget>
      </Content>

      <CalendarPicker
        visible={picking !== null}
        value={pickerValue}
        title={picking === 'dateTo' ? t('ws.filter.to') : t('ws.filter.from')}
        onSelect={(d) => {
          if (picking !== null) update({ [picking]: toIsoDate(d) });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </Screen>
    {isFabVisible({ trasherOpen, sqaOpen }) ? <WorkspaceFab onTrasher={openTrasher} onSqa={openSqa} /> : null}
    </View>
  );
}
