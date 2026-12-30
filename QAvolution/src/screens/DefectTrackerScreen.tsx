// src/screens/DefectTrackerScreen.tsx
// Tab Defect Tracker (id tab `history`). Phase 10 Part 3 revisi, task 12.1.
// Requirement 1.1, 1.2, 1.4, 1.5, 2.2, 7.1, 7.5, 8.3, 9.2, 9.3, 12.1 sampai 12.4, 13.1 sampai 13.6.
// Urutan (Req 1.1, 33, 54.1, 56.6, 62.1, 69.3): pencarian tiket dan Tombol Filter (DefectSearchField, FilterButton, sheet DefectFilterSheet), grafik, lalu tabel. Muat ulang
// lewat tarik untuk refresh (RefreshControl pada Content, utils/defectPull, Requirement 56). Tiket dibuat
// lewat FAB Defect (DefectFab, item Manual dan Generate) di kanan bawah, dirender di dalam Screen sesudah Content
// (Screen adalah View flex 1, jadi posisi absolut FAB mengacu ke layar). Keputusan
// murni (status halaman, pencarian grafik, token permintaan, JQL cakupan) ada di utils/defectTracker dan
// utils/defectScope. Tanpa PAT atau dengan Cakupan_Aktif kosong, Jira tidak dipanggil.
// Phase 12 (task 54.1): Cakupan_Aktif dari Jira_Task project (utils/defectScope: scopeKeysFor, buildDefectScopeJql),
// filter Project dan key Jira Task di sheet, Tombol Filter aktif selama PAT tersimpan (Requirement 51, 52).
// Phase 12 Enhancement Filter (task 61.1): Tombol Filter rata kanan dengan lencana jumlah filter aktif menggantikan
// Add Filter selebar penuh (Requirement 62).
// Phase 12 Enhancement 2 (task 66.1): Baris_Aksi_Defect berisi DefectSearchField (flex 1) di kiri Tombol Filter;
// tabel hanya menerima `searching` (Requirement 69.3, 69.4, 69.7, 71.1).
// Phase 12 Enhancement 2 (task 67.7): sheet filter menerima pickIssues dari Klien_Jira untuk saran key Jira Task
// (Requirement 67.21).
// Phase 12 Enhancement 2 (task 68.3): Defect_Rate. Pencarian kedua di efek grafik (statusCategory != Done,
// maxResults 1) memberi Jumlah_Defect_Terbuka, Jumlah_Scenario dari TC Project_Cakupan (utils/defectRate,
// Requirement 68.9 sampai 68.12).
// Phase 13 (task 98.2): Total_Defect dari Pencarian_Grafik, dua Pencarian_Kategori (statusCategory Done dan
// In Progress, maxResults 1) menggantikan pencarian terbuka; categoryView memberi hitungan ke defectRateView dan
// DefectCharts, chartScopeLabel memberi Label_Cakupan (Requirement 100.1 sampai 100.8, 101.1).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, View } from 'react-native';

