// Phase 12 Enhancement 2 (task 67.8): Daftar_Saran key Jira Task di sheet filter Defect Tracker, pemeriksaan sumber.
// **Validates: Requirements 67.11, 67.12**
import * as fs from 'fs';
import * as path from 'path';
import locale from '../../../i18n/locales/defectFilterPanel';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const NEW_KEYS = ['defect.filter.taskKey.suggest', 'defect.filter.taskKey.suggest.a11y'] as const;

describe('TaskKeySuggestions (Daftar_Saran)', () => {
  const src = read('components/defect/TaskKeySuggestions.tsx');

  it('menampilkan paling banyak SUGGEST_LIMIT baris dan mengetuk baris memanggil onPick(key) (Requirement 67.11)', () => {
    expect(src).toContain("import { SUGGEST_LIMIT, type TaskKeySuggestion } from '../../utils/taskKeySuggest';");
    expect(src).toContain('items.slice(0, SUGGEST_LIMIT)');
    expect(src).toContain('onPress={() => onPick(item.key)}');
    expect(src).toContain('if (items.length === 0) return null;');
    expect(src).toContain("t('defect.filter.taskKey.suggest')");
    expect(src).toContain('{item.key}');
    expect(src).toContain('{item.title}');
  });

  it('baris: area sentuh 44, peran tombol, label aksesibilitas berisi key dan judul (Requirement 67.12)', () => {
    expect(src).toContain('minHeight: 44');
    expect(src).toContain('accessibilityRole="button"');
    expect(src).toContain(
      "accessibilityLabel={t('defect.filter.taskKey.suggest.a11y', { key: item.key, title: item.title })}",
    );
  });

  it('warna dari tema, tanpa state, tanpa hex, tanpa popup', () => {
    for (const color of ['c.line', 'c.surface', 'c.surface2']) expect([color, src.includes(color)]).toEqual([color, true]);
    expect(src).toContain('makeStyles(');
    expect(src).toContain('useTheme()');
    expect(src).not.toContain('useState');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toContain('Alert.alert');
  });
});

describe('kunci i18n saran key Jira Task', () => {
  it('kunci baru ada di id dan en dengan key yang sama', () => {
    expect(Object.keys(locale.id).sort()).toEqual(Object.keys(locale.en).sort());
    for (const k of NEW_KEYS) {
      expect([k, typeof (locale.id as Record<string, string>)[k]]).toEqual([k, 'string']);
      expect([k, typeof (locale.en as Record<string, string>)[k]]).toEqual([k, 'string']);
    }
  });

  it('label aksesibilitas memuat placeholder {key} dan {title} di id dan en', () => {
    for (const lang of ['id', 'en'] as const) {
      const text = (locale[lang] as Record<string, string>)['defect.filter.taskKey.suggest.a11y'];
      expect(text).toContain('{key}');
      expect(text).toContain('{title}');
    }
  });
});
