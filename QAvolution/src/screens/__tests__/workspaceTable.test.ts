// Phase 10 task 49.1: tes sumber WorkspaceScreen (Requirement 49). Layar tidak dirender di Jest, jadi
// tes memastikan pemasangan tabel, filter, CalendarPicker, dan target coachmark lewat isi berkas.
// Phase 12 task 50.4 (Requirement 47.1, 47.3, 47.7, 47.8): pageSlice, clampPage, reset halaman, TablePager, ruang bawah.
// Phase 12 Enhancement Filter task 62.4 (Requirement 63): chip status, tanggal, CalendarPicker, dan galat rentang
// pindah ke components/WorkspaceFilterSheet.tsx; layar memasang sheet dengan onApply={update}.
// Task 62.5: Baris_Hitungan (pencarian, ws.showing, Tombol_Filter), filterOpen sebelum return bersyarat, props sheet,
// dan Reset filter pada keadaan kosong.
// Phase 12 Enhancement 2 task 64.6 (Requirement 66.8 sampai 66.11): filter, page, dan pageSize dari useSessionUiState.
import * as fs from 'fs';
import * as path from 'path';

import { EMPTY_WORKSPACE_FILTER } from '../../store/workspaceSummary';
import { INITIAL_SESSION_UI } from '../../utils/sessionUiState';
import { DEFAULT_WORKSPACE_PAGE_SIZE } from '../../utils/workspacePaging';

