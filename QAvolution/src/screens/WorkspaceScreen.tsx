// src/screens/WorkspaceScreen.tsx
// Phase 10 Requirement 49: project produk aktif dalam satu tabel (Nama Project, Status, Test Case,
// Tanggal Dibuat) dengan pencarian nama, filter status, dan filter tanggal buat From/To.
// Logika penyaringan murni ada di store/workspaceSummary.ts. Filter, halaman, dan ukuran halaman disimpan di
// State_UI_Sesi (navigation/SessionUiState, Requirement 66): di memori, bertahan saat pindah tab selama sesi, hilang
// saat logout atau aplikasi dimatikan, dan tidak ditulis ke penyimpanan persisten.
// Hasil run, evidence, dan hapus ada di detail project. Ketukan baris memanggil onOpenProject.
// The screen draws its own AppBar; MainTabNavigator owns only the tab bar.
// Phase 11 Part 4 (Requirement 25): FAB kanan bawah dengan Menu_FAB (Doc Trasher dan SQA Generate). Doc Trasher dan
// SQA Generate dirender sebagai sub-layar Workspace; Detail project dirender MainTabNavigator menggantikan layar ini, jadi FAB
// otomatis tidak tampil di sana.
// Phase 12 (Requirement 34): item ketiga Menu_FAB "Export PDF" membuka ScExportScreen sebagai sub-layar Workspace.
// Phase 12 (Requirement 46 dan 47): tabel berhalaman (5/10/20/50/100, bawaan 5) dengan TablePager di bawah tabel.
// Halaman kembali ke 1 saat filter atau ukuran berubah; halaman di luar jangkauan di-clamp ke halaman terakhir.
// Phase 12 Enhancement Filter (Requirement 63): pencarian nama tetap di halaman. Filter Status dan Tanggal dibuat
// pindah ke WorkspaceFilterSheet yang dibuka Tombol_Filter di Baris_Hitungan (teks ws.showing di kiri, tombol di
// kanan). Lencana tombol memakai workspaceFilterCount(filter). Terapkan dan Reset di sheet memanggil update, yang
// menggabungkan draft lewat applyWorkspacePatch dan mengembalikan halaman ke 1.

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import FilterButton from '../components/FilterButton';
import TablePager from '../components/TablePager';
import WorkspaceFab from '../components/WorkspaceFab';
import WorkspaceFilterSheet from '../components/WorkspaceFilterSheet';
import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { AppBar, Button, Card, Content, EmptyState, Input, Screen, Stats, Tag, Txt } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { useSessionUiState } from '../navigation/SessionUiState';
import DocTrasherScreen from './DocTrasherScreen';
import ScExportScreen from './ScExportScreen';
import SqaGenerateScreen from './SqaGenerateScreen';
import { isFabVisible } from '../utils/workspaceFab';
import { projectProgress } from '../store/projectProgress';
import { useStore } from '../store/StoreProvider';
import {
  EMPTY_WORKSPACE_FILTER,
  filterWorkspaceRows,
  formatCreatedDate,
  workspaceSummary,
  type WorkspaceFilter,
} from '../store/workspaceSummary';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { workspaceFilterCount } from '../utils/filterCount';
import { pageRange } from '../utils/pagination';
import { WORKSPACE_STATUS_TONE, applyWorkspacePatch, draftOf } from '../utils/workspaceFilterDraft';
import { WORKSPACE_PAGE_SIZES, clampPage, pageSlice, parseWorkspacePageSize } from '../utils/workspacePaging';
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

const COL_STATUS = 112;
const COL_TC = 84;
const COL_DATE = 112;
const COL_NAME_MIN = 190;
const TABLE_MIN_WIDTH = COL_NAME_MIN + COL_STATUS + COL_TC + COL_DATE + 28;

