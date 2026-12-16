// Task 30.1: CopyLinkButton menjadi komponen bersama (Requirement 30.4); tampilannya tidak berubah.
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('CopyLinkButton bersama', () => {
  const button = read('components/CopyLinkButton.tsx');

  it('tampilan: 44x44, ikon copy-outline 22, ink2, surface2 saat ditekan, role button', () => {
    expect(button).toMatch(/width: 44,\s*height: 44/);
    expect(button).toMatch(/name="copy-outline" size=\{22\} color=\{c\.ink2\}/);
    expect(button).toMatch(/pressed \? c\.surface2 : 'transparent'/);
    expect(button).toMatch(/accessibilityRole="button"/);
    expect(button).toMatch(/accessibilityLabel=\{label\}/);
  });

  it('layar Continue testing mengimpor komponen bersama, tanpa definisi privat', () => {
    const run = read('screens/scenario/ScenarioRunScreen.tsx');
    expect(run).toMatch(/import CopyLinkButton from '\.\.\/\.\.\/components\/CopyLinkButton'/);
    expect(run).not.toMatch(/function CopyLinkButton/);
    expect(run).not.toMatch(/Pressable|Ionicons|useTheme/);
  });

  it('halaman draft dan hasil modal tiket memakai komponen yang sama', () => {
    for (const f of ['DefectDraftPage.tsx', 'DefectResultPage.tsx']) {
      expect(read(`components/defect/${f}`)).toMatch(/import CopyLinkButton from '\.\.\/CopyLinkButton'/);
    }
  });
});
