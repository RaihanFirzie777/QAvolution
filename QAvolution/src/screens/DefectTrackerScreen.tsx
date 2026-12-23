// src/screens/DefectTrackerScreen.tsx
// Tab Defect Tracker (id tab `history`). Phase 10 Part 3 revisi, task 12.1.
// Requirement 1.1, 1.2, 1.4, 1.5, 2.2, 7.1, 7.5, 8.3, 9.2, 9.3, 12.1 sampai 12.4, 13.1 sampai 13.6.
// Urutan (Req 1.1, 33, 38.1): tombol Buat Tiket Temuan, tombol Generate Tiket Defect, baris Refresh + Add Filter (sheet DefectFilterSheet), grafik, lalu tabel. Keputusan
// murni (status halaman, pencarian grafik, token permintaan, JQL cakupan) ada di utils/defectTracker dan
// utils/defectGroupScope. Tanpa PAT atau tanpa Defect_Group bertiket, Jira tidak dipanggil.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import DefectCharts from '../components/defect/DefectCharts';
import DefectFilterSheet from '../components/defect/DefectFilterSheet';
import DefectIssueTable, { type DefectIssueLoader } from '../components/defect/DefectIssueTable';
import DefectTicketModal from '../components/defect/DefectTicketModal';
import TicketActionHost from '../components/defect/TicketActionHost';
import { useSnackbar } from '../components/SnackbarProvider';
import { AppBar, Button, Card, Content, EmptyState, Notice, Screen, Skeleton, Txt } from '../components/ui';
import { DEFECT_DEMAND_FIELD_ID, DEFECT_LIST_JQL } from '../constants/defectJira';
import { useI18n } from '../i18n/I18nProvider';
import type { JiraFetchFn } from '../services/jira';
import { createJiraClient, type JiraLoadPat } from '../services/jiraClient';
import { defectGroupsOf } from '../store/defectGroups';
import { useStore } from '../store/StoreProvider';
import { activeFilterCount, filterButtonLabel } from '../utils/defectFilterPanel';
import { priorityChoices } from '../utils/defectChoices';
import { findDemandFieldId } from '../utils/defectJiraDiscovery';
import { buildSearchClause, isTicketKeyTerm, normalizeSearchTerm } from '../utils/defectSearch';
import { emptyTextKey, fallbackPriorityNames } from '../utils/defectFilterScope';
import {
  buildFilterJql,
  combineExtraJql,
  defaultFilters,
  filterSummary,
  isDefaultFilters,
  type DefectFilters,
} from '../utils/defectFilters';
import type { IssueRow } from '../utils/defectIssueRow';
import { ALL_GROUPS, buildGroupScopeJql, hasTicketedGroup } from '../utils/defectGroupScope';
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

type ChartState = { loading: boolean; issues: IssueRow[]; total: number; error: string | null };

