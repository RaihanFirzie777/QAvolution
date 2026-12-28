// Phase 12 Enhancement Filter (task 60.2): tes sumber kerangka sheet filter bersama (FilterSheetFrame).
// Asersi kerangka dan penutupan dipindah dari components/defect/__tests__/defectFilterSheet.test.ts.
// **Validates: Requirements 61.1, 61.2, 61.3, 61.4, 61.5, 61.6, 61.7, 61.8, 61.9**
import * as fs from 'fs';
import * as path from 'path';

const dir = path.resolve(__dirname, '..');
const frame = fs.readFileSync(path.join(dir, 'FilterSheetFrame.tsx'), 'utf8');
const defectSheet = fs.readFileSync(path.join(dir, 'defect', 'DefectFilterSheet.tsx'), 'utf8');

describe('FilterSheetFrame source', () => {
  it('menerima props visible, title, closeA11y, onClose, dan children (Requirement 61.1)', () => {
    expect(frame).toMatch(
      /export type FilterSheetFrameProps = \{\s*visible: boolean;\s*title: string;[\s\S]*?closeA11y: string;\s*onClose: \(\) => void;\s*children: React\.ReactNode;\s*\}/,
    );
  });

  it('Modal transparan edge-to-edge, back sistem lewat onRequestClose (Requirement 61.2)', () => {
    expect(frame).toMatch(/<Modal[\s\S]*?transparent[\s\S]*?statusBarTranslucent[\s\S]*?navigationBarTranslucent/);
    expect(frame).toContain('animationType="slide"');
    expect(frame).toContain('onRequestClose={rest.onClose}');
  });

  it('isi hanya dipasang saat terlihat, di dalam SafeAreaProvider (Requirement 61.3, 61.4)', () => {
    expect(frame).toContain('{visible ? (');
    expect(frame).toContain('<SafeAreaProvider>');
    expect(frame.indexOf('{visible ? (')).toBeLessThan(frame.indexOf('<SafeAreaProvider>'));
  });

  it('backdrop, handle, header, dan ScrollView berisi children (Requirement 61.5)', () => {
    expect(frame).toContain('rgba(0,0,0,0.4)');
    expect(frame).toContain('<Txt variant="title">{title}</Txt>');
    expect(frame).toContain('<Ionicons name="close"');
    expect(frame).toContain("closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }");
    expect(frame).toContain('<ScrollView');
    expect(frame).toContain('keyboardShouldPersistTaps="handled"');
    expect(frame).toMatch(/<ScrollView[\s\S]*?>\s*\{children\}\s*<\/ScrollView>/);
  });

  it('sheet menempel di bawah dengan tinggi maksimal 85% dan ruang bawah insets (Requirement 61.6)', () => {
    expect(frame).toContain("justifyContent: 'flex-end'");
    expect(frame).toContain('borderTopLeftRadius: radius.lg');
    expect(frame).toContain('backgroundColor: c.surface');
    expect(frame).toContain('export const SHEET_MAX_RATIO = 0.85;');
    expect(frame).toContain('maxHeight: windowHeight * SHEET_MAX_RATIO');
    expect(frame).toContain('paddingBottom: insets.bottom');
  });

  it('ditutup lewat backdrop, tombol tutup, dan back sistem (Requirement 61.7, 61.8)', () => {
    expect(frame.match(/onPress=\{onClose\}/g)?.length).toBe(2); // backdrop dan tombol X
    expect(frame.match(/accessibilityLabel=\{closeA11y\}/g)?.length).toBe(2);
    expect(frame).toContain('useBackClosable(true, onBack)');
    expect(frame).toContain('<BackGuard onBack={onClose} />');
  });

  it('warna selain backdrop berasal dari useTheme, tanpa Alert.alert', () => {
    expect(frame).toContain('useTheme()');
    const literals = frame.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? [];
    expect(literals).toEqual(['rgba(0,0,0,0.4)']);
    expect(frame).not.toContain('Alert.alert');
  });

  it('sheet filter Defect memakai FilterSheetFrame (Requirement 61.9)', () => {
    expect(defectSheet).toContain('<FilterSheetFrame');
  });
});