const screen = fs.readFileSync(path.resolve(__dirname, '..', 'WorkspaceScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
const sheet = fs
  .readFileSync(path.resolve(__dirname, '..', '..', 'components', 'WorkspaceFilterSheet.tsx'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('WorkspaceScreen: satu tabel dengan pencarian', () => {
  it('memakai filterWorkspaceRows dan tidak lagi memakai tiga grup', () => {
    expect(screen).toContain('filterWorkspaceRows(');
    expect(screen).not.toContain('workspaceGroups');
    expect(screen).not.toContain('ws.group.');
  });

  it('memasang empat kolom, teks hitungan, keadaan kosong, dan Reset filter', () => {
    for (const key of ['ws.table.name', 'ws.table.status', 'ws.table.tc', 'ws.table.created']) {
      expect(screen).toContain(`t('${key}')`);
    }
    expect(screen).toContain("t('ws.showing', { from: range.from, to: range.to, n: shown.length })");
    expect(screen).toContain("t('ws.noMatch')");
    expect(screen).toContain("t('ws.resetFilters')");
  });

  it('CalendarPicker From/To dan galat rentang ada di WorkspaceFilterSheet, tidak lagi di layar', () => {
    expect(screen).not.toContain('<CalendarPicker');
    expect(screen).not.toContain('<Chip');
    expect(screen).not.toContain('ws.filter.dateInvalid');
    expect(screen).not.toContain('isDateRangeInvalid(');
    expect(sheet).toContain('<CalendarPicker');
    expect(sheet).toContain("'dateFrom'");
    expect(sheet).toContain("'dateTo'");
    expect(sheet).toContain('canApplyDraft(draft)');
    expect(sheet).toContain("t('ws.filter.dateInvalid')");
  });

  it('memasang WorkspaceFilterSheet dan Tag status tabel memakai WORKSPACE_STATUS_TONE', () => {
    expect(screen.match(/<WorkspaceFilterSheet/g)?.length).toBe(1);
    expect(screen).toContain('<Tag label={statusLabel} tone={WORKSPACE_STATUS_TONE[row.status]} />');
    expect(screen).not.toContain('STATUS_TONE:');
    expect(screen).not.toContain('STATUS_OPTIONS');
  });

  it('Baris_Hitungan di bawah pencarian, di dalam ws.projects dan sebelum tabel (Requirement 63.1 sampai 63.3, 64.1)', () => {
    const start = screen.indexOf('<CoachTarget id="ws.projects"');
    const end = screen.indexOf('</CoachTarget>', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const block = screen.slice(start, end);
    const search = block.indexOf("placeholder={t('ws.search.placeholder')}");
    const showing = block.indexOf("t('ws.showing'");
    const button = block.indexOf('<FilterButton count={workspaceFilterCount(filter)}');
    const empty = block.indexOf('shown.length === 0 ?');
    expect(search).toBeGreaterThan(-1);
    expect(showing).toBeGreaterThan(search);
    expect(button).toBeGreaterThan(showing);
    expect(empty).toBeGreaterThan(button);
    expect(block.slice(search, button)).toContain('<View style={s.showingRow}>');
    expect(screen).toContain('<FilterButton count={workspaceFilterCount(filter)} onPress={() => setFilterOpen(true)} />');
    expect(screen.match(/<FilterButton/g)?.length).toBe(1);
  });

  it('filterOpen dideklarasikan sebelum return bersyarat (Requirement 63.15)', () => {
    const decl = screen.indexOf('const [filterOpen, setFilterOpen] = useState<boolean>(false);');
    const firstReturn = screen.indexOf('if (trasherOpen && session !== null)');
    expect(decl).toBeGreaterThan(-1);
    expect(firstReturn).toBeGreaterThan(decl);
  });

  it('WorkspaceFilterSheet menerima visible, onClose, applied, dan onApply', () => {
    const start = screen.indexOf('<WorkspaceFilterSheet');
    const block = screen.slice(start, screen.indexOf('/>', start));
    expect(block).toContain('visible={filterOpen}');
    expect(block).toContain('onClose={() => setFilterOpen(false)}');
    expect(block).toContain('applied={draftOf(filter)}');
    expect(block).toContain('onApply={update}');
  });

  it('ws.resetFilters tetap memanggil reset (Requirement 63.14)', () => {
    expect(screen).toMatch(/<Button label=\{t\('ws\.resetFilters'\)\}[^>]*onPress=\{reset\}/);
  });

  it('ketukan baris memanggil onOpenProject dan target coach tetap ada', () => {
    expect(screen).toContain('onOpenProject?.(row.id)');
    expect(screen).toContain('<CoachTarget id="ws.summary">');
    expect(screen).toContain('<CoachTarget id="ws.projects"');
  });

  it('gulir horizontal hanya membungkus tabel', () => {
    expect(screen.match(/<ScrollView horizontal/g)?.length).toBe(1);
  });

  it('state pencarian tidak dipersistenkan', () => {
    expect(screen).not.toMatch(/AsyncStorage|SecureStore|dispatch\(/);
  });
});

/** Isi blok arrow function `const name = (...) => { ... };` di tingkat komponen (indentasi dua spasi). */
function arrowBody(name: string): string {
  const m = screen.match(new RegExp(`const ${name} = \\([^)]*\\) => \\{([\\s\\S]*?)\\n  \\};`));
  if (m === null) throw new Error(`fungsi ${name} tidak ditemukan`);
  return m[1];
}

describe('WorkspaceScreen: pagination tabel (Phase 12)', () => {
  it('state page bawaan 1 dan pageSize bawaan DEFAULT_WORKSPACE_PAGE_SIZE', () => {
    expect(screen).toMatch(/from '\.\.\/utils\/workspacePaging'/);
    // Phase 12 Enhancement 2 (task 64.6, Requirement 66.8): filter, page, dan pageSize dari State_UI_Sesi; nilai
    // bawaannya kini INITIAL_SESSION_UI yang dipegang SessionUiProvider, bukan useState lokal.
    expect(screen).toContain("import { useSessionUiState } from '../navigation/SessionUiState';");
    expect(screen).toContain(
      'const { workspaceFilter: filter, setWorkspaceFilter: setFilter, workspacePage: page, setWorkspacePage: setPage, workspacePageSize: pageSize, setWorkspacePageSize: setPageSize } = useSessionUiState();',
    );
    for (const gone of ['useState<WorkspaceFilter>(', 'useState<number>(1)', 'useState<WorkspacePageSize>(']) {
      expect([gone, screen.includes(gone)]).toEqual([gone, false]);
    }
    expect(INITIAL_SESSION_UI.workspacePage).toBe(1);
    expect(INITIAL_SESSION_UI.workspacePageSize).toBe(DEFAULT_WORKSPACE_PAGE_SIZE);
    expect(INITIAL_SESSION_UI.workspaceFilter).toEqual(EMPTY_WORKSPACE_FILTER);
  });

  it('halaman di-clamp dengan clampPage dan tabel me-render irisan pageSlice', () => {
    expect(screen).toContain('const current = clampPage(page, shown.length, pageSize)');
    expect(screen).toContain('pageSlice(shown, current, pageSize)');
    expect(screen).toContain('const range = pageRange(current, pageSize, shown.length)');
    expect(screen).toContain('visible.map(');
    expect(screen).not.toContain('shown.map(');
  });

  it('filter, reset, dan ukuran halaman mengembalikan ke halaman 1', () => {
    const update = arrowBody('update');
    expect(update).toContain('setFilter(');
    expect(update).toContain('applyWorkspacePatch(');
    expect(update).toContain('setPage(1)');
    const reset = arrowBody('reset');
    expect(reset).toContain('setFilter(EMPTY_WORKSPACE_FILTER)');
    expect(reset).toContain('setPage(1)');
    const onPageSize = arrowBody('onPageSize');
    expect(onPageSize).toContain('setPageSize(parseWorkspacePageSize(size))');
    expect(onPageSize).toContain('setPage(1)');
    // Pencarian lewat update; status dan tanggal dari sheet (Terapkan/Reset) juga lewat update, bukan setFilter langsung.
    expect(screen).toContain('onChangeText={(query) => update({ query })}');
    expect(screen).toContain('onApply={update}');
    expect(screen.match(/setFilter\(/g)?.length).toBe(2);
  });

  it('TablePager tepat sesudah tabel, hanya di cabang shown.length > 0', () => {
    expect(screen).toContain("import TablePager from '../components/TablePager'");
    expect(screen.match(/<TablePager/g)?.length).toBe(1);
    const emptyBranch = screen.indexOf('shown.length === 0 ?');
    const noMatch = screen.indexOf("t('ws.noMatch')");
    const tableEnd = screen.indexOf('</ScrollView>\n              </View>');
    const pager = screen.indexOf('<TablePager');
    expect(emptyBranch).toBeGreaterThan(-1);
    expect(noMatch).toBeGreaterThan(emptyBranch);
    expect(tableEnd).toBeGreaterThan(noMatch);
    expect(pager).toBeGreaterThan(tableEnd);
    // Tidak ada elemen lain di antara penutup View tabel dan TablePager.
    const between = screen.slice(tableEnd + '</ScrollView>\n              </View>'.length, pager);
    expect(between.trim()).toBe('');
  });

  it('TablePager menerima halaman ter-clamp, total hasil filter, dan daftar ukuran Workspace', () => {
    const block = screen.slice(screen.indexOf('<TablePager'), screen.indexOf('/>', screen.indexOf('<TablePager')));
    expect(block).toContain('page={current}');
    expect(block).toContain('total={shown.length}');
    expect(block).toContain('pageSize={pageSize}');
    expect(block).toContain('sizes={WORKSPACE_PAGE_SIZES}');
    expect(block).toContain('onPage={setPage}');
    expect(block).toContain('onPageSize={onPageSize}');
  });

  it('ruang bawah konten cukup agar Pager tidak tertutup FAB (56 + 16 + jarak)', () => {
    expect(screen).toContain('contentContainerStyle={s.contentPad}');
    const m = screen.match(/contentPad: \{ paddingBottom: (\d+) \}/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(56 + 16 + 24);
  });
});
