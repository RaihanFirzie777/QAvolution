// Phase 10 Part 3 revisi, task 11.1: tes sumber ringan untuk DefectInfoStep (pola tes komponen yang ada).
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import info from '../../../i18n/locales/defectWizardInfo';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/DefectInfoStep.tsx'), 'utf8');

describe('DefectInfoStep', () => {
  it('every defect.* key literal used exists in id and en', () => {
    const used = new Set([...src.matchAll(/'(defect\.[A-Za-z0-9_.-]+)'/g)].map((m) => m[1]));
    // Kunci yang dibentuk dinamis: kartu sumber, galat decideSitLookup, dan pesan impor.
    for (const s of ['manual', 'csv', 'link']) {
      used.add(`defect.wiz.info.source.${s}`);
      used.add(`defect.wiz.info.source.${s}.desc`);
    }
    for (const k of ['defect.sit.notFound', 'defect.error.pat', 'defect.error.network', 'defect.error.parent']) used.add(k);
    for (const k of ['defect.import.missingDescriptions', 'defect.import.badDetected', 'defect.import.badClosed']) used.add(k);
    expect(used.size).toBeGreaterThan(20);
    for (const k of used) {
      expect([k, DICT.id[k]]).toEqual([k, expect.any(String)]);
      expect([k, DICT.en[k]]).toEqual([k, expect.any(String)]);
    }
  });

  it('info locale has identical id and en keys under the defect.wiz.info. prefix', () => {
    expect(Object.keys(info.id).sort()).toEqual(Object.keys(info.en).sort());
    for (const k of Object.keys(info.id)) expect(k.startsWith('defect.wiz.info.')).toBe(true);
  });

  it('validates SIT, reads the source with the pure rules, and hands the group to the wizard', () => {
    expect(src).toMatch(/canContinueInfo\(\{ title, sitInput, source, sourceReady \}\)/);
    expect(src).toMatch(/getIssue\(key\)/);
    expect(src).toMatch(/decideSitLookup\(result, key\)/);
    // Logika baca sumber dipakai bersama dengan DefectGenerateStep (services/defectSourceReader).
    expect(src).toMatch(/pickCsvFile\(csvPort \?\? expoCsvPickerPort\)/);
    expect(src).toMatch(/fetchLinkText\(link, spreadsheetFetch\)/);
    expect(src).toMatch(/readImportedDefects\(text\)/);
    expect(src).not.toMatch(/parseCsv\(|mapDefectRows\(|pickCsvText\(|fetchSpreadsheetCsv\(/);
    const reader = fs.readFileSync(path.join(SRC, 'services/defectSourceReader.ts'), 'utf8');
    expect(reader).toMatch(/pickCsvText\(port\)/);
    expect(reader).toMatch(/fetchSpreadsheetCsv\(parsed\.link, fetchImpl\)/);
    expect(reader).toMatch(/parseCsv\(text, detectDelimiter\(text\)\)/);
    expect(reader).toMatch(/mapDefectRows\(parsed\.rows, \{ keepInvalidDates: true \}\)/);
    // Req 4.3 dan 4.5: baris bertanggal tidak valid tidak dihitung dilewati.
    expect(src).toMatch(/skipped: read\.skipped,/);
    expect(src).not.toMatch(/rowErrors\.length/);
    expect(src).toMatch(/importToDefects\(read\.drafts, today, now\)/);
    expect(src).toMatch(/addBlankDefect\(group, today, now\)/);
    expect(src).toMatch(/newGroup\(\{/);
    expect(src).toMatch(/nextId\('DG'/);
    expect(src).toMatch(/onCreate\(group, \{ skipped, duplicates \}\)/);
    expect(src).toMatch(/maxLength=\{DEFECT_TITLE_MAX\}/);
    expect(src).not.toMatch(/useStore|saveDefectGroup\(/);
  });
});
