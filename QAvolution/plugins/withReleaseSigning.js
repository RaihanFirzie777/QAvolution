'use strict';
/**
 * Expo config plugin: tanda tangan APK rilis dengan keystore milik tim, bukan debug.keystore publik.
 *
 * Template prebuild menandatangani build rilis dengan `signingConfigs.debug` (kunci publik, sandi "android"). Siapa pun
 * bisa membuat APK berbahaya dengan tanda tangan yang sama dan memasangnya sebagai pembaruan, lalu mewarisi data
 * aplikasi. Plugin ini menambahkan `signingConfigs.release` yang membaca lokasi dan sandi keystore dari properti Gradle
 * atau variabel lingkungan (tidak pernah dari repo):
 *
 *   QAV_RELEASE_STORE_FILE, QAV_RELEASE_STORE_PASSWORD, QAV_RELEASE_KEY_ALIAS, QAV_RELEASE_KEY_PASSWORD
 *
 * - Properti diatur di ~/.gradle/gradle.properties (di luar repo) atau lewat variabel lingkungan.
 * - Bila QAV_RELEASE_STORE_FILE belum diatur, build rilis tetap memakai kunci debug dan Gradle mencetak peringatan.
 * - QAV_REQUIRE_RELEASE_SIGNING=true menggagalkan build rilis yang tidak memakai keystore (untuk build yang dibagikan).
 *
 * Lihat docs/release-signing.md.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = 'qav-release-signing';

function prop(name) {
  return `(findProperty('${name}') ?: System.getenv('${name}'))`;
}

const RELEASE_SIGNING_BLOCK = [
  `        // ${MARKER}: keystore rilis dari properti Gradle atau variabel lingkungan, tidak pernah dari repo.`,
  '        release {',
  `            def qavStoreFile = ${prop('QAV_RELEASE_STORE_FILE')}`,
  '            if (qavStoreFile) {',
  '                storeFile file(qavStoreFile)',
  `                storePassword ${prop('QAV_RELEASE_STORE_PASSWORD')}`,
  `                keyAlias ${prop('QAV_RELEASE_KEY_ALIAS')}`,
  `                keyPassword ${prop('QAV_RELEASE_KEY_PASSWORD')}`,
  '            }',
  '        }',
].join('\n');

const RELEASE_SELECT = [
  `            // ${MARKER}: pilih keystore rilis bila diatur.`,
  `            def qavReleaseSigned = ${prop('QAV_RELEASE_STORE_FILE')} != null`,
  `            if (!qavReleaseSigned && ${prop('QAV_REQUIRE_RELEASE_SIGNING')} == 'true') {`,
  "                throw new GradleException('QAV_REQUIRE_RELEASE_SIGNING=true tetapi QAV_RELEASE_STORE_FILE belum diatur.')",
  '            }',
  '            if (!qavReleaseSigned) {',
  "                logger.warn('QAVOLUTION: build rilis ditandatangani dengan debug.keystore publik. Atur QAV_RELEASE_STORE_FILE (lihat docs/release-signing.md).')",
  '            }',
  '            signingConfig(qavReleaseSigned ? signingConfigs.release : signingConfigs.debug)',
].join('\n');

/**
 * Pure: menambahkan signingConfigs.release dan memilihnya di buildTypes.release. Idempoten (penanda MARKER).
 * Mengembalikan teks asli bila pola build.gradle tidak dikenali.
 */
function patchBuildGradle(source) {
  if (typeof source !== 'string' || source.includes(MARKER)) return source;

  const signingStart = /signingConfigs\s*\{\s*(\r?\n)(\s*)debug\s*\{/;
  if (!signingStart.test(source)) return source;
  let out = source.replace(signingStart, (match, nl) => `signingConfigs {${nl}${RELEASE_SIGNING_BLOCK.replace(/\n/g, nl)}${nl}        debug {`);

  const buildTypes = out.indexOf('buildTypes {');
  if (buildTypes < 0) return source;
  const releaseBlock = out.indexOf('release {', buildTypes);
  if (releaseBlock < 0) return source;
  const line = /([ \t]*)signingConfig signingConfigs\.debug[ \t]*(\r?\n)/g;
  line.lastIndex = releaseBlock;
  const m = line.exec(out);
  if (!m) return source;
  const nl = m[2];
  out = out.slice(0, m.index) + RELEASE_SELECT.replace(/\n/g, nl) + nl + out.slice(m.index + m[0].length);
  return out;
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      console.warn('[withReleaseSigning] build.gradle bukan Groovy; penandatanganan rilis tidak diubah.');
      return cfg;
    }
    const next = patchBuildGradle(cfg.modResults.contents);
    if (!next.includes(MARKER)) {
      console.warn('[withReleaseSigning] pola build.gradle tidak dikenali; penandatanganan rilis tidak diubah.');
    }
    cfg.modResults.contents = next;
    return cfg;
  });
}

module.exports = withReleaseSigning;
module.exports.patchBuildGradle = patchBuildGradle;
module.exports.MARKER = MARKER;
