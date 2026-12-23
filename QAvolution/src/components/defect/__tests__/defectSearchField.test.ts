// Task 47.2: field pencarian tabel tiket, pemeriksaan sumber. **Validates: Requirements 47.1, 47.2, 47.3, 47.4, 47.5, 47.6**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('search field in DefectIssueTable', () => {
  const src = read('components/defect/DefectIssueTable.tsx');

  it('sits between the title and the table body, behind the searchable prop', () => {
    const title = src.indexOf("<Txt variant=\"title\">");
    const field = src.indexOf('{searchable ? (');
    const body = src.indexOf('{body}', field);
    expect(title).toBeGreaterThan(-1);
    expect(field).toBeGreaterThan(title);
    expect(body).toBeGreaterThan(field);
  });

  it('has search icon, clear button, search keyboard key, and 100 character limit', () => {
    expect(src).toContain('search-outline');
    expect(src).toContain("'defect.table.search.clear'");
    expect(src).toContain("'defect.table.search.placeholder'");
    expect(src).toContain('returnKeyType="search"');
    expect(src).toContain('maxLength={SEARCH_MAX_LENGTH}');
    expect(src).toMatch(/onSubmitEditing=\{\(\) => submitSearch\(input\)\}/);
  });

  it('sends the search after a 600 ms pause', () => {
    expect(src).toContain('SEARCH_DEBOUNCE_MS = 600');
    expect(src).toMatch(/setTimeout\([\s\S]*SEARCH_DEBOUNCE_MS\)/);
    expect(src).toContain('clearTimeout(debounce.current)');
  });

  it('shows "no tickets match" only while a search is applied', () => {
    expect(src).toMatch(/searching \? t\('defect\.table\.search\.empty'\)/);
  });

  it('is enabled by DefectTrackerScreen only, not by the result page', () => {
    expect(read('screens/DefectTrackerScreen.tsx')).toMatch(/<DefectIssueTable[\s\S]*?\bsearchable\b[\s\S]*?\/>/);
    expect(read('components/defect/DefectResultPage.tsx')).not.toMatch(/searchable|onSearch|searchTerm/);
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
