// Phase 10 Part 3 (revisi, task 12.1): pemeriksaan sumber ringan halaman Defect Tracker, mengikuti pola tes
// komponen yang ada (tanpa react-native-testing-library).
// **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 2.2, 7.5, 9.2, 12.1, 12.2, 13.1, 13.2, 13.3, 13.5**
// Phase 12 Enhancement (task 54.4): cakupan dari Jira_Task project, keadaan kosong baru, filter Project dan key.
// **Validates: Requirements 51.5, 51.7, 51.8, 52.1, 52.9**
// Phase 12 Part 2 (task 56.2): tarik untuk refresh menggantikan tombol Refresh.
// **Validates: Requirements 56.1, 56.2, 56.5, 56.6, 56.7, 56.8**
// Phase 12 Enhancement Filter (task 61.2): Tombol Filter rata kanan (FilterButton di ACTIONS_ROW) menggantikan Add Filter.
// **Validates: Requirements 62.1, 62.2, 62.3, 62.4, 62.5, 62.8, 64.2**
// Phase 12 Enhancement 2 (task 64.6): applied dan searchTerm dari useSessionUiState, bukan useState lokal.
// **Validates: Requirements 66.7, 66.9, 66.10**
// Phase 12 Enhancement 2 (task 66.3): Baris_Aksi_Defect berisi DefectSearchField lalu FilterButton; tabel menerima `searching`.
// **Validates: Requirements 69.3, 69.4, 69.5, 69.6, 69.7**
// Phase 12 Enhancement 2 (task 67.8): pickIssues dari Klien_Jira diteruskan ke sheet filter.
// **Validates: Requirements 67.21**
// Phase 12 Enhancement 2 (task 68.4): Defect_Rate dari pencarian kedua di efek grafik dan TC Project_Cakupan.
// **Validates: Requirements 68.9, 68.10, 68.11, 68.12, 68.13**
// Phase 13 (task 98.4): Defect_Rate dari Total_Defect grafik dan dua Pencarian_Kategori, props categories dan scopeLabel.
// **Validates: Requirements 100.1, 100.2, 100.3, 100.4, 100.5, 100.6, 102.4**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import { defaultFilters } from '../../utils/defectFilters';
import { INITIAL_SESSION_UI } from '../../utils/sessionUiState';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('DefectTrackerScreen (Defect Tracker)', () => {
  const src = read('screens/DefectTrackerScreen.tsx');

  it('semua kunci teks tersedia di id dan en', () => {
    const keys = [...src.matchAll(/t\('([a-z]+\.[^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
    }
  });

  it('keadaan kosong Cakupan_Aktif: noTask untuk sumber bawaan, noScope selain itu (Requirement 51.7, 51.8)', () => {
    expect(src).toContain("t(scope.source === 'default' ? 'defect.page.noTask' : 'defect.page.noScope')");
    expect(src).not.toContain('defect.page.empty');
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['defect.page.empty']).toBeUndefined();
      expect(typeof DICT[lang]['defect.page.noTask']).toBe('string');
      expect(typeof DICT[lang]['defect.page.noScope']).toBe('string');
    }
    // Phase 13 (task 100.1, Requirement 102.1): noTask menyebut Cakupan_Bawaan baru (In Progress atau Done di sprint ini).
    expect(DICT.id['defect.page.noTask']).toBe(
      'Belum ada project In Progress atau project Done yang dibuat di sprint ini dengan Jira Task. Tambahkan Jira Task di Detail Project.',
    );
    expect(DICT.en['defect.page.noTask']).toBe(
      'No In Progress project or Done project created this sprint has a Jira Task yet. Add a Jira Task in Project Detail.',
    );
    expect(DICT.id['defect.page.noScope']).toBe('Project yang dipilih belum punya Jira Task. Ubah filter.');
    // Phase 12 Part 2 (task 55.3): tombol Buat Tiket Temuan diganti item Manual di FAB Defect.
    expect(DICT.id['defect.fab.manual']).toBe('Manual');
    expect(DICT.en['defect.fab.manual']).toBe('Manual');
  });

  it('memakai AppBar Defect Tracker, komponen alur Defect_Group, dan JQL Cakupan_Aktif dari Jira_Task', () => {
    expect(src).toContain("t('hist.defect.title')");
    expect(src).not.toContain('DefectPlaceholder');
    for (const name of ['DefectTicketModal', 'DefectFilterSheet', 'DefectCharts', 'DefectIssueTable']) {
      expect(src).toContain(`<${name}`);
    }
    expect(src).not.toContain('DefectGroupFilter');
    // Phase 13 (task 96.6, Requirement 98.7): Cakupan_Bawaan memakai jendela sprint bersama Dashboard.
    expect(src).toContain("import { sprintWindowFor } from '../store/sprintRange';");
    expect(src).toContain('const sprintWindow = sprintWindowFor(state, state.activeProductId, new Date());');
    expect(src).toContain(
      'const windowKey = `${sprintWindow.startDate.getTime()}-${sprintWindow.endDate.getTime()}`;',
    );
    expect(src).toContain('scopeKeysFor(state.projects, state.activeProductId, applied, sprintWindow)');
    expect(src).toContain('[state.projects, state.activeProductId, applied, windowKey]');
    expect(src).toContain('buildDefectScopeJql(scope.keys, combineExtraJql(DEFECT_LIST_JQL, filterJql))');
    expect(src).toContain('projectTaskOptions(state.projects, state.activeProductId)');
    expect(src).toContain(
      'buildFilterJql({ dateFrom, dateTo, priority, status: statusFilter, demand, assignee }, { demandFieldId })',
    );
    expect(src).toContain('defectGroupPageStatus(patSaved, scope.keys.length > 0)');
    for (const gone of ['buildGroupScopeJql', 'hasTicketedGroup', 'ALL_GROUPS', 'defectGroupsOf']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    expect(src).toContain('applyJiraStatusesToGroups');
    expect(src).toContain('applyRef.current(r.value.issues)');
    expect(src).toMatch(/<DefectIssueTable[^>]*\bshowProject\b(?!=)/);
  });

  it('applyJiraStatusesToGroups tetap dipanggil dari hasil grafik; Cakupan_Aktif kosong tidak memanggil Jira (Requirement 51.5, 51.6)', () => {
    expect(src).toContain('const { state, applyJiraStatusesToGroups } = useStore();');
    expect(src).toContain('applyRef.current = applyJiraStatusesToGroups;');
    // Dipanggil sesudah grafik berhasil dimuat, dengan tiket hasil pencarian yang sama.
    expect(src).toMatch(
      /setChart\(\{ loading: false, issues: r\.value\.issues, total: r\.value\.total, error: null, loadedKey: key \}\);\s*applyRef\.current\(r\.value\.issues\);/,
    );
    expect(src).toContain('if (!querying || jql === null) {');
    expect(src.indexOf('if (!querying || jql === null) {')).toBeLessThan(src.indexOf('client.searchIssues(chartSearchInput(jql))'));
  });

  it('filter Project dan key Jira Task lewat sheet; ringkasan memuat label dan judul project (Requirement 52.1, 52.8)', () => {
    for (const gone of ['taskId', 'taskLabel', 'groupFilterOptions', 'effectiveApplied', 'resolveGroupFilter', 'setAppliedFilters']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    // Phase 12 Enhancement 2 (task 64.6, Requirement 66.7): applied dari State_UI_Sesi, bukan useState lokal.
    expect(src).toContain(
      'const { defectFilters: applied, setDefectFilters: setApplied, defectSearch: searchTerm, setDefectSearch: setSearchTerm } = useSessionUiState();',
    );
    expect(src).not.toContain('useState<DefectFilters>(');
    expect(src).not.toMatch(/\[searchTerm, setSearchTerm\] = useState/);
    expect(src).toContain('onApply={(f) => setApplied(f)}');
    expect(src).not.toMatch(/<DefectFilterSheet[^>]*\bgroups=/);
    const sheetAt = src.indexOf('<DefectFilterSheet');
    expect(src.slice(sheetAt, src.indexOf('/>', sheetAt))).toContain('projectOptions={taskOptions}');
    // Phase 12 Enhancement 2 (task 67.8, Requirement 67.21): saran key memakai issue picker dari Klien_Jira yang sama.
    expect(src).toContain('const pickIssues = useCallback((input: JiraPickInput) => client.pickIssues(input), [client]);');
    expect(src.slice(sheetAt, src.indexOf('/>', sheetAt))).toContain('pickIssues={pickIssues}');
    expect(src).toContain('assignee: t(\'defect.filter.summary.assignee\')');
    expect(src).toContain("project: t('defect.filter.summary.project')");
    expect(src).toContain("task: t('defect.filter.summary.task')");
    expect(src).toContain('taskOptions.find((o) => o.projectId === applied.projectId)?.projectTitle ?? null');
    expect(src).toContain('filterSummary(applied, summaryLabels, { projectTitle })');
  });

  it('tidak lagi memakai alur lama', () => {
    // `defectScope` lama (buildScopeJql) sudah dihapus; nama modul itu kini dipakai utils/defectScope Phase 12.
    for (const name of ['DefectFormModal', 'DefectImportModal', 'ProjectFilter', 'buildScopeJql']) {
      expect([name, src.includes(name)]).toEqual([name, false]);
    }
    expect(src).not.toMatch(/\bapplyJiraStatuses\b/);
    expect(src).not.toContain('DefectWizard');
    expect(src).not.toContain('DefectDraftList');
  });

  it('urutan tampilan: RefreshControl pada Content, Field_Cari_Tiket, Tombol Filter, grafik, tabel, lalu FAB Defect sesudah Content (Requirement 1.1, 33, 54.1, 56.2, 62.4, 69.5)', () => {
    const ret = src.search(/return \(\s*<Screen>/);
    expect(ret).toBeGreaterThan(0);
    const body = src.slice(ret);
    // Grafik dan tabel dirender lewat {data} yang ditempatkan setelah baris tombol. FAB Defect di dalam Screen,
    // di luar ScrollView Content, agar tetap di kanan bawah saat konten digulir.
    const pos = [
      '<Content',
      'refreshControl={',
      '<CoachTarget id="hist.actions"',
      '<DefectSearchField',
      '<FilterButton',
      '{data}',
      '</Content>',
      '<DefectFab canAct={canAct} onOpen={setTicketModal} />',
      '</Screen>',
    ].map((s) => body.indexOf(s));
    for (const p of pos) expect(p).toBeGreaterThan(0);
    expect(pos).toEqual([...pos].sort((a, b) => a - b));
    expect(src.indexOf('<DefectCharts')).toBeLessThan(src.indexOf('<DefectIssueTable'));
  });

  it('hist.actions berisi Field_Cari_Tiket lalu Tombol Filter; tombol Refresh diganti RefreshControl pada Content, tanpa panel filter permanen (Requirement 33, 56.1, 56.2, 56.6, 62.2, 62.3, 69.3, 69.4, 69.7)', () => {
    const start = src.indexOf('<CoachTarget id="hist.actions">');
    expect(start).toBeGreaterThan(0);
    const row = src.slice(start, src.indexOf('</CoachTarget>', start));
    expect(row.match(/<DefectSearchField/g)).toHaveLength(1);
    expect(row.match(/<FilterButton/g)).toHaveLength(1);
    // Satu View baris: Field_Cari_Tiket di kiri, Tombol Filter di kanan (Requirement 69.3).
    const rowView = row.indexOf('<View style={ACTIONS_ROW}>');
    expect(rowView).toBeGreaterThan(-1);
    expect(row.indexOf('<DefectSearchField')).toBeGreaterThan(rowView);
    expect(row.indexOf('<FilterButton')).toBeGreaterThan(row.indexOf('<DefectSearchField'));
    expect(row.indexOf('</View>')).toBeGreaterThan(row.indexOf('<FilterButton'));
    // Props Field_Cari_Tiket (Requirement 69.4).
    const fieldAt = row.indexOf('<DefectSearchField');
    const field = row.slice(fieldAt, row.indexOf('/>', fieldAt));
    expect(field).toContain('value={searchTerm}');
    expect(field).toContain('onSearch={setSearchTerm}');
    expect(field).toContain('disabled={!addFilterEnabled}');
    expect(src).toContain("import DefectSearchField from '../components/defect/DefectSearchField';");
    expect(src).toContain("const ACTIONS_ROW = { flexDirection: 'row', alignItems: 'center', gap: 8 } as const;");
    // Isi ACTIONS_ROW: baris dengan jarak 8, tidak lagi rata kanan dan tidak selebar penuh (Requirement 69.3).
    const actionsRow = src.match(/const ACTIONS_ROW = (\{[^}]*\}) as const;/);
    expect(actionsRow).not.toBeNull();
    expect(actionsRow![1]).toContain("flexDirection: 'row'");
    expect(actionsRow![1]).toContain("alignItems: 'center'");
    expect(actionsRow![1]).toContain('gap: 8');
    expect(actionsRow![1]).not.toContain("justifyContent: 'flex-end'");
    expect(actionsRow![1]).not.toContain("width: '100%'");
    // Tabel tiket hanya menerima `searching`; pencarian tidak lagi dirender di tabel (Requirement 69.6, 69.7).
    const tableAt = src.indexOf('<DefectIssueTable');
    expect(tableAt).toBeGreaterThan(0);
    const table = src.slice(tableAt, src.indexOf('/>', tableAt));
    expect(table).toContain("searching={normalizeSearchTerm(searchTerm) !== ''}");
    expect(table).not.toMatch(/\bsearchable\b/);
    expect(table).not.toContain('searchTerm=');
    expect(table).not.toContain('onSearch=');
    expect(row).toContain('count={activeFilterCount(applied)}');
    expect(row).toContain('disabled={!addFilterEnabled}');
    expect(row).toContain('onPress={() => setFilterOpen(true)}');
    for (const gone of ['<Button', "width: '100%'", 'filterButtonLabel', 'defect.filter.add', 'onPress={refresh}', 'icon="refresh"', 'flex: 1']) {
      expect([gone, row.includes(gone)]).toEqual([gone, false]);
    }
    // Tombol Add Filter selebar penuh dan label lamanya hilang dari seluruh layar (Requirement 62.3).
    expect(src).not.toContain('filterButtonLabel');
    expect(src).not.toContain('defect.filter.add');
    // Content tetap menerima props useCoachScroller; refreshControl ditambahkan sesudahnya tanpa menimpa.
    expect(src).toMatch(/<Content\s+contentContainerStyle=\{FAB_SPACE\}\s+\{\.\.\.coachScroll\}\s+refreshControl=\{/);
    expect(src).toContain('refreshing={pullKey !== null}');
    expect(src).toContain('onRefresh={onPull}');
    expect(src).toContain('if (!shouldStartPull(querying, pullKey)) return;');
    expect(src).toContain('setPullKey(refreshKey + 1);');
    // Kunci tombol Refresh lama dihapus dari layar dan kamus (Requirement 56.6).
    expect(src).not.toContain('defect.actions.refresh');
    for (const lang of ['id', 'en'] as const) expect(DICT[lang]['defect.actions.refresh']).toBeUndefined();
    expect(src).not.toContain('DefectFilterPanel');
    expect(src).not.toContain('headerAction');
    expect(src).toContain('activeFilterCount(applied)');
    expect(src).toContain('const [filterOpen, setFilterOpen] = useState(false);');
    expect(src).toContain('visible={filterOpen}');
    expect(src).toContain('<DefectFab canAct={canAct}');
    expect(src).toContain('enabled={querying}');
  });

  it('Tombol Filter memakai filterEnabled({ patSaved }); Manual dan Generate memakai canAct, tarik refresh memakai querying (Requirement 52.9, 56.5, 62.2, 62.5)', () => {
    expect(src).toContain('filterEnabled,');
    expect(src).toContain('const addFilterEnabled = filterEnabled({ patSaved });');
    const startAt = src.indexOf('<FilterButton');
    expect(startAt).toBeGreaterThan(0);
    const btn = src.slice(startAt, src.indexOf('/>', startAt));
    expect(btn).toContain('disabled={!addFilterEnabled}');
    expect(btn).not.toContain('canAct');
    // Sheet filter hanya dibuka dari Tombol Filter.
    expect(src.match(/setFilterOpen\(true\)/g)).toHaveLength(1);
    expect(btn).toContain('setFilterOpen(true)');
    // Manual dan Generate (FAB Defect) tetap memakai canAct; tarik untuk refresh hanya aktif saat querying.
    expect(src.match(/disabled=\{!canAct\}/g)).toBeNull();
    expect(src.match(/<DefectFab canAct=\{canAct\}/g)).toHaveLength(1);
    expect(read('components/defect/DefectFab.tsx').match(/disabled: !canAct/g)).toHaveLength(1);
    expect(src).not.toContain('disabled={!querying}');
    expect(src.match(/enabled=\{querying\}/g)).toHaveLength(1);
  });

  it('FAB Defect menggantikan tombol Buat Tiket Temuan dan Generate Tiket Defect; item membuka modal entry manual atau generate, nonaktif tanpa izin (Requirement 38.1, 54.1 sampai 54.4)', () => {
    for (const gone of ['hist.create', "t('defect.page.create')", "t('defect.page.generate')", 'setTicketModal(\'manual\')', 'setTicketModal(\'generate\')']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    const fab = read('components/defect/DefectFab.tsx');
    expect(fab).toContain("manual: 'create-outline'");
    expect(fab).toContain("generate: 'document-text-outline'");
    expect(fab).toContain('disabled: !canAct');
    expect(fab).toContain('runDefectFabItem(key, canAct, onOpen)');
    expect(fab).toContain('<ActionFab');
    expect(src).toContain('onOpen={setTicketModal}');
    expect(src).toContain("useState<null | 'manual' | 'generate'>(null)");
    expect(src).toContain('visible={ticketModal !== null}');
    expect(src).toContain("entry={ticketModal ?? 'manual'}");
    expect(src.match(/<DefectTicketModal/g)).toHaveLength(1);
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['defect.page.create']).toBeUndefined();
      expect(DICT[lang]['defect.page.generate']).toBeUndefined();
      expect(DICT[lang]['defect.fab.generate']).toBe('Generate');
      expect(DICT[lang]['defect.fab.generate.subtitle']).not.toMatch(/SIT/);
    }
  });

  it('refreshKey naik saat modal tiket ditutup dengan created true', () => {
    expect(src).toContain('if (created) refresh();');
    expect(src).toContain('onClose={closeTicket}');
  });

  it('meneruskan total tiket yang cocok ke grafik (Requirement 7.5)', () => {
    expect(src).toContain('total: r.value.total');
    expect(src).toContain('total={chart.total}');
    expect(src).toContain('chartSearchInput(jql)');
  });

  // Phase 12 Enhancement 2 (task 68.4). **Validates: Requirements 68.9, 68.10, 68.11, 68.12, 68.13**
  // Phase 13 (task 98.4): pencarian terbuka diganti dua Pencarian_Kategori (Done, In Progress); Total_Defect dari
  // Pencarian_Grafik; categories dan scopeLabel ke grafik.
  // **Validates: Requirements 100.1, 100.2, 100.3, 100.4, 100.5, 100.6, 102.4**
  it('Defect_Rate: dua Pencarian_Kategori di efek grafik dengan token yang sama, Jumlah_Scenario dari TC project, categories dan rate ke grafik', () => {
    expect(src).toMatch(
      /import \{\s*categoryView,\s*defectRateView,\s*DONE_DEFECT_JQL,\s*IN_PROGRESS_DEFECT_JQL,\s*scopeScenarioCount,\s*type CountResult,\s*\} from '\.\.\/utils\/defectRate';/,
    );
    expect(src).toContain(
      "import { buildDefectScopeJql, chartScopeLabel, projectTaskOptions, scopeKeysFor } from '../utils/defectScope';",
    );
    expect(src).toContain("const [doneCount, setDoneCount] = useState<CountResult>({ kind: 'loading' });");
    expect(src).toContain("const [inProgressCount, setInProgressCount] = useState<CountResult>({ kind: 'loading' });");
    // Jumlah_Scenario (Requirement 68.12) dengan project terpilih di filter.
    const memoAt = src.indexOf('const scenarioScope = useMemo(');
    expect(memoAt).toBeGreaterThan(0);
    const memo = src.slice(memoAt, src.indexOf('const chartTotal', memoAt));
    expect(memo).toContain('scopeScenarioCount({');
    expect(memo).toContain('projectId: applied.projectId,');
    expect(memo).toContain('window: sprintWindow,');
    expect(memo).toContain('tcCountOf: (id) => scenarioTestCasesForProject(state, id).length,');
    expect(memo).toContain('[state, scope, applied.projectId, windowKey]');
    // Total_Defect dari Pencarian_Grafik (Requirement 100.1); categoryView memberi hitungan ke rate (Requirement 100.4).
    expect(src).toMatch(
      /const chartTotal: CountResult = chart\.loading\s*\? \{ kind: 'loading' \}\s*: chart\.error !== null\s*\? \{ kind: 'error' \}\s*: \{ kind: 'ok', count: chart\.total \};/,
    );
    expect(src).toContain('const categories = categoryView(chartTotal, doneCount, inProgressCount);');
    expect(src).toContain('const rate = defectRateView(scenarioScope, categories);');
    expect(src).toContain("const scopeLabel = chartScopeLabel(scope, projectTitle, t('defect.chart.scope.all'));");
    // Dua Pencarian_Kategori di efek grafik, sesudah token diambil dan sebelum pencarian grafik (Requirement 100.2).
    const effectAt = src.indexOf('const mine = tokens.next();');
    const doneAt = src.indexOf(
      'client.searchIssues({ jql: combineExtraJql(jql, DONE_DEFECT_JQL), startAt: 0, maxResults: 1 })',
    );
    const inProgressAt = src.indexOf(
      'client.searchIssues({ jql: combineExtraJql(jql, IN_PROGRESS_DEFECT_JQL), startAt: 0, maxResults: 1 })',
    );
    const chartAt = src.indexOf('client.searchIssues(chartSearchInput(jql))');
    expect(effectAt).toBeGreaterThan(0);
    expect(doneAt).toBeGreaterThan(effectAt);
    expect(inProgressAt).toBeGreaterThan(doneAt);
    expect(chartAt).toBeGreaterThan(inProgressAt);
    expect(src.slice(effectAt, chartAt).match(/maxResults: 1\b/g)).toHaveLength(2);
    for (const loading of ["setDoneCount({ kind: 'loading' });", "setInProgressCount({ kind: 'loading' });"]) {
      expect([loading, src.indexOf(loading) > effectAt, src.indexOf(loading) < doneAt]).toEqual([loading, true, true]);
    }
    // Respons berhasil dan gagal hanya dipakai bila token masih terbaru; galat menjadi { kind: 'error' } (Requirement 100.3).
    const blocks: [string, string][] = [
      ['setDoneCount', src.slice(doneAt, inProgressAt)],
      ['setInProgressCount', src.slice(inProgressAt, chartAt)],
    ];
    for (const [setter, block] of blocks) {
      expect([setter, block.match(/tokens\.isCurrent\(mine\)/g)?.length]).toEqual([setter, 2]);
      expect(block).toMatch(
        new RegExp(
          `if \\(!tokens\\.isCurrent\\(mine\\)\\) return;[^\\n]*\\n\\s*${setter}\\(r\\.ok \\? \\{ kind: 'ok', count: r\\.value\\.total \\} : \\{ kind: 'error' \\}\\);`,
        ),
      );
      expect(block).toContain(`if (tokens.isCurrent(mine)) ${setter}({ kind: 'error' });`);
      // loadedKey tetap mengikuti respons grafik saja.
      expect(block).not.toContain('loadedKey');
    }
    // Pencarian terbuka lama hilang dari kode (komentar riwayat diabaikan).
    const code = src.replace(/\/\/[^\n]*/g, '');
    for (const gone of ['OPEN_DEFECT_JQL', 'statusCategory != Done', 'openCount', 'setOpenCount', 'OpenCount']) {
      expect([gone, code.includes(gone)]).toEqual([gone, false]);
    }
    // Props categories dan scopeLabel ke grafik (Requirement 100.5, 100.6, 102.4).
    expect(src).toContain(
      '<DefectCharts issues={chart.issues} loading={chart.loading} total={chart.total} rate={rate} categories={categories} scopeLabel={scopeLabel} />',
    );
  });

  it('placeholder lama dan kunci cmp.defect.* sudah dihapus (Requirement 1.3)', () => {
    expect(fs.existsSync(path.join(SRC, 'components', 'DefectPlaceholder.tsx'))).toBe(false);
    for (const lang of ['id', 'en'] as const) {
      expect(Object.keys(DICT[lang]).filter((k) => k.startsWith('cmp.defect.'))).toEqual([]);
    }
  });

  it('aksi tiket lewat TicketActionHost (Requirement 19.4 sampai 19.9, 24.4, 24.5)', () => {
    expect(src).toContain('<TicketActionHost');
    expect(src).toContain('notify={snackbar.show}');
    expect(src).toContain('onChanged={refresh}');
    expect(src).toContain('onAction={api.onAction}');
    expect(src).toContain('actionsDisabled={api.actionsDisabled}');
    expect(src).toContain('{api.errorNotice}');
    // Logika aksi sudah pindah ke TicketActionHost.
    for (const gone of [
      '<DefectTicketDetailModal',
      '<DefectTicketEditModal',
      'Alert',
      'deleteIssue',
      'removeDefectByKey',
      'setOperationBusy',
      'deleteErrorKey',
    ]) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    expect(src.indexOf('<DefectCharts')).toBeLessThan(src.indexOf('<TicketActionHost'));
    expect(src.indexOf('<TicketActionHost')).toBeLessThan(src.indexOf('<DefectIssueTable'));
  });

  it('tidak membuat pencarian PAT baru: klien hapus memakai client yang sama', () => {
    expect(src.match(/createJiraClient\(/g)).toHaveLength(1);
    expect(src.match(/jiraCredentials\.load/g)).toHaveLength(1);
  });

  it('sheet filter berjudul Filter, DefectGroupFilter sudah dihapus', () => {
    expect(fs.existsSync(path.join(SRC, 'components', 'defect', 'DefectGroupFilter.tsx'))).toBe(false);
    expect(DICT.id['defect.filter.sheetTitle']).toBe('Filter');
    expect(DICT.en['defect.filter.sheetTitle']).toBe('Filter');
    for (const lang of ['id', 'en'] as const) {
      expect(Object.keys(DICT[lang]).filter((k) => k.startsWith('defect.wiz.list.filter.'))).toEqual([]);
    }
  });

  it('filter diterapkan terpisah dari draft, opsi Priority dan Status dari Jira (Requirement 26.2, 26.3)', () => {
    // Phase 12 Enhancement 2 (task 64.6, Requirement 66.7): nilai awal applied kini INITIAL_SESSION_UI.defectFilters
    // (defaultFilters()), dipegang SessionUiProvider; layar hanya membaca lewat useSessionUiState.
    expect(src).toContain("import { useSessionUiState } from '../navigation/SessionUiState';");
    expect(src).toMatch(/const \{ defectFilters: applied, setDefectFilters: setApplied,[^}]*\} = useSessionUiState\(\);/);
    expect(src).not.toContain('useState<DefectFilters>(');
    expect(INITIAL_SESSION_UI.defectFilters).toEqual(defaultFilters());
    expect(src).toContain('onApply={(f) => setApplied(f)}');
    expect(src).toContain('Promise.all([client.listPriorities(), client.listStatuses(), client.listFields()])');
    expect(src).toContain('if (patSaved !== true) return;');
    expect(src).toContain('fallbackPriorityNames()');
    expect(src).toContain('priorityOptions={priorityOptions}');
    expect(src).toContain('statusOptions={statusOptions}');
    expect(src).toContain('if (!active) return;');
  });

  it('field Demand ditemukan lewat listFields dan findDemandFieldId, diteruskan ke buildFilterJql (Requirement 34.3, 34.4)', () => {
    expect(src).toContain('findDemandFieldId(f.value, DEFECT_DEMAND_FIELD_ID)');
    expect(src).toContain('setDemandFieldId(f.ok ?');
    expect(src).toContain('{ demandFieldId }');
    expect(src).toMatch(/buildFilterJql\(\{[^}]*demand[^}]*\}, \{ demandFieldId \}\)/);
    expect(src).toContain('demandDisabled={fieldsLoaded && demandFieldId === null}');
    expect(src).toContain('activeFilterCount(applied)');
    expect(src).toContain('priorityChoices(p.value.map((i) => i.name))');
  });

  it('ringkasan filter di atas grafik dan pesan kosong saat filter aktif (Requirement 26.6, 26.8)', () => {
    expect(src).toContain('filterSummary(applied,');
    expect(src).toContain('{filterActive ? <Txt variant="small">{summary}</Txt> : null}');
    expect(src.indexOf('{summary}')).toBeLessThan(src.indexOf('<DefectCharts'));
    expect(src).toContain('emptyText={t(emptyTextKey(applied))}');
    expect(DICT.id['defect.filter.emptyMatch']).toBe('Tidak ada tiket yang cocok dengan filter');
    expect(DICT.en['defect.filter.emptyMatch']).toBe('No tickets match the filters');
    for (const lang of ['id', 'en'] as const) expect(DICT[lang]['defect.filter.emptyMatch']).not.toMatch(/SIT/);
    expect(read('components/defect/DefectIssueTable.tsx')).toContain("emptyText ?? t('defect.table.empty')");
  });

  it('muat ulang setelah Update atau Hapus tidak mereset filter yang diterapkan (Requirement 26.7)', () => {
    expect(src).toContain('onChanged={refresh}');
    expect(src).toContain('const refresh = () => setRefreshKey((k) => k + 1);');
    expect(src).not.toMatch(/setApplied\(defaultFilters/);
  });

  it('tidak ada teks "Defect Group" di locale id dan en', () => {
    for (const lang of ['id', 'en'] as const) {
      const hits = Object.entries(DICT[lang]).filter(([, v]) => /defect[ _]group|kelompok defect/i.test(v));
      expect(hits).toEqual([]);
    }
  });

  it('kunci i18n aksi tabel identik di id dan en', () => {
    const keys = (lang: 'id' | 'en') =>
      Object.keys(DICT[lang]).filter((k) => k.startsWith('defect.table.')).sort();
    expect(keys('id')).toEqual(keys('en'));
    for (const k of ['defect.table.delete.title', 'defect.table.delete.failed', 'defect.table.update.success']) {
      expect(typeof DICT.id[k]).toBe('string');
      expect(typeof DICT.en[k]).toBe('string');
    }
  });

  it('MainTabNavigator meneruskan sesi ke DefectTrackerScreen', () => {
    expect(read('navigation/MainTabNavigator.tsx')).toContain('<DefectTrackerScreen session={session} onBack={onBack} />');
  });
});
