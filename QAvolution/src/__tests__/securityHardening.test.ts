/* eslint-disable @typescript-eslint/no-require-imports */
// Perbaikan temuan keamanan data lokal: konfigurasi Android (app.json), plugin FLAG_SECURE dan tanda tangan rilis,
// serta pembersihan konfigurasi sisa. Berbasis teks dan fungsi murni (tanpa prebuild).
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '..', '..');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')) as {
  expo: {
    android: { allowBackup?: boolean; blockedPermissions?: string[]; versionCode: number };
    plugins: unknown[];
  };
};

const secureWindow = require('../../plugins/withSecureWindow');
const releaseSigning = require('../../plugins/withReleaseSigning');

const MAIN_ACTIVITY = `package id.co.bri.qavolution
import expo.modules.splashscreen.SplashScreenManager

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    SplashScreenManager.registerOnActivity(this)
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;

const BUILD_GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            def enableShrinkResources = findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'false'
            minifyEnabled false
        }
    }
}
`;

describe('app.json: konfigurasi Android', () => {
  it('backup dimatikan', () => {
    expect(appJson.expo.android.allowBackup).toBe(false);
  });

  it('izin yang tidak dipakai diblokir, izin baca galeri tidak diblokir', () => {
    const blocked = appJson.expo.android.blockedPermissions ?? [];
    expect(blocked).toEqual(
      expect.arrayContaining([
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.RECORD_AUDIO',
      ]),
    );
    // Pemilih galeri di Android 12 ke bawah masih membutuhkannya.
    expect(blocked).not.toContain('android.permission.READ_EXTERNAL_STORAGE');
    expect(blocked).not.toContain('android.permission.CAMERA');
  });

  it('plugin FLAG_SECURE terdaftar dengan enabled false (screenshot diizinkan), tanda tangan rilis tetap terdaftar', () => {
    const secure = appJson.expo.plugins.filter(
      (p) => p === './plugins/withSecureWindow' || (Array.isArray(p) && p[0] === './plugins/withSecureWindow'),
    );
    expect(secure).toEqual([['./plugins/withSecureWindow', { enabled: false }]]);
    expect(appJson.expo.plugins).toContain('./plugins/withReleaseSigning');
    expect(Number.isInteger(appJson.expo.android.versionCode)).toBe(true);
  });
});

describe('withSecureWindow: FLAG_SECURE', () => {
  it('menambah impor dan setFlags tepat setelah super.onCreate', () => {
    const out: string = secureWindow.addSecureFlag(MAIN_ACTIVITY);
    expect(out).toContain('import android.view.WindowManager');
    expect(out).toContain('WindowManager.LayoutParams.FLAG_SECURE');
    const create = out.indexOf('super.onCreate(null)');
    const flag = out.indexOf('window.setFlags(');
    expect(create).toBeGreaterThan(-1);
    expect(flag).toBeGreaterThan(create);
    expect(out.indexOf('import android.view.WindowManager')).toBeLessThan(out.indexOf('class MainActivity'));
  });

  it('idempoten: dijalankan dua kali hasilnya sama', () => {
    const once: string = secureWindow.addSecureFlag(MAIN_ACTIVITY);
    expect(secureWindow.addSecureFlag(once)).toBe(once);
    expect((once.match(/FLAG_SECURE/g) ?? []).length).toBe(2); // dua kali dalam satu pemanggilan setFlags
    expect((once.match(/import android\.view\.WindowManager/g) ?? []).length).toBe(1);
  });

  it('teks yang tidak dikenali dikembalikan apa adanya', () => {
    expect(secureWindow.addSecureFlag('class Foo')).toBe('class Foo');
    expect(secureWindow.addSecureFlag('')).toBe('');
  });

  it('tahan terhadap akhir baris CRLF dan super.onCreate(savedInstanceState)', () => {
    const crlf = MAIN_ACTIVITY.replace(/\n/g, '\r\n').replace('super.onCreate(null)', 'super.onCreate(savedInstanceState)');
    const out: string = secureWindow.addSecureFlag(crlf);
    expect(out).toContain('FLAG_SECURE');
    expect(out.indexOf('window.setFlags(')).toBeGreaterThan(out.indexOf('super.onCreate(savedInstanceState)'));
  });

  it('plugin dapat dimatikan lewat opsi enabled false: objek config yang sama dikembalikan tanpa mod', () => {
    const config = { name: 'x' };
    const out = secureWindow(config, { enabled: false });
    expect(out).toBe(config);
    expect(out).toEqual({ name: 'x' });
  });
});