import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import DefectCharts from '../components/defect/DefectCharts';
import DefectFab from '../components/defect/DefectFab';
import DefectFilterSheet from '../components/defect/DefectFilterSheet';
import DefectIssueTable, { type DefectIssueLoader } from '../components/defect/DefectIssueTable';
import DefectSearchField from '../components/defect/DefectSearchField';
import DefectTicketModal from '../components/defect/DefectTicketModal';
import TicketActionHost from '../components/defect/TicketActionHost';
import FilterButton from '../components/FilterButton';
import { useSnackbar } from '../components/SnackbarProvider';
import { AppBar, Card, Content, EmptyState, Notice, Screen, Skeleton, Txt } from '../components/ui';
import { DEFECT_DEMAND_FIELD_ID, DEFECT_LIST_JQL } from '../constants/defectJira';
import { useI18n } from '../i18n/I18nProvider';
import { useSessionUiState } from '../navigation/SessionUiState';
import type { JiraFetchFn } from '../services/jira';
import { createJiraClient, type JiraLoadPat, type JiraPickInput } from '../services/jiraClient';
import { scenarioTestCasesForProject } from '../store/scenario';
import { sprintWindowFor } from '../store/sprintRange';
import { useStore } from '../store/StoreProvider';
import { useTheme } from '../theme/ThemeProvider';
import { activeFilterCount } from '../utils/defectFilterPanel';
import { priorityChoices } from '../utils/defectChoices';
import { findDemandFieldId } from '../utils/defectJiraDiscovery';
import { buildSearchClause, isTicketKeyTerm, normalizeSearchTerm } from '../utils/defectSearch';
import { emptyTextKey, fallbackPriorityNames } from '../utils/defectFilterScope';
import {
  buildFilterJql,
  combineExtraJql,
  filterSummary,
  isDefaultFilters,
} from '../utils/defectFilters';
import type { IssueRow } from '../utils/defectIssueRow';
import { isPullDone, shouldStartPull } from '../utils/defectPull';
import {
  categoryView,
  defectRateView,
  DONE_DEFECT_JQL,
  IN_PROGRESS_DEFECT_JQL,
  scopeScenarioCount,
  type CountResult,
} from '../utils/defectRate';
import { buildDefectScopeJql, chartScopeLabel, projectTaskOptions, scopeKeysFor } from '../utils/defectScope';
import {
  actionsEnabled,
  canQueryJira,
  chartSearchInput,
  createRequestToken,
  defectGroupPageStatus,
  filterEnabled,
} from '../utils/defectTracker';
import { jiraCredentials } from '../utils/jiraCredentials';
import type { Session } from '../utils/tokenStorage';

