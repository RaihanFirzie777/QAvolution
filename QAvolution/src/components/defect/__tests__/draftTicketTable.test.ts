// Phase 10 (task 35.2): pemeriksaan sumber ringan DraftTicketTable.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const src = read('components/defect/DraftTicketTable.tsx');
const keysOf = (text: string) => [...text.matchAll(/t\('([^']+)'/g)].map((m) => m[1]);

describe('DraftTicketTable', () => {
  it('has every t() key in id and en', () => {
    const keys = [...keysOf(src), ...keysOf(read('utils/draftTable.ts')), ...[...read('utils/draftTable.ts').matchAll(/labelKey: '([^']+)'/g)].map((m) => m[1])];
    expect(keys.length).toBeGreaterThan(5);
    for (const k of keys) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.id['defect.draft.table.title']).toBe('Draft Tiket');
    expect(DICT.en['defect.draft.table.title']).toBe('Draft Tickets');
  });

  it('pages with draftPage, SelectField with PAGE_SIZES and the shared row menu', () => {
    expect(src).toMatch(/draftPage\(drafts, pageNo, pageSize\)/);
    expect(src).toMatch(/visiblePages\(/);
    expect(src).toMatch(/<SelectField/);
    expect(src).toMatch(/PAGE_SIZES\.map/);
    expect(src).toMatch(/DRAFT_TABLE_PAGE_SIZE = 10/);
    expect(src).toMatch(/TicketRowMenuButton/);
    expect(src).toMatch(/ROW_HEIGHT/);
    expect(src).toMatch(/HEADER_HEIGHT/);
    expect(src).toMatch(/ACTION_COLUMN_WIDTH/);
    expect(src).toContain("'defect.draft.table.empty'");
    expect(src).toContain("'defect.table.showing'");
  });

  it('keeps the action column outside the single horizontal ScrollView', () => {
    expect(src.match(/ScrollView horizontal/g)).toHaveLength(1);
    expect(src.indexOf('</ScrollView>')).toBeLessThan(src.indexOf('<TicketRowMenuButton'));
  });

  it('shows the title as one truncated plain line, with no Jira, links, or Alert', () => {
    const titleCase = src.slice(src.indexOf("case 'title':"), src.indexOf("case 'priority':"));
    expect(titleCase).toMatch(/numberOfLines=\{1\}/);
    expect(titleCase).not.toMatch(/Pressable|onPress|Linking/);
    expect(src).not.toMatch(/Linking|Alert|jiraBrowseUrl|jiraClient|\.key\b/);
  });
});
