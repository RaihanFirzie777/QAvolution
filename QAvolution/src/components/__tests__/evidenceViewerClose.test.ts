// Task 143.1: Requirement 106.1 - 106.7 (EvidenceViewer: gambar di tengah, ikon X di pojok kanan atas).
// Tes berbasis teks sumber, tanpa react-native-testing-library.
// Validates: Requirements 106.1, 106.2, 106.3, 106.4, 106.5, 106.6, 106.7
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..');
const viewer = fs.readFileSync(path.join(SRC, 'components/EvidenceViewer.tsx'), 'utf8');

describe('EvidenceViewer: ikon X menggantikan tombol Close bawah', () => {
  it('tidak lagi memuat kunci common.close', () => {
    expect(viewer).not.toMatch(/common\.close/);
  });

  it('memuat ikon close dengan label aksesibilitas cmp.viewer.close dan peran button', () => {
    expect(viewer).toMatch(/name="close"/);
    expect(viewer).toMatch(/accessibilityLabel=\{t\('cmp\.viewer\.close'\)\}/);
    expect(viewer).toMatch(/accessibilityRole="button"/);
  });

  it('memakai useSafeAreaInsets dan memanggil onClose dari ikon', () => {
    expect(viewer).toMatch(/useSafeAreaInsets\(\)/);
    expect(viewer).toMatch(/onPress=\{onClose\}/);
  });

  it('gambar tetap resizeMode contain', () => {
    expect(viewer).toMatch(/resizeMode="contain"/);
  });

  it('kunci cmp.viewer.close ada di id dan en dengan nilai benar', () => {
    expect(DICT.id['cmp.viewer.close']).toBe('Tutup');
    expect(DICT.en['cmp.viewer.close']).toBe('Close');
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});

// Task 144.1: Requirement 107.1 - 107.7 (viewer hanya untuk gambar, tanpa info perangkat dan tanpa video).
describe('EvidenceViewer: hanya gambar', () => {
  it('tidak memuat info perangkat', () => {
    expect(viewer).not.toMatch(/formatDeviceInfo/);
    expect(viewer).not.toMatch(/cmp\.viewer\.deviceInfo/);
  });

  it('tidak memuat pemutar video, galat video, atau tombol buka di aplikasi lain', () => {
    expect(viewer).not.toMatch(/expo-video/);
    expect(viewer).not.toMatch(/VideoView|useVideoPlayer|VideoBody/);
    expect(viewer).not.toMatch(/cmp\.viewer\.(videoError|openOther)/);
  });

  it('modal tanpa animasi fade', () => {
    expect(viewer).not.toMatch(/animationType="fade"/);
    expect(viewer).toMatch(/animationType="none"/);
  });

  it('pesan gambar hilang tetap ada dan dipakai untuk item non-gambar', () => {
    expect(viewer).toMatch(/cmp\.ev\.missing/);
    expect(viewer).toMatch(/onRequestClose=\{onClose\}/);
  });
});

// Task 145.1: Requirement 106.7 - 106.9 (modal menutup seluruh layar, gambar tepat di tengah, X di ujung kanan atas).
describe('EvidenceViewer: layar penuh dan gambar di tengah', () => {
  it('Modal transparan dengan status bar dan bar navigasi translucent', () => {
    expect(viewer).toMatch(/<Modal[^>]*statusBarTranslucent/);
    expect(viewer).toMatch(/<Modal[^>]*navigationBarTranslucent/);
    expect(viewer).toMatch(/<Modal[^>]*transparent/);
  });

  it('backdrop mengisi seluruh layar', () => {
    expect(viewer).toMatch(/backdrop:\s*\{\s*\.\.\.StyleSheet\.absoluteFill\b/);
  });

  it('padding vertikal simetris, bukan nilai atas dan bawah yang berbeda', () => {
    expect(viewer).not.toMatch(/insets\.top\s*\+\s*64/);
    expect(viewer).not.toMatch(/insets\.bottom\s*\+\s*24/);
    expect(viewer).toMatch(/paddingVertical:\s*verticalPad/);
    expect(viewer).toMatch(/Math\.max\(topInset,\s*insets\.bottom\)\s*\+\s*56/);
  });

  it('cadangan tinggi status bar Android untuk inset atas', () => {
    expect(viewer).toMatch(/StatusBar\.currentHeight/);
  });

  it('ikon X absolut di kanan atas, 44x44', () => {
    expect(viewer).toMatch(/position:\s*'absolute'/);
    expect(viewer).toMatch(/right:\s*12/);
    expect(viewer).toMatch(/width:\s*44/);
    expect(viewer).toMatch(/height:\s*44/);
    expect(viewer).toMatch(/top:\s*topInset\s*\+\s*8/);
  });
});
