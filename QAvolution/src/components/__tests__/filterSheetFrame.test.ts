// Phase 12 Enhancement Filter (task 60.2): tes sumber kerangka sheet filter bersama (FilterSheetFrame).
// Asersi kerangka dan penutupan dipindah dari components/defect/__tests__/defectFilterSheet.test.ts.
// **Validates: Requirements 61.1, 61.2, 61.3, 61.4, 61.5, 61.6, 61.7, 61.8, 61.9**
import * as fs from 'fs';
import * as path from 'path';

const dir = path.resolve(__dirname, '..');
const frame = fs.readFileSync(path.join(dir, 'FilterSheetFrame.tsx'), 'utf8');
const defectSheet = fs.readFileSync(path.join(dir, 'defect', 'DefectFilterSheet.tsx'), 'utf8');

describe('FilterSheetFrame source', () => {
  it('menerima props visible, title, closeA11y, onClose, children, serta headerRight dan hideClose opsional (Requirement 61.1, 88.4)', () => {
    expect(frame).toMatch(
      /export type FilterSheetFrameProps = \{\s*visible: boolean;\s*title: string;[\s\S]*?closeA11y: string;\s*onClose: \(\) => void;\s*children: React\.ReactNode;[\s\S]*?headerRight\?: React\.ReactNode;[\s\S]*?hideClose\?: boolean;\s*\}/,
    );
  });

  it('Modal transparan edge-to-edge tanpa animasi bawaan, back sistem lewat onRequestClose (Requirement 61.2, 88.1)', () => {
    expect(frame).toMatch(/<Modal[\s\S]*?transparent[\s\S]*?statusBarTranslucent[\s\S]*?navigationBarTranslucent/);
    expect(frame).toContain('animationType="none"');
    expect(frame).not.toContain('animationType="slide"');
    expect(frame).toContain('onRequestClose={rest.onClose}');
  });

  it('isi hanya dipasang selama mounted (terlihat atau animasi tutup), di dalam SafeAreaProvider (Requirement 61.3, 61.4, 88.2)', () => {
    expect(frame).toContain('const { mounted, progress } = useSheetAnimation(visible);');
    expect(frame).toContain('visible={mounted}');
    expect(frame).toContain('{mounted ? (');
    expect(frame).toContain('<SafeAreaProvider>');
    expect(frame.indexOf('{mounted ? (')).toBeLessThan(frame.indexOf('<SafeAreaProvider>'));
  });

  it('backdrop fade (opacity) dan sheet naik (translateY) (Requirement 88.1)', () => {
    expect(frame).toContain('<Animated.View style={[s.backdrop, { opacity: progress }]}>');
    expect(frame).toContain("progress.interpolate({ inputRange: [0, 1], outputRange: [windowHeight, 0] })");
    expect(frame).toContain('transform: [{ translateY }]');
  });

  it('headerRight tampil di kanan judul; hideClose menyembunyikan tombol tutup', () => {
    expect(frame).toContain('{headerRight ? <View style={hideClose ? s.headerRight : null}>{headerRight}</View> : null}');
    expect(frame).toMatch(/\{hideClose \? null : \(\s*<Pressable/);
  });

  it('backdrop, handle, header, dan ScrollView berisi children (Requirement 61.5)', () => {
    expect(frame).toContain('rgba(0,0,0,0.4)');
    // Phase 13 Part 2: judul boleh menyusut agar headerRight (chip key) tetap muat.
    expect(frame).toContain('<Txt variant="title" style={{ flexShrink: 1 }}>{title}</Txt>');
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
    // Phase 13 Part 2: entri back aktif hanya selama terlihat (bukan selama animasi tutup).
    expect(frame).toContain('useBackClosable(active, onBack)');
    expect(frame).toContain('<BackGuard active={visible} onBack={onClose} />');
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

describe('useSheetAnimation (Requirement 88.1 sampai 88.3)', () => {
  const hook = fs.readFileSync(path.join(dir, 'useSheetAnimation.ts'), 'utf8');
  it('Animated.timing dengan native driver, durasi 0 saat Reduce Motion, lepas setelah animasi tutup', () => {
    expect(hook).toContain('useNativeDriver: true');
    expect(hook).toContain('AccessibilityInfo.isReduceMotionEnabled()');
    expect(hook).toContain('duration: reduce ? 0 : visible ? SHEET_OPEN_MS : SHEET_CLOSE_MS');
    expect(hook).toMatch(/anim\.start\(\(\{ finished \}\) => \{\s*if \(finished && !visible\) setMounted\(false\);/);
    expect(hook).toMatch(/if \(visible\) setMounted\(true\);/);
  });

  it('SyncConflictSheet memakai animasi yang sama', () => {
    const sync = fs.readFileSync(path.join(dir, 'SyncConflictSheet.tsx'), 'utf8');
    expect(sync).toContain('useSheetAnimation(visible)');
    expect(sync).toContain('animationType="none"');
    expect(sync).not.toContain('animationType="slide"');
    expect(sync).toContain('{ opacity: progress }');
  });
});
