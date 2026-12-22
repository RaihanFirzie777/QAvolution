// Phase 10 (task 35.2): pemeriksaan sumber ringan DraftTicketViewModal.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const src = read('components/defect/DraftTicketViewModal.tsx');

describe('DraftTicketViewModal', () => {
  it('has every t() key in id and en', () => {
    const keys = [...src.matchAll(/t\('([^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(8);
    for (const k of keys) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.id['defect.draft.view.title']).toBe('Detail Draft');
  });

  it('is read-only, previews local attachments, and closes with back', () => {
    expect(src).not.toMatch(/<Input|TextInput|onChangeText|Linking|jiraBrowseUrl|jiraClient/);
    expect(src).toMatch(/<Image\s/);
    expect(src).toMatch(/source=\{\{ uri: a\.uri \}\}/);
    expect(src).toMatch(/useBackClosable\(true, onBack\)/);
    expect(src).toMatch(/onRequestClose=\{onClose\}/);
    expect(src).toContain("'defect.draft.view.close'");
    expect(src).toContain("'defect.draft.view.sourceId'");
    expect(src).toContain("'defect.draft.view.note'");
  });
});