export default function DefectTrackerScreen({ session, onBack, loadPat, fetchFn }: DefectTrackerScreenProps) {
  const { t } = useI18n();
  const { state, applyJiraStatusesToGroups } = useStore();
  const snackbar = useSnackbar();
  const coachScroll = useCoachScroller('history');
  const pn = session.personalNumber;

  const load = useMemo<JiraLoadPat>(() => loadPat ?? (() => jiraCredentials.load(pn)), [loadPat, pn]);
  const client = useMemo(() => createJiraClient(load, fetchFn ?? globalFetch), [load, fetchFn]);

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

  // Filter yang diterapkan (draft ada di dalam DefectFilterSheet). Layar dipasang ulang tiap tab dibuka,
  // jadi selalu mulai dari bawaan. Cakupan selalu semua Defect_Group bertiket (Requirement 45.2).
  const groups = useMemo(() => defectGroupsOf(state), [state]);
  const [applied, setApplied] = useState<DefectFilters>(defaultFilters);
  const { dateFrom, dateTo, priority, status: statusFilter, demand, assignee } = applied;
  // ID field Demand dari Jira (listFields + findDemandFieldId); null bila belum dimuat, gagal, atau tidak ada.
  const [demandFieldId, setDemandFieldId] = useState<string | null>(null);
  const filterJql = useMemo(
    () => buildFilterJql({ dateFrom, dateTo, priority, status: statusFilter, demand, assignee }, { demandFieldId }),
    [dateFrom, dateTo, priority, statusFilter, demand, assignee, demandFieldId],
  );
  const jql = useMemo(
    () => buildGroupScopeJql(groups, ALL_GROUPS, combineExtraJql(DEFECT_LIST_JQL, filterJql)),
    [groups, filterJql],
  );
  const filterActive = !isDefaultFilters(applied);
  const summary = filterActive
    ? filterSummary(applied, {
        all: t('defect.filter.all'),
        from: t('defect.filter.from'),
        to: t('defect.filter.to'),
        assignee: t('defect.filter.summary.assignee'),
      })
    : '';
  const status = defectGroupPageStatus(patSaved, hasTicketedGroup(groups));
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

  // Dinaikkan oleh tombol segarkan dan setelah modal tiket ditutup dengan perubahan (Requirement 8.10).
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  // Loader tabel di-memo per JQL: loader baru berarti cakupan berubah, tabel kembali ke halaman 1 (13.4).
  // Pencarian hanya untuk tabel (Requirement 47.2): klausa digabung AND ke JQL cakupan+filter. Grafik memakai
  // `jql` tanpa pencarian. Nama assignee dicari lewat searchUsers sekali per loader; gagal atau kosong diabaikan
  // dan pencarian tetap jalan dengan klausa lain (47.4). Teks berubah = loader baru = halaman kembali ke 1.
  const [searchTerm, setSearchTerm] = useState('');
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
  const [chart, setChart] = useState<ChartState>({ loading: true, issues: [], total: 0, error: null });
  const tokens = useRef(createRequestToken()).current;
  const applyRef = useRef(applyJiraStatusesToGroups);
  applyRef.current = applyJiraStatusesToGroups;
  useEffect(() => {
    if (!querying || jql === null) {
      tokens.next(); // respons yang masih berjalan diabaikan
      return;
    }
    const mine = tokens.next();
    setChart((c) => ({ ...c, loading: true, error: null }));
    client.searchIssues(chartSearchInput(jql)).then(
      (r) => {
        if (!tokens.isCurrent(mine)) return; // respons usang
        if (!r.ok) {
          setChart({ loading: false, issues: [], total: 0, error: r.message });
          return;
        }
        setChart({ loading: false, issues: r.value.issues, total: r.value.total, error: null });
        applyRef.current(r.value.issues);
      },
      () => {
        if (tokens.isCurrent(mine)) setChart({ loading: false, issues: [], total: 0, error: t('defect.error.generic') });
      },
    );
    return () => {
      tokens.next(); // unmount atau cakupan berubah: respons ini tidak dipakai lagi
    };
  }, [querying, jql, client, refreshKey, tokens, t]);

  const [filterOpen, setFilterOpen] = useState(false);
  // Add Filter nonaktif bila tidak ada yang bisa difilter (Requirement 55, A49). filterOpen hanya diset dari tombol ini.
  const addFilterEnabled = filterEnabled({
    querying,
    chartLoaded: !chart.loading,
    chartError: chart.error !== null,
    total: chart.total,
    filterActive,
    searchActive: normalizeSearchTerm(searchTerm) !== '',
  });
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
    // Requirement 2.2, 13.3: tanpa Defect_Group bertiket, Jira tidak dipanggil.
    data = (
      <Card>
        <EmptyState body={t('defect.page.empty')} />
      </Card>
    );
  } else {
    data = (
      <>
        {filterActive ? <Txt variant="small">{summary}</Txt> : null}
        {chart.error !== null ? <Notice text={t('defect.chart.loadFailed', { message: chart.error })} /> : null}
        <CoachTarget id="hist.charts">
          <DefectCharts issues={chart.issues} loading={chart.loading} total={chart.total} />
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
                  searchable
                  searchTerm={searchTerm}
                  onSearch={setSearchTerm}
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
      <Content {...coachScroll}>
        {status === 'noPat' ? <Notice text={t('defect.pat.missing')} tone="warn" icon="key-outline" /> : null}

        <CoachTarget id="hist.create" style={{ gap: 12 }}>
        <Button
          label={t('defect.page.create')}
          icon="add-circle-outline"
          disabled={!canAct}
          onPress={() => setTicketModal('manual')}
        />

        <Button
          label={t('defect.page.generate')}
          icon="document-text-outline"
          variant="secondary"
          disabled={!canAct}
          onPress={() => setTicketModal('generate')}
        />
        </CoachTarget>

        <CoachTarget id="hist.actions" style={{ flexDirection: 'row', gap: 12 }}>
          <Button
            label={t('defect.actions.refresh')}
            icon="refresh"
            variant="secondary"
            disabled={!querying}
            onPress={refresh}
            style={{ flex: 1 }}
          />
          <Button
            label={filterButtonLabel(activeFilterCount(applied), t('defect.filter.add'))}
            icon="funnel-outline"
            variant="secondary"
            disabled={!addFilterEnabled}
            onPress={() => setFilterOpen(true)}
            style={{ flex: 1 }}
          />
        </CoachTarget>

        {data}
      </Content>

      <DefectFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        applied={applied}
        onApply={(f) => setApplied(f)}
        priorityOptions={priorityOptions}
        statusOptions={statusOptions}
        demandDisabled={fieldsLoaded && demandFieldId === null}
      />

      <DefectTicketModal
        visible={ticketModal !== null}
        entry={ticketModal ?? 'manual'}
        personalNumber={pn}
        onClose={closeTicket}
      />
    </Screen>
  );
}
