/* eslint-disable @typescript-eslint/no-require-imports */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const plugin = require('../../plugins/withPngLauncherIcons');
const Jimp = require('jimp-compact');

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47];
const root = path.resolve(__dirname, '..', '..');

// Jimp image processing can exceed the default 5s when the full suite runs in parallel.
jest.setTimeout(30000);

describe('withPngLauncherIcons: pure logic', () => {
  it('covers 5 densities with the expected sizes', () => {
    expect(plugin.DENSITY_SIZES).toEqual({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 });
  });

  it('plans png writes and webp deletes, never the foreground', () => {
    const { writes, deletes } = plugin.planIconFiles();
    expect(writes).toHaveLength(10);
    expect(deletes).toHaveLength(10);
    expect(writes.map((w: { file: string }) => w.file)).toContain('mipmap-xxhdpi/ic_launcher_round.png');
    expect(deletes).toContain('mipmap-mdpi/ic_launcher.webp');
    expect(deletes.every((d: string) => !d.includes('foreground') && d.endsWith('.webp'))).toBe(true);
  });

  it('circleAlpha is opaque in the center and transparent in the corners', () => {
    expect(plugin.circleAlpha(24, 24, 48)).toBe(255);
    expect(plugin.circleAlpha(0, 0, 48)).toBe(0);
  });
});

describe('withPngLauncherIcons: file writing', () => {
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pnglauncher-'));
  });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  async function makeSource(): Promise<string> {
    const src = path.join(tmp, 'icon.png');
    const img = new Jimp(64, 64, 0x0857c3ff);
    fs.writeFileSync(src, await img.getBufferAsync('image/png'));
    return src;
  }

  it('writes valid PNGs, removes launcher webp, keeps foreground webp', async () => {
    const res = path.join(tmp, 'res');
    for (const d of Object.keys(plugin.DENSITY_SIZES)) {
      const dir = path.join(res, `mipmap-${d}`);
      fs.mkdirSync(dir, { recursive: true });
      for (const n of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
        fs.writeFileSync(path.join(dir, `${n}.webp`), 'x');
      }
    }
    expect(await plugin.writePngLauncherIcons(res, await makeSource())).toBe(true);

    for (const [d, size] of Object.entries(plugin.DENSITY_SIZES) as [string, number][]) {
      const dir = path.join(res, `mipmap-${d}`);
      for (const n of ['ic_launcher', 'ic_launcher_round']) {
        const buf = fs.readFileSync(path.join(dir, `${n}.png`));
        expect([...buf.subarray(0, 4)]).toEqual(PNG_SIG);
        expect(buf.readUInt32BE(16)).toBe(size);
        expect(buf.readUInt32BE(20)).toBe(size);
        expect(fs.existsSync(path.join(dir, `${n}.webp`))).toBe(false);
      }
      expect(fs.existsSync(path.join(dir, 'ic_launcher_foreground.webp'))).toBe(true);
    }
    const round = await Jimp.read(path.join(res, 'mipmap-mdpi', 'ic_launcher_round.png'));
    expect(Jimp.intToRGBA(round.getPixelColor(0, 0)).a).toBe(0);
    expect(Jimp.intToRGBA(round.getPixelColor(24, 24)).a).toBe(255);
  });

  it('keeps webp and warns when the source image is missing', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const dir = path.join(tmp, 'res', 'mipmap-mdpi');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'ic_launcher.webp'), 'x');
    expect(await plugin.writePngLauncherIcons(path.join(tmp, 'res'), path.join(tmp, 'nope.png'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'ic_launcher.webp'))).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('withPngLauncherIcons: registration', () => {
  it('app.json registers the plugin', () => {
    const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
    expect(app.expo.plugins).toContain('./plugins/withPngLauncherIcons');
  });
});
