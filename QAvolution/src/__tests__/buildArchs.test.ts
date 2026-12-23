/* eslint-disable @typescript-eslint/no-require-imports */
// Pengecilan APK: plugin withBuildArchs membatasi ABI native, dan paket tanpa pemakai sudah dibuang.
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '..', '..');
const buildArchs = require('../../plugins/withBuildArchs');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')) as {
  expo: { plugins: unknown[]; web?: unknown };
};
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
};

const GRADLE_PROPS = [
  { type: 'comment', value: ' Use this property to specify which architecture you want to build.' },
  { type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a,x86,x86_64' },
  { type: 'property', key: 'newArchEnabled', value: 'true' },
];

describe('withBuildArchs', () => {
  it('bawaan hanya ABI HP: armeabi-v7a dan arm64-v8a', () => {
    expect(buildArchs.resolveArchs(undefined)).toEqual(['armeabi-v7a', 'arm64-v8a']);
  });

  it('opsi archs dipakai, nilai tidak dikenal dan duplikat dibuang, kosong kembali ke bawaan', () => {
    expect(buildArchs.resolveArchs({ archs: ['arm64-v8a', 'arm64-v8a', 'mips'] })).toEqual(['arm64-v8a']);
    expect(buildArchs.resolveArchs({ archs: [] })).toEqual(['armeabi-v7a', 'arm64-v8a']);
  });

  it('mengganti entri reactNativeArchitectures tanpa mengubah entri lain', () => {
    const out = buildArchs.setArchitectures(GRADLE_PROPS, ['armeabi-v7a', 'arm64-v8a']);
    expect(out).toHaveLength(GRADLE_PROPS.length);
    expect(out[1]).toEqual({ type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a' });
    expect(out[0]).toBe(GRADLE_PROPS[0]);
    expect(out[2]).toBe(GRADLE_PROPS[2]);
    expect(GRADLE_PROPS[1].value).toBe('armeabi-v7a,arm64-v8a,x86,x86_64');
  });

  it('menambah entri bila belum ada, dan idempoten', () => {
    const added = buildArchs.setArchitectures([], ['arm64-v8a']);
    expect(added).toEqual([{ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' }]);
    expect(buildArchs.setArchitectures(added, ['arm64-v8a'])).toEqual(added);
  });

  it('terdaftar di app.json', () => {
    expect(appJson.expo.plugins).toContain('./plugins/withBuildArchs');
  });
});

describe('paket dan konfigurasi tanpa pemakai', () => {
  it('expo-video, expo-linear-gradient, dan react-native-view-shot tidak lagi menjadi dependensi', () => {
    for (const name of ['expo-video', 'expo-linear-gradient', 'react-native-view-shot']) {
      expect(pkg.dependencies[name]).toBeUndefined();
    }
    expect(appJson.expo.plugins).not.toContain('expo-video');
  });

  it('konfigurasi web dan favicon sudah dihapus', () => {
    expect(appJson.expo.web).toBeUndefined();
    expect(fs.existsSync(path.join(root, 'assets', 'favicon.png'))).toBe(false);
  });
});