const useStyles = makeStyles((c) => ({
  // View root: wadah posisi FAB (position absolute) di atas tab bar.
  root: { flex: 1 },
  // Ruang bawah agar baris terakhir tabel dan Pager tidak tertutup FAB (FAB 56 + offset 16 + jarak 48).
  contentPad: { paddingBottom: 120 },
  filters: { gap: 10 },
  // Baris_Hitungan: teks ws.showing di kiri, Tombol_Filter di kanan.
  showingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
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
  // Export PDF (Phase 12, Requirement 34.2 sampai 34.4): sub-layar seperti Doc Trasher dan SQA Generate. Back sistem
  // menutupnya lewat entri OverlayStack ini dan Workspace tampil kembali.
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const closeExport = () => setExportOpen(false);
  useBackClosable(exportOpen, closeExport);
  const openExport = () => {
    if (session !== null) setExportOpen(true);
  };

  // Filter, halaman, dan ukuran halaman tabel dari State_UI_Sesi (Requirement 66.8, 66.9): bertahan saat pindah tab
  // selama sesi. Bawaan sesi: filter kosong, halaman 1, ukuran 5 (Requirement 46.1, 47.3). Sebelum return bersyarat.
  const { workspaceFilter: filter, setWorkspaceFilter: setFilter, workspacePage: page, setWorkspacePage: setPage, workspacePageSize: pageSize, setWorkspacePageSize: setPageSize } = useSessionUiState();
  // Sheet filter Status dan Tanggal dibuat. Dideklarasikan sebelum return bersyarat. Back sistem ditangani
  // FilterSheetFrame (BackGuard) dan Modal onRequestClose.
  const [filterOpen, setFilterOpen] = useState<boolean>(false);

  const activeProduct = findActiveProduct(state.activeProductId);
  const summary = useMemo(
    () => workspaceSummary(state, activeProduct ? activeProduct.id : null),
    [state, activeProduct],
  );
  const shown = useMemo(() => filterWorkspaceRows(summary.rows, filter), [summary.rows, filter]);
  // Halaman di luar jangkauan (hasil berkurang) menampilkan halaman terakhir yang ada (Requirement 47.4).
  const current = clampPage(page, shown.length, pageSize);
  const visible = useMemo(() => pageSlice(shown, current, pageSize), [shown, current, pageSize]);
  const range = pageRange(current, pageSize, shown.length);

  const update = (patch: Partial<WorkspaceFilter>) => {
    setFilter((f) => applyWorkspacePatch(f, patch));
    setPage(1);
  };
  const reset = () => {
    setFilter(EMPTY_WORKSPACE_FILTER);
    setPage(1);
  };
  const onPageSize = (size: number) => {
    setPageSize(parseWorkspacePageSize(size));
    setPage(1);
  };
  if (trasherOpen && session !== null) {
    return <DocTrasherScreen session={session} onBack={() => setTrasherOpen(false)} />;
  }
  if (exportOpen && session !== null) {
    return <ScExportScreen session={session} onClose={closeExport} />;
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
              <View style={s.showingRow}>
                <Txt variant="sub" style={s.flex} accessibilityLiveRegion="polite">
                  {t('ws.showing', { from: range.from, to: range.to, n: shown.length })}
                </Txt>
                <FilterButton count={workspaceFilterCount(filter)} onPress={() => setFilterOpen(true)} />
              </View>
            </View>

            {shown.length === 0 ? (
              <EmptyState
                body={t('ws.noMatch')}
                action={<Button label={t('ws.resetFilters')} variant="secondary" onPress={reset} />}
              />
            ) : (
              <>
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
                    {visible.map((row, i) => {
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
                            <Tag label={statusLabel} tone={WORKSPACE_STATUS_TONE[row.status]} />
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
              <TablePager
                page={current}
                total={shown.length}
                pageSize={pageSize}
                sizes={WORKSPACE_PAGE_SIZES}
                onPage={setPage}
                onPageSize={onPageSize}
              />
              </>
            )}
          </>
        )}
        </CoachTarget>
      </Content>

      <WorkspaceFilterSheet visible={filterOpen} onClose={() => setFilterOpen(false)} applied={draftOf(filter)} onApply={update} />
    </Screen>
    {isFabVisible({ trasherOpen, sqaOpen, exportOpen }) ? (
      <WorkspaceFab onTrasher={openTrasher} onSqa={openSqa} onExport={openExport} />
    ) : null}
    </View>
  );
}
