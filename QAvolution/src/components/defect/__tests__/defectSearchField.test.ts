// Task 47.2: field pencarian tabel tiket, pemeriksaan sumber. **Validates: Requirements 47.1, 47.2, 47.3, 47.4, 47.5, 47.6**
// Phase 12 Enhancement 2 (task 66.3): pencarian pindah dari DefectIssueTable ke DefectSearchField (Field_Cari_Tiket)
// di Baris_Aksi_Defect; tabel hanya menerima `searching`, halaman hasil modal tanpa pencarian.
// **Validates: Requirements 69.1, 69.2, 69.3, 69.6, 69.12**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('DefectSearchField (Field_Cari_Tiket)', () => {
  const src = read('components/defect/DefectSearchField.tsx');

  it('has search icon, clear button, search keyboard key, and 100 character limit (Requirement 69.1)', () => {
    expect(src).toContain('search-outline');
    expect(src).toContain('close-circle');
    expect(src).toContain("'defect.table.search.clear'");
    expect(src).toContain("'defect.table.search.placeholder'");
    expect(src).toContain('returnKeyType="search"');
    expect(src).toContain('maxLength={SEARCH_MAX_LENGTH}');
    expect(src).toMatch(/onSubmitEditing=\{\(\) => submitSearch\(input\)\}/);
    // Tombol hapus hanya saat ada teks dan field aktif.
    expect(src).toContain("{input !== '' && !disabled ? (");
  });

  it('sends the search after a 600 ms pause (Requirement 69.1)', () => {
    expect(src).toContain('export const SEARCH_DEBOUNCE_MS = 600;');
    expect(src).toMatch(/setTimeout\([\s\S]*SEARCH_DEBOUNCE_MS\)/);
    expect(src).toContain('clearTimeout(debounce.current)');
    expect(src).toContain('useEffect(() => clearDebounce, [])');
  });

  it('starts from value and calls onSearch only when the normalized term differs (Requirement 69.2)', () => {
    expect(src).toMatch(/export type DefectSearchFieldProps = \{[\s\S]*?\bvalue: string;[\s\S]*?\bonSearch: \(term: string\) => void;[\s\S]*?\bdisabled\?: boolean;[\s\S]*?\};/);
    expect(src).toContain('useState(value)');
    expect(src).toContain('normalizeSearchTerm(text)');
    expect(src).toContain('if (term !== value) onSearch(term);');
    expect(src).toContain('editable={!disabled}');
  });

  it('fills the row next to the Filter button and shows no popup (Requirement 69.3)', () => {
    expect(src).toContain("box: { flex: 1, justifyContent: 'center' }");
    expect(src).toContain('<View style={s.box}>');
    expect(src).not.toContain('Alert.alert');
  });
});

describe('DefectIssueTable without the search field', () => {
  const src = read('components/defect/DefectIssueTable.tsx');

  it('no longer renders or accepts the search input (Requirement 69.6, 69.11)', () => {
    for (const gone of ['onSearch', '<Input', 'SEARCH_DEBOUNCE_MS', 'searchBox', 'searchIcon', 'searchClear', 'search-outline']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    expect(src).not.toMatch(/\bsearchable\b/);
    expect(src).toContain('searching?: boolean;');
  });

  it('shows "no tickets match" only while a search is applied (Requirement 69.6)', () => {
    expect(src).toMatch(/searching \? t\('defect\.table\.search\.empty'\)/);
    expect(src).toContain("searching ? t('defect.table.search.empty') : (emptyText ?? t('defect.table.empty'))");
  });

  it('the result page uses the table without the search field (Requirement 69.12)', () => {
    const page = read('components/defect/DefectResultPage.tsx');
    expect(page).toContain('<DefectIssueTable');
    expect(page).not.toMatch(/\bsearching\b|\bsearchable\b|DefectSearchField|onSearch|searchTerm/);
  });
});

describe('search wiring in DefectTrackerScreen', () => {
  const src = read('screens/DefectTrackerScreen.tsx');

  it('combines the clause into the table loader JQL only, not the chart JQL', () => {
    expect(src).toContain('combineExtraJql(jql, await resolveClause())');
    expect(src).toContain('client.searchIssues(chartSearchInput(jql))');
    expect(src).toContain('buildSearchClause(term, usernames)');
    // loader baru per teks: halaman kembali ke 1 (pola yang ada)
    expect(src).toMatch(/\}, \[client, jql, searchTerm\]\);/);
  });

  it('looks up assignee names via searchUsers and ignores failures', () => {
    expect(src).toContain('client.searchUsers({ query: term })');
    expect(src).toMatch(/catch \{\s*usernames = \[\];/);
  });
});

describe('search locale keys', () => {
  it('has identical id and en keys with the required texts', () => {
    expect(DICT.id['defect.table.search.placeholder']).toBe('Cari judul, nomor tiket (BRIMO25-XXXX), atau assignee');
    expect(DICT.en['defect.table.search.placeholder']).toBe('Search title, ticket number (BRIMO25-XXXX), or assignee');
    expect(DICT.id['defect.table.search.empty']).toBe('Tidak ada tiket yang cocok.');
    expect(DICT.en['defect.table.search.empty']).toBe('No tickets match.');
    for (const k of ['defect.table.search.clear']) {
      expect(typeof DICT.id[k]).toBe('string');
      expect(typeof DICT.en[k]).toBe('string');
    }
  });
});
