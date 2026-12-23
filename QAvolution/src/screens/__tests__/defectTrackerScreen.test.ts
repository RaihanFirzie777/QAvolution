// Phase 10 Part 3 (revisi, task 12.1): pemeriksaan sumber ringan halaman Defect Tracker, mengikuti pola tes
// komponen yang ada (tanpa react-native-testing-library).
// **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 2.2, 7.5, 9.2, 12.1, 12.2, 13.1, 13.2, 13.3, 13.5**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';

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

  it('pesan kosong Requirement 2.2', () => {
    expect(src).toContain("t('defect.page.empty')");
    expect(DICT.id['defect.page.empty']).toBe('Belum ada tiket temuan. Tekan Buat Tiket Temuan untuk mulai.');
    expect(DICT.en['defect.page.empty']).toBe('No defect tickets yet. Tap Create Defect Ticket to get started.');
    expect(DICT.id['defect.page.create']).toBe('Buat Tiket Temuan');
  });

  it('memakai AppBar Defect Tracker, komponen alur Defect_Group, dan JQL cakupan kelompok', () => {
    expect(src).toContain("t('hist.defect.title')");
    expect(src).not.toContain('DefectPlaceholder');
    for (const name of ['DefectTicketModal', 'DefectFilterSheet', 'DefectCharts', 'DefectIssueTable']) {
      expect(src).toContain(`<${name}`);
    }
    expect(src).not.toContain('DefectGroupFilter');
    expect(src).toContain('buildGroupScopeJql(groups, ALL_GROUPS, combineExtraJql(DEFECT_LIST_JQL, filterJql))');
    expect(src).toContain(
      'buildFilterJql({ dateFrom, dateTo, priority, status: statusFilter, demand, assignee }, { demandFieldId })',
    );
    expect(src).toContain('defectGroupPageStatus(patSaved, hasTicketedGroup(groups))');
    expect(src).toContain('applyJiraStatusesToGroups');
    expect(src).toContain('applyRef.current(r.value.issues)');
    expect(src).toMatch(/<DefectIssueTable[^>]*\bshowProject\b(?!=)/);
  });

  it('cakupan selalu semua Defect_Group bertiket, tanpa filter Jira Task (Requirement 45.2)', () => {
    for (const gone of ['taskId', 'taskLabel', 'groupFilterOptions', 'effectiveApplied', 'resolveGroupFilter', 'setAppliedFilters']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    expect(src).toContain('const [applied, setApplied] = useState<DefectFilters>(defaultFilters);');
    expect(src).toContain('onApply={(f) => setApplied(f)}');
    expect(src).not.toMatch(/<DefectFilterSheet[^>]*\bgroups=/);
    expect(src).toContain('assignee: t(\'defect.filter.summary.assignee\')');
  });

  it('tidak lagi memakai alur lama', () => {
    for (const name of ['DefectFormModal', 'DefectImportModal', 'ProjectFilter', 'buildScopeJql', 'defectScope']) {
      expect([name, src.includes(name)]).toEqual([name, false]);
    }
    expect(src).not.toMatch(/\bapplyJiraStatuses\b/);
    expect(src).not.toContain('DefectWizard');
    expect(src).not.toContain('DefectDraftList');
  });

  it('urutan tampilan: Buat Tiket Temuan, baris Refresh + Add Filter, grafik, tabel (Requirement 1.1, 33)', () => {
    const ret = src.search(/return \(\s*<Screen>/);
    expect(ret).toBeGreaterThan(0);
    const body = src.slice(ret);
    // Grafik dan tabel dirender lewat {data} yang ditempatkan setelah baris tombol.
    const pos = [
      "t('defect.page.create')",
      "t('defect.page.generate')",
      "t('defect.actions.refresh')",
      "t('defect.filter.add')",
      '{data}',
    ].map((s) => body.indexOf(s));
    for (const p of pos) expect(p).toBeGreaterThan(0);
    expect(pos).toEqual([...pos].sort((a, b) => a - b));
    expect(src.indexOf('<DefectCharts')).toBeLessThan(src.indexOf('<DefectIssueTable'));
  });

  it('Refresh kiri dan Add Filter kanan dalam satu baris selebar sama, tanpa panel filter permanen (Requirement 33)', () => {
    const row = src.slice(src.indexOf('<CoachTarget id="hist.actions" style={{ flexDirection: \'row\', gap: 12 }}>'));
    expect(row.indexOf('onPress={refresh}')).toBeGreaterThan(0);
    expect(row.indexOf('onPress={refresh}')).toBeLessThan(row.indexOf('setFilterOpen(true)'));
    expect(row.slice(0, row.indexOf('{data}')).match(/style=\{\{ flex: 1 \}\}/g)).toHaveLength(2);
    expect(row).toContain('variant="secondary"');
    expect(row).toContain('icon="refresh"');
    expect(row).toContain('icon="funnel-outline"');
    expect(src).not.toContain('DefectFilterPanel');
    expect(src).not.toContain('headerAction');
    expect(src).toContain('filterButtonLabel(activeFilterCount(applied), t(\'defect.filter.add\'))');
    expect(src).toContain('const [filterOpen, setFilterOpen] = useState(false);');
    expect(src).toContain('visible={filterOpen}');
    expect(src).toContain('disabled={!canAct}');
    expect(src).toContain('disabled={!querying}');
  });

  it('Add Filter memakai filterEnabled; Create, Generate, dan Refresh tidak berubah (Requirement 55)', () => {
    expect(src).toContain('filterEnabled,');
    expect(src).toContain('const addFilterEnabled = filterEnabled({');
    expect(src).toContain('searchActive: normalizeSearchTerm(searchTerm) !== \'\'');
    const startAt = src.indexOf('label={filterButtonLabel(');
    expect(startAt).toBeGreaterThan(0);
    const btn = src.slice(src.lastIndexOf('<Button', startAt), src.indexOf('/>', startAt));
    expect(btn).toContain('disabled={!addFilterEnabled}');
    expect(btn).not.toContain('canAct');
    // Sheet filter hanya dibuka dari tombol Add Filter.
    expect(src.match(/setFilterOpen\(true\)/g)).toHaveLength(1);
    expect(btn).toContain('setFilterOpen(true)');
    // Create dan Generate tetap memakai canAct, Refresh tetap memakai querying.
    expect(src.match(/disabled=\{!canAct\}/g)).toHaveLength(2);
    expect(src.match(/disabled=\{!querying\}/g)).toHaveLength(1);
  });

  it('tombol Generate Tiket Defect: sekunder, selebar penuh, nonaktif tanpa PAT, buka modal entry generate (Requirement 38.1)', () => {
    const start = src.indexOf("label={t('defect.page.generate')}");
    expect(start).toBeGreaterThan(0);
    const btn = src.slice(src.lastIndexOf('<Button', start), src.indexOf('/>', start));
    expect(btn).toContain('variant="secondary"');
    expect(btn).toContain('icon="document-text-outline"');
    expect(btn).toContain('disabled={!canAct}');
    expect(btn).toContain("setTicketModal('generate')");
    expect(btn).not.toContain('flex: 1');
    expect(src).toContain("setTicketModal('manual')");
    expect(src).toContain("useState<null | 'manual' | 'generate'>(null)");
    expect(src).toContain('visible={ticketModal !== null}');
    expect(src).toContain("entry={ticketModal ?? 'manual'}");
    expect(src.match(/<DefectTicketModal/g)).toHaveLength(1);
    expect(DICT.id['defect.page.generate']).toBe('Generate Tiket Defect');
    expect(DICT.en['defect.page.generate']).toBe('Generate Defect Ticket');
    for (const lang of ['id', 'en'] as const) expect(DICT[lang]['defect.page.generate']).not.toMatch(/SIT/);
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
    expect(src).toContain('useState<DefectFilters>(defaultFilters)');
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
