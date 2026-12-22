'use strict';
/**
 * Expo config plugin: menambahkan FLAG_SECURE pada MainActivity (Android) setelah prebuild.
 *
 * Dengan FLAG_SECURE, layar aplikasi tidak tampil di thumbnail Recent Apps dan tidak bisa ditangkap sebagai screenshot
 * atau direkam layar. Layar QAvolution memuat evidence, daftar project, dan kolom PAT, jadi tampilannya tidak boleh
 * bocor lewat jalur itu. Tanpa paket tambahan: hanya mengubah MainActivity.kt yang dihasilkan prebuild.
 *
 * Opsi di app.json: ["./plugins/withSecureWindow", { "enabled": false }] mematikan plugin (mis. untuk build uji yang
 * perlu tangkapan layar). Bawaan: aktif.
 */
const { withMainActivity } = require('expo/config-plugins');

const MARKER = 'qav-secure-window';
const WINDOW_IMPORT = 'import android.view.WindowManager';

/**
 * Pure: menyisipkan impor WindowManager dan pemanggilan window.setFlags(FLAG_SECURE) tepat setelah super.onCreate(...).
 * Idempoten (penanda MARKER). Mengembalikan teks asli bila pola MainActivity tidak dikenali.
 */
function addSecureFlag(source) {
  if (typeof source !== 'string' || source.includes(MARKER)) return source;
  if (!/super\.onCreate\([^)]*\)/.test(source)) return source;

  let out = source;
  if (!/import\s+android\.view\.WindowManager\b/.test(out)) {
    const withImport = out.replace(/(import android\.os\.Bundle[ \t]*\r?\n)/, `$1${WINDOW_IMPORT}\n`);
    // Tanpa impor Bundle (bentuk template lain): taruh impor setelah deklarasi package.
    out =
      withImport !== out
        ? withImport
        : out.replace(/(^package [^\r\n]+\r?\n)/m, `$1\n${WINDOW_IMPORT}\n`);
  }
  return out.replace(
    /(super\.onCreate\([^)]*\)[ \t]*\r?\n)/,
    `$1    // ${MARKER}: sembunyikan isi layar dari Recent Apps, screenshot, dan perekaman layar.\n` +
      `    window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)\n`,
  );
}

function withSecureWindow(config, props) {
  if (props && props.enabled === false) return config;
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      console.warn('[withSecureWindow] MainActivity bukan Kotlin; FLAG_SECURE tidak ditambahkan.');
      return cfg;
    }
    const next = addSecureFlag(cfg.modResults.contents);
    if (!next.includes(MARKER)) {
      console.warn('[withSecureWindow] pola MainActivity tidak dikenali; FLAG_SECURE tidak ditambahkan.');
    }
    cfg.modResults.contents = next;
    return cfg;
  });
}

module.exports = withSecureWindow;
module.exports.addSecureFlag = addSecureFlag;
module.exports.MARKER = MARKER;
