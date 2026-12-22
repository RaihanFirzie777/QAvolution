'use strict';
/**
 * Expo config plugin: writes flat PNG launcher icons (ic_launcher.png and
 * ic_launcher_round.png) into res/mipmap-*, and removes the .webp versions
 * Expo generates. Firebase App Distribution does not read .webp launcher
 * icons. The adaptive icon (foreground webp + mipmap-anydpi-v26 XML) is kept.
 */
const fs = require('fs');
const path = require('path');
const { withFinalizedMod } = require('expo/config-plugins');

const DENSITY_SIZES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const NAMES = ['ic_launcher', 'ic_launcher_round'];

/** Pure: files to write and delete, relative to the res directory. */
function planIconFiles() {
  const writes = [];
  const deletes = [];
  for (const [density, size] of Object.entries(DENSITY_SIZES)) {
    const dir = `mipmap-${density}`;
    for (const name of NAMES) {
      writes.push({ file: `${dir}/${name}.png`, size, round: name === 'ic_launcher_round' });
      deletes.push(`${dir}/${name}.webp`);
    }
  }
  return { writes, deletes };
}

/** Pure: alpha (0..255) of an anti-aliased circle mask at pixel (x, y) of a size x size image. */
function circleAlpha(x, y, size) {
  const r = size / 2;
  const d = Math.hypot(x + 0.5 - r, y + 0.5 - r);
  if (d <= r - 0.5) return 255;
  if (d >= r + 0.5) return 0;
  return Math.round((r + 0.5 - d) * 255);
}

function loadJimp() {
  try {
    return require('jimp-compact');
  } catch (_) {
    return null;
  }
}

/**
 * I/O: writes PNGs, then deletes webp files. Returns true when applied.
 * On a missing library or source image it warns and leaves everything untouched.
 */
async function writePngLauncherIcons(resDir, iconPath, jimp = loadJimp()) {
  if (!jimp) {
    console.warn('[withPngLauncherIcons] jimp-compact not loadable; keeping default webp launcher icons.');
    return false;
  }
  if (!iconPath || !fs.existsSync(iconPath)) {
    console.warn(`[withPngLauncherIcons] source icon not found (${iconPath}); keeping default webp launcher icons.`);
    return false;
  }
  const { writes, deletes } = planIconFiles();
  const buffers = [];
  try {
    const source = await jimp.read(iconPath);
    for (const w of writes) {
      const img = source.clone().resize(w.size, w.size);
      if (w.round) {
        img.scan(0, 0, w.size, w.size, function (x, y, idx) {
          const a = circleAlpha(x, y, w.size);
          this.bitmap.data[idx + 3] = Math.round((this.bitmap.data[idx + 3] * a) / 255);
        });
      }
      buffers.push({ w, buf: await img.getBufferAsync('image/png') });
    }
  } catch (e) {
    console.warn(`[withPngLauncherIcons] could not generate PNG icons (${e && e.message}); keeping default webp launcher icons.`);
    return false;
  }
  for (const { w, buf } of buffers) {
    const target = path.join(resDir, w.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, buf);
  }
  for (const rel of deletes) fs.rmSync(path.join(resDir, rel), { force: true });
  return true;
}

function withPngLauncherIcons(config) {
  return withFinalizedMod(config, [
    'android',
    async (cfg) => {
      const resDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      const icon = cfg.icon || (cfg.android && cfg.android.icon);
      const iconPath = icon ? path.resolve(cfg.modRequest.projectRoot, icon) : null;
      await writePngLauncherIcons(resDir, iconPath);
      return cfg;
    },
  ]);
}

module.exports = withPngLauncherIcons;
module.exports.planIconFiles = planIconFiles;
module.exports.circleAlpha = circleAlpha;
module.exports.writePngLauncherIcons = writePngLauncherIcons;
module.exports.DENSITY_SIZES = DENSITY_SIZES;
