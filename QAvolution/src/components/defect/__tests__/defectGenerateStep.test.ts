// Phase 10 (task 36.1, Requirement 38.2, 38.3, 38.5, 38.7): tes sumber ringan untuk DefectGenerateStep
// (pola tes komponen yang ada). Pemetaan murni diuji di utils/__tests__/ticketDraftImport.test.ts.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import draftLocale from '../../../i18n/locales/defectDraft';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const src = read('components/defect/DefectGenerateStep.tsx');
const reader = read('services/defectSourceReader.ts');

describe('DefectGenerateStep', () => {
  it('every defect.* key literal used exists in id and en', () => {
    const used = new Set([...src.matchAll(/'(defect\.[A-Za-z0-9_.-]+)'/g)].map((m) => m[1]));
    // Kunci dinamis: kartu sumber, galat decideSitLookup, dan pesan impor.
    for (const s of ['csv', 'link']) {
      used.add(`defect.draft.generate.source.${s}`);
      used.add(`defect.draft.generate.source.${s}.desc`);
    }
    for (const k of ['defect.sit.notFound', 'defect.error.pat', 'defect.error.network', 'defect.error.parent']) used.add(k);
    for (const k of ['defect.import.missingDescriptions', 'defect.import.badDetected']) used.add(k);
    expect(used.size).toBeGreaterThan(15);
    for (const k of used) {
      expect([k, DICT.id[k]]).toEqual([k, expect.any(String)]);
      expect([k, DICT.en[k]]).toEqual([k, expect.any(String)]);
    }
  });

  it('new generate keys have the same id and en keys and placeholders, and no word SIT', () => {
    const idKeys = Object.keys(draftLocale.id).sort();
    expect(idKeys).toEqual(Object.keys(draftLocale.en).sort());
    const ids = draftLocale.id as Record<string, string>;
    const ens = draftLocale.en as Record<string, string>;
    for (const k of idKeys.filter((x) => x.startsWith('defect.draft.generate.'))) {
      expect(ids[k]).not.toMatch(/\bSIT\b/i);
      expect(ens[k]).not.toMatch(/\bSIT\b/i);
      expect([...ids[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()).toEqual(
        [...ens[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(),
      );
    }
    expect(ens['defect.draft.generate.import']).toBe('Import');
    expect(ids['defect.draft.generate.source.csv']).toBe('File CSV');
    expect(ids['defect.draft.generate.source.link']).toBe('Link Spreadsheet Google');
  });

  it('reads the source with the shared reader and the pure rules, with no duplicate parsing logic', () => {
    expect(src).toMatch(/pickCsvFile\(csvPort \?\? expoCsvPickerPort\)/);
    expect(src).toMatch(/fetchLinkText\(link, spreadsheetFetch\)/);
    expect(src).toMatch(/readImportedDefects\(text\)/);
    expect(src).toMatch(/importedToDrafts\(read\.drafts, \{ priorityNames, idFactory: newDraftId \}\)/);
    expect(src).toMatch(/decideSitLookup\(await jira\.getIssue\(key\), key\)/);
    expect(src).not.toMatch(/parseCsv\(|mapDefectRows\(/);
    expect(reader).toMatch(/pickCsvText\(port\)/);
    expect(reader).toMatch(/fetchSpreadsheetCsv\(parsed\.link, fetchImpl\)/);
    expect(reader).toMatch(/parseSpreadsheetLink\(link\)/);
    expect(reader).toMatch(/parseCsv\(text, detectDelimiter\(text\)\)/);
    expect(reader).toMatch(/mapDefectRows\(parsed\.rows, \{ keepInvalidDates: true \}\)/);
    expect(src).not.toMatch(/useStore|saveDefectGroup\(/);
  });

  it('Import stays disabled until the Jira Task Link and the source are complete (Req 38.2)', () => {
    expect(src).toMatch(/const sourceReady = source === 'csv' \? csvFile !== null : source === 'link' \? link\.trim\(\) !== '' : false/);
    expect(src).toMatch(/const taskReady = parseJiraIssueKey\(taskInput\) !== null/);
    expect(src).toMatch(/const canImport = !busy && !waitingConfig && taskReady && source !== null && sourceReady/);
    expect(src).toMatch(/disabled=\{!canImport\}/);
    // Sumber bawaan belum terpilih.
    expect(src).toMatch(/useState<GenerateSource \| null>\(null\)/);
    expect(src).toMatch(/accessibilityRole="radio"/);
  });

  it('shows errors on the page and calls onImported only with at least one draft (Req 38.3, 38.5)', () => {
    const imp = src.slice(src.indexOf('const handleImport'), src.indexOf('const sourceCard'));
    expect(imp).toMatch(/fail\(setTaskError, t\(decision\.errorKey\)\)/);
    expect(imp).toMatch(/fail\(setSourceError, fetched\.message\)/);
    expect(imp).toMatch(/fail\(setSourceError, read\.message\)/);
    expect(imp).toMatch(/if \(drafts\.length === 0\) \{\s*fail\(setSourceError, t\('defect\.draft\.generate\.noDrafts'\)\);\s*return;/);
    expect(imp.match(/onImported\(/g)?.length).toBe(1);
    const call = imp.indexOf('onImported(');
    expect(call).toBeGreaterThan(imp.indexOf('drafts.length === 0'));
    expect(imp).toMatch(/onImported\(\{ key: decision\.key, title: decision\.title, input: taskInput \}, drafts, read\.skipped\)/);
    expect(src).toMatch(/\{sourceError !== null \? <Notice/);
  });

  it('locks controls and reports busy while picking or importing (Req 38.7)', () => {
    expect(src).toMatch(/onBusyChange\?\.\(busy\)/);
    expect(src).toMatch(/busyRef\.current/);
    expect(src).toMatch(/editable=\{!busy\}/);
    expect(src).toMatch(/disabled=\{busy\}/);
    expect(src).toMatch(/loading=\{busyAction === 'import'\}/);
    expect(src).toMatch(/variant="secondary" disabled=\{busy\} onPress=\{onCancel\}/);
  });
});
