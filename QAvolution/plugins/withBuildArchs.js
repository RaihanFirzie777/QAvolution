'use strict';
/**
 * Expo config plugin: membatasi arsitektur native yang dibangun untuk Android (gradle.properties
 * `reactNativeArchitectures`) setelah prebuild.
 *
 * Bawaan template React Native membangun empat ABI: armeabi-v7a, arm64-v8a, x86, dan x86_64. x86 dan x86_64 hanya
 * dipakai emulator, tetapi library native-nya ikut masuk APK. Plugin ini menyisakan ABI HP sungguhan sehingga APK
 * lebih kecil dan build lebih cepat. Tanpa paket tambahan.
 *
 * Opsi di app.json: ["./plugins/withBuildArchs", { "archs": ["arm64-v8a"] }] mengganti daftar ABI.
 * Bawaan: armeabi-v7a dan arm64-v8a.
 */
const { withGradleProperties } = require('expo/config-plugins');

const PROPERTY = 'reactNativeArchitectures';
const DEFAULT_ARCHS = ['armeabi-v7a', 'arm64-v8a'];
const KNOWN_ARCHS = ['armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64'];

/** Pure: daftar ABI yang valid tanpa duplikat; kosong atau tidak dikenal memakai bawaan. */
function resolveArchs(props) {
  const input = props && Array.isArray(props.archs) ? props.archs : DEFAULT_ARCHS;
  const archs = [];
  for (const a of input) {
    if (KNOWN_ARCHS.includes(a) && !archs.includes(a)) archs.push(a);
  }
  return archs.length > 0 ? archs : DEFAULT_ARCHS.slice();
}

/**
 * Pure: mengganti (atau menambah) entri reactNativeArchitectures pada daftar properti Gradle hasil parse Expo
 * (array { type: 'property', key, value } dan { type: 'comment', value }). Entri lain tidak diubah.
 */
function setArchitectures(properties, archs) {
  const value = archs.join(',');
  const items = Array.isArray(properties) ? properties : [];
  let found = false;
  const out = items.map((item) => {
    if (item && item.type === 'property' && item.key === PROPERTY) {
      found = true;
      return { ...item, value };
    }
    return item;
  });
  if (!found) out.push({ type: 'property', key: PROPERTY, value });
  return out;
}

function withBuildArchs(config, props) {
  const archs = resolveArchs(props);
  return withGradleProperties(config, (cfg) => {
    cfg.modResults = setArchitectures(cfg.modResults, archs);
    return cfg;
  });
}

module.exports = withBuildArchs;
module.exports.resolveArchs = resolveArchs;
module.exports.setArchitectures = setArchitectures;
module.exports.DEFAULT_ARCHS = DEFAULT_ARCHS;