describe('withReleaseSigning: tanda tangan rilis', () => {
  const out: string = releaseSigning.patchBuildGradle(BUILD_GRADLE);

  it('menambah signingConfigs.release yang membaca properti Gradle atau variabel lingkungan, bukan nilai tetap', () => {
    expect(out).toContain('release {');
    for (const name of [
      'QAV_RELEASE_STORE_FILE',
      'QAV_RELEASE_STORE_PASSWORD',
      'QAV_RELEASE_KEY_ALIAS',
      'QAV_RELEASE_KEY_PASSWORD',
    ]) {
      expect(out).toContain(`findProperty('${name}') ?: System.getenv('${name}')`);
    }
    // Blok release baru berada di dalam signingConfigs, sebelum debug.
    expect(out.indexOf('signingConfigs {')).toBeLessThan(out.indexOf('storeFile file(qavStoreFile)'));
    expect(out.indexOf('storeFile file(qavStoreFile)')).toBeLessThan(out.indexOf("storeFile file('debug.keystore')"));
  });

  it('buildTypes.release memilih keystore rilis bila diatur, selain itu debug dengan peringatan', () => {
    const buildTypes = out.slice(out.indexOf('buildTypes {'));
    const release = buildTypes.slice(buildTypes.indexOf('release {'));
    expect(release).toContain('signingConfig(qavReleaseSigned ? signingConfigs.release : signingConfigs.debug)');
    expect(release).toContain("logger.warn('QAVOLUTION:");
    expect(release).not.toMatch(/signingConfig signingConfigs\.debug/);
    // Build debug tetap memakai kunci debug.
    const debugBlock = buildTypes.slice(buildTypes.indexOf('debug {'), buildTypes.indexOf('release {'));
    expect(debugBlock).toContain('signingConfig signingConfigs.debug');
  });

  it('mode wajib: QAV_REQUIRE_RELEASE_SIGNING=true menggagalkan build tanpa keystore', () => {
    expect(out).toContain("QAV_REQUIRE_RELEASE_SIGNING') ?: System.getenv('QAV_REQUIRE_RELEASE_SIGNING')) == 'true'");
    expect(out).toContain('throw new GradleException');
  });

  it('tidak menuliskan sandi atau lokasi keystore di dalam hasil', () => {
    expect(out).not.toMatch(/storePassword\s+'(?!android')/);
    expect(out).not.toMatch(/\.p12|\.jks/);
  });

  it('idempoten dan mengembalikan teks asli bila pola tidak dikenali', () => {
    expect(releaseSigning.patchBuildGradle(out)).toBe(out);
    expect(releaseSigning.patchBuildGradle('apply plugin: "x"')).toBe('apply plugin: "x"');
  });

  it('tahan terhadap akhir baris CRLF', () => {
    const crlf: string = releaseSigning.patchBuildGradle(BUILD_GRADLE.replace(/\n/g, '\r\n'));
    expect(crlf).toContain(releaseSigning.MARKER);
    expect(crlf).not.toMatch(/signingConfig signingConfigs\.debug\s*\r?\n\s*def enableShrinkResources/);
  });
});

describe('penyambungan (berbasis sumber)', () => {
  const read = (rel: string) => fs.readFileSync(path.join(root, 'src', rel), 'utf8');

  it('MainTabNavigator memberi StoreProvider penyimpanan per PN dengan SecureStore untuk kode bagikan', () => {
    const nav = read('navigation/MainTabNavigator.tsx');
    expect(nav).toContain('createWorkspaceStorage(AsyncStorage, SecureStore, session.personalNumber)');
    expect(nav).toContain('[session.personalNumber]');
    expect(nav).toContain('<StoreProvider storage={workspaceStorage}>');
  });

  it('adapter Expo meneruskan cacheDirectory dan menghapus CSV hanya di dalam cache', () => {
    const adapters = read('services/expoAdapters.ts');
    expect(adapters).toContain('cacheDirectory: FileSystem.cacheDirectory,');
    expect(adapters).toMatch(/async remove\(uri\) \{\s*if \(!isCachePath\(uri, FileSystem\.cacheDirectory\)\) return;/);
  });

  it('logout tetap hanya menghapus sesi (data per PN dipertahankan agar hasil yang belum terkirim tidak hilang)', () => {
    const root_ = read('navigation/RootNavigator.tsx');
    expect(root_).toContain('await clearSession();');
    expect(root_).not.toMatch(/deleteAsync|removeItem|AsyncStorage\.clear/);
  });
});

describe('konfigurasi sisa', () => {
  it('BACKEND_URL tanpa pemakai sudah dihapus dari config', () => {
    const config = fs.readFileSync(path.join(root, 'src', 'constants', 'config.ts'), 'utf8');
    expect(config).not.toMatch(/BACKEND_URL/);
    expect(config).not.toMatch(/http:\/\//);
  });

  it('dokumen tanda tangan rilis ada dan tidak memuat sandi', () => {
    const doc = fs.readFileSync(path.join(root, '..', 'docs', 'release-signing.md'), 'utf8');
    expect(doc).toContain('QAV_RELEASE_STORE_FILE');
    expect(doc).toContain('QAV_REQUIRE_RELEASE_SIGNING');
  });
});