export type DefectTrackerScreenProps = {
  /** Sesi login: PN dipakai untuk memuat PAT Jira tersimpan. */
  session: Session;
  /** Back button of the tab AppBar (to Dashboard). Omitted: no button. */
  onBack?: () => void;
  /** Hanya untuk tes: pengganti PAT dan fetch produksi. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
};

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

/**
 * `loadedKey`: refreshKey pemuatan grafik terakhir yang selesai (berhasil atau gagal) dengan token terbaru; -1 bila belum
 * ada. Dipakai indikator tarik untuk refresh (Requirement 56.4, 56.9).
 */
type ChartState = { loading: boolean; issues: IssueRow[]; total: number; error: string | null; loadedKey: number };

/** Ruang bawah konten agar baris terakhir tabel tidak tertutup FAB Defect (Requirement 54.7), sama dengan Workspace. */
const FAB_SPACE = { paddingBottom: 120 } as const;

/** Baris aksi di atas grafik: pencarian tiket (flex 1) lalu Tombol Filter (Requirement 69.3). */
const ACTIONS_ROW = { flexDirection: 'row', alignItems: 'center', gap: 8 } as const;

export default function DefectTrackerScreen({ session, onBack, loadPat, fetchFn }: DefectTrackerScreenProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { state, applyJiraStatusesToGroups } = useStore();
  const snackbar = useSnackbar();
  const coachScroll = useCoachScroller('history');
  const pn = session.personalNumber;

  const load = useMemo<JiraLoadPat>(() => loadPat ?? (() => jiraCredentials.load(pn)), [loadPat, pn]);
  const client = useMemo(() => createJiraClient(load, fetchFn ?? globalFetch), [load, fetchFn]);
  // Issue picker untuk saran key Jira Task di sheet filter (Requirement 67.21).
  const pickIssues = useCallback((input: JiraPickInput) => client.pickIssues(input), [client]);

  // PAT Jira tersimpan? null = masih dibaca (Requirement 1.4).
  const [patSaved, setPatSaved] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    setPatSaved(null);
    Promise.resolve()
      .then(() => load())
      .then(
        (pat) => {
          if (active) setPatSaved(typeof pat === 'string' && pat.trim() !== '');
        },
        () => {
          if (active) setPatSaved(false);
        },
      );
    return () => {
      active = false;
    };
  }, [load]);

  // Filter yang diterapkan (draft ada di dalam DefectFilterSheet) dan teks pencarian tabel dari State_UI_Sesi
  // (Requirement 66.7, 66.9): disimpan di memori SessionUiProvider, jadi bertahan saat pindah tab selama sesi dan
  // hilang saat logout atau aplikasi dimatikan. Cakupan_Aktif: key Jira Task valid > Project terpilih > Cakupan_Bawaan
  // (Requirement 51.2, 52.4 sampai 52.6). defectGroups lokal tidak menentukan cakupan (51.5).
  const { defectFilters: applied, setDefectFilters: setApplied, defectSearch: searchTerm, setDefectSearch: setSearchTerm } = useSessionUiState();
  // Phase 13 (Requirement 98.7): Cakupan_Bawaan memakai jendela sprint Produk_Aktif yang sama dengan Dashboard.
  // Jendela dihitung per render; memo bergantung pada windowKey (string stabil) agar tidak dihitung ulang tiap render.
  const sprintWindow = sprintWindowFor(state, state.activeProductId, new Date());
  const windowKey = `${sprintWindow.startDate.getTime()}-${sprintWindow.endDate.getTime()}`;
  const scope = useMemo(
    () => scopeKeysFor(state.projects, state.activeProductId, applied, sprintWindow),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.projects, state.activeProductId, applied, windowKey],
  );
  // Pilihan Project di sheet: project Produk_Aktif yang punya Jira_Task, status apa pun (Requirement 52.1).
  const taskOptions = useMemo(
    () => projectTaskOptions(state.projects, state.activeProductId),
    [state.projects, state.activeProductId],
  );
  const { dateFrom, dateTo, priority, status: statusFilter, demand, assignee } = applied;
  // ID field Demand dari Jira (listFields + findDemandFieldId); null bila belum dimuat, gagal, atau tidak ada.
  const [demandFieldId, setDemandFieldId] = useState<string | null>(null);
  const filterJql = useMemo(
    () => buildFilterJql({ dateFrom, dateTo, priority, status: statusFilter, demand, assignee }, { demandFieldId }),
    [dateFrom, dateTo, priority, statusFilter, demand, assignee, demandFieldId],
  );
  const jql = useMemo(
    () => buildDefectScopeJql(scope.keys, combineExtraJql(DEFECT_LIST_JQL, filterJql)),
    [scope.keys, filterJql],
  );
  const filterActive = !isDefaultFilters(applied);
  const projectTitle = taskOptions.find((o) => o.projectId === applied.projectId)?.projectTitle ?? null;
  const summaryLabels = {
    all: t('defect.filter.all'),
    from: t('defect.filter.from'),
    to: t('defect.filter.to'),
    assignee: t('defect.filter.summary.assignee'),
    project: t('defect.filter.summary.project'),
    task: t('defect.filter.summary.task'),
  };
  const summary = filterActive ? filterSummary(applied, summaryLabels, { projectTitle }) : '';
  const status = defectGroupPageStatus(patSaved, scope.keys.length > 0);
  const querying = canQueryJira(status) && jql !== null;
  const canAct = actionsEnabled(status);

  // Opsi Priority dan Status dari Jira, sekali per pembukaan halaman bila PAT ada. Gagal: cadangan label
  // bawaan untuk Priority dan hanya "Semua" untuk Status (Requirement 26.3). Tanpa PAT, Jira tidak dipanggil.
  const [jiraOptions, setJiraOptions] = useState<{ priorities: string[]; statuses: string[] } | null>(null);
  const [fieldsLoaded, setFieldsLoaded] = useState(false);
  useEffect(() => {
    if (patSaved !== true) return;
    let active = true;
    Promise.all([client.listPriorities(), client.listStatuses(), client.listFields()]).then(
      ([p, s, f]) => {
        if (!active) return;
        setJiraOptions({
          priorities: p.ok ? priorityChoices(p.value.map((i) => i.name)) : fallbackPriorityNames(),
          statuses: s.ok ? s.value.map((i) => i.name) : [],
        });
        setDemandFieldId(f.ok ? findDemandFieldId(f.value, DEFECT_DEMAND_FIELD_ID) : null);
        setFieldsLoaded(true);
      },
      () => {
        if (!active) return;
        setJiraOptions({ priorities: fallbackPriorityNames(), statuses: [] });
        setDemandFieldId(null);
        setFieldsLoaded(true);
      },
    );
    return () => {
      active = false;
    };
  }, [patSaved, client]);
  const priorityOptions = jiraOptions?.priorities ?? fallbackPriorityNames();
  const statusOptions = jiraOptions?.statuses ?? [];

  // Dinaikkan oleh tarik untuk refresh, setelah modal tiket ditutup dengan perubahan, dan setelah aksi tiket
  // (Requirement 8.10, 56.3, 56.7).
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  // Loader tabel di-memo per JQL: loader baru berarti cakupan berubah, tabel kembali ke halaman 1 (13.4).
  // Pencarian hanya untuk tabel (Requirement 47.2): klausa digabung AND ke JQL cakupan+filter. Grafik memakai
  // `jql` tanpa pencarian. Nama assignee dicari lewat searchUsers sekali per loader; gagal atau kosong diabaikan
  // dan pencarian tetap jalan dengan klausa lain (47.4). Teks berubah = loader baru = halaman kembali ke 1.
  // searchTerm berasal dari State_UI_Sesi (lihat di atas).
  const tableLoad = useMemo<DefectIssueLoader | null>(() => {
    if (jql === null) return null;
    const term = normalizeSearchTerm(searchTerm);
    if (term === '') return (startAt, maxResults) => client.searchIssues({ jql, startAt, maxResults });
    let clause: Promise<string> | null = null;
    const resolveClause = (): Promise<string> => {
      if (clause === null) {
        clause = (async () => {
          let usernames: string[] = [];
          if (!isTicketKeyTerm(term)) {
            try {
              const r = await client.searchUsers({ query: term });
              if (r.ok) usernames = r.value.map((u) => u.name);
            } catch {
              usernames = [];
            }
          }
          return buildSearchClause(term, usernames);
        })();
      }
      return clause;
    };
    return async (startAt, maxResults) => {
      const searched = combineExtraJql(jql, await resolveClause());
      return client.searchIssues({ jql: searched, startAt, maxResults });
    };
  }, [client, jql, searchTerm]);

  // Grafik: satu pencarian 100 tiket terbaru, hasilnya juga memperbarui status defect di Defect_Group
  // (Requirement 7.1, 9.2, 9.3).
  const [chart, setChart] = useState<ChartState>({ loading: true, issues: [], total: 0, error: null, loadedKey: -1 });
  const tokens = useRef(createRequestToken()).current;
  const applyRef = useRef(applyJiraStatusesToGroups);
  applyRef.current = applyJiraStatusesToGroups;
  // Defect_Rate (Requirement 100.1 sampai 100.8): Total_Defect dari Pencarian_Grafik, jumlah Done dan In Progress dari
  // dua Pencarian_Kategori di efek grafik, Jumlah_Scenario dari TC Project_Cakupan.
  const [doneCount, setDoneCount] = useState<CountResult>({ kind: 'loading' });
  const [inProgressCount, setInProgressCount] = useState<CountResult>({ kind: 'loading' });
  const scenarioScope = useMemo(
    () =>
      scopeScenarioCount({
        projects: state.projects,
        productId: state.activeProductId,
        scope,
        projectId: applied.projectId,
        window: sprintWindow,
        tcCountOf: (id) => scenarioTestCasesForProject(state, id).length,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, scope, applied.projectId, windowKey],
  );
  const chartTotal: CountResult = chart.loading
    ? { kind: 'loading' }
    : chart.error !== null
      ? { kind: 'error' }
      : { kind: 'ok', count: chart.total };
  const categories = categoryView(chartTotal, doneCount, inProgressCount);
  const rate = defectRateView(scenarioScope, categories);
  // Label_Cakupan di subtitle Kartu_Grafik (Requirement 101.1).
  const scopeLabel = chartScopeLabel(scope, projectTitle, t('defect.chart.scope.all'));
  useEffect(() => {
    if (!querying || jql === null) {
      tokens.next(); // respons yang masih berjalan diabaikan
      return;
    }
    const mine = tokens.next();
    // refreshKey saat pemuatan ini dimulai; dicatat sebagai loadedKey ketika responsnya (berhasil atau gagal) dipakai.
    const key = refreshKey;
    setChart((prev) => ({ ...prev, loading: true, error: null }));
    // Pencarian_Kategori Done dan In Progress: token sama dengan grafik; tidak memengaruhi loadedKey
    // (Requirement 100.2, 100.3).
    setDoneCount({ kind: 'loading' });
    setInProgressCount({ kind: 'loading' });
    client.searchIssues({ jql: combineExtraJql(jql, DONE_DEFECT_JQL), startAt: 0, maxResults: 1 }).then(
      (r) => {
        if (!tokens.isCurrent(mine)) return; // respons usang
        setDoneCount(r.ok ? { kind: 'ok', count: r.value.total } : { kind: 'error' });
      },
      () => {
        if (tokens.isCurrent(mine)) setDoneCount({ kind: 'error' });
      },
    );
    client.searchIssues({ jql: combineExtraJql(jql, IN_PROGRESS_DEFECT_JQL), startAt: 0, maxResults: 1 }).then(
      (r) => {
        if (!tokens.isCurrent(mine)) return; // respons usang
        setInProgressCount(r.ok ? { kind: 'ok', count: r.value.total } : { kind: 'error' });
      },
      () => {
        if (tokens.isCurrent(mine)) setInProgressCount({ kind: 'error' });
      },
    );
    client.searchIssues(chartSearchInput(jql)).then(
      (r) => {
        if (!tokens.isCurrent(mine)) return; // respons usang
        if (!r.ok) {
          setChart({ loading: false, issues: [], total: 0, error: r.message, loadedKey: key });
          return;
        }
        setChart({ loading: false, issues: r.value.issues, total: r.value.total, error: null, loadedKey: key });
        applyRef.current(r.value.issues);
      },
      () => {
        if (tokens.isCurrent(mine)) {
          setChart({ loading: false, issues: [], total: 0, error: t('defect.error.generic'), loadedKey: key });
        }
      },
    );
    return () => {
      tokens.next(); // unmount atau cakupan berubah: respons ini tidak dipakai lagi
    };
  }, [querying, jql, client, refreshKey, tokens, t]);

  // Tarik untuk refresh (Requirement 56.3 sampai 56.5, 56.9): pullKey = refreshKey yang dimuat oleh tarikan; indikator
  // aktif sampai grafik selesai memuat kunci itu atau sesudahnya, atau Jira tidak boleh dipanggil lagi.
  const [pullKey, setPullKey] = useState<number | null>(null);
  const onPull = () => {
    if (!shouldStartPull(querying, pullKey)) return;
    setPullKey(refreshKey + 1);
    refresh();
  };
  useEffect(() => {
    if (pullKey !== null && (isPullDone(pullKey, chart.loadedKey) || !querying)) setPullKey(null);
  }, [pullKey, chart.loadedKey, querying]);

  const [filterOpen, setFilterOpen] = useState(false);
  // Tombol Filter rata kanan aktif selama PAT tersimpan, termasuk saat Cakupan_Aktif kosong atau hasil 0 tiket
  // (Requirement 52.9, 62.6). filterOpen hanya diset dari tombol ini (Requirement 62.5).
  const addFilterEnabled = filterEnabled({ patSaved });
  // Satu DefectTicketModal untuk dua pintu masuk; modal mereset state sendiri tiap visible berubah.
  const [ticketModal, setTicketModal] = useState<null | 'manual' | 'generate'>(null);
  const closeTicket = (created: boolean) => {
    setTicketModal(null);
    if (created) refresh();
  };

  let data: React.ReactNode;
  if (status === 'checking') {
    data = (
      <View style={{ gap: 10 }} accessibilityLabel={t('common.loading')}>
        <Skeleton height={120} />
        <Skeleton height={120} />
      </View>
    );
  } else if (status === 'noPat') {
    data = null;
  } else if (status === 'empty' || tableLoad === null) {
    // Requirement 51.6 sampai 51.8: Cakupan_Aktif kosong, Jira tidak dipanggil. Cakupan_Bawaan kosong mengarahkan
    // ke Detail Project; filter Project tanpa Jira_Task mengarahkan ke filter. Key valid selalu memberi satu key.
    data = (
      <Card>
        <EmptyState body={t(scope.source === 'default' ? 'defect.page.noTask' : 'defect.page.noScope')} />
      </Card>
    );
  } else {
    data = (
      <>
        {filterActive ? <Txt variant="small">{summary}</Txt> : null}
        {chart.error !== null ? <Notice text={t('defect.chart.loadFailed', { message: chart.error })} /> : null}
        <CoachTarget id="hist.charts">
          <DefectCharts issues={chart.issues} loading={chart.loading} total={chart.total} rate={rate} categories={categories} scopeLabel={scopeLabel} />
        </CoachTarget>
        <TicketActionHost
          personalNumber={pn}
          client={client}
          patSaved={patSaved}
          notify={snackbar.show}
          onChanged={refresh}
          loadPat={loadPat}
          fetchFn={fetchFn}
        >
          {(api) => (
            <>
              {api.errorNotice}
              <CoachTarget id="hist.table">
                <DefectIssueTable
                  load={tableLoad}
                  refreshKey={refreshKey}
                  showProject
                  emptyText={t(emptyTextKey(applied))}
                  onAction={api.onAction}
                  actionsDisabled={api.actionsDisabled}
                  searching={normalizeSearchTerm(searchTerm) !== ''}
                />
              </CoachTarget>
            </>
          )}
        </TicketActionHost>
      </>
    );
  }

  return (
    <Screen>
      <AppBar title={t('hist.defect.title')} onBack={onBack} backLabel={t('common.back')} />
      <Content
        contentContainerStyle={FAB_SPACE}
        {...coachScroll}
        refreshControl={
          <RefreshControl
            refreshing={pullKey !== null}
            onRefresh={onPull}
            enabled={querying}
            tintColor={c.brand}
            colors={[c.brand]}
          />
        }
      >
        {status === 'noPat' ? <Notice text={t('defect.pat.missing')} tone="warn" icon="key-outline" /> : null}

        <CoachTarget id="hist.actions">
          <View style={ACTIONS_ROW}>
            <DefectSearchField value={searchTerm} onSearch={setSearchTerm} disabled={!addFilterEnabled} />
            <FilterButton
              count={activeFilterCount(applied)}
              disabled={!addFilterEnabled}
              onPress={() => setFilterOpen(true)}
            />
          </View>
        </CoachTarget>

        {data}
      </Content>

      <DefectFab canAct={canAct} onOpen={setTicketModal} />

      <DefectFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        applied={applied}
        onApply={(f) => setApplied(f)}
        priorityOptions={priorityOptions}
        statusOptions={statusOptions}
        demandDisabled={fieldsLoaded && demandFieldId === null}
        projectOptions={taskOptions}
        pickIssues={pickIssues}
      />

      <DefectTicketModal
        visible={ticketModal !== null}
        entry={ticketModal ?? 'manual'}
        personalNumber={pn}
        taskOptions={taskOptions}
        onClose={closeTicket}
      />
    </Screen>
  );
}
