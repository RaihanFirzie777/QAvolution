import { PRODUCT_APPS, type ProductApp } from '../../constants/config';
import { buildTargets, openProductApp } from '../openApp';

const app: ProductApp = {
  id: 'brimo',
  name: 'BRImo',
  androidPackage: 'id.co.bri.brimo',
  iosScheme: null,
  playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brimo',
  appStoreUrl: null,
};

const setup = (launch: (pkg: string) => void) => {
  const openURL = jest.fn(() => Promise.resolve(true));
  const openApplication = jest.fn(launch);
  const getLauncher = jest.fn(() => ({ openApplication }));
  return { openURL, openApplication, getLauncher };
};

describe('openProductApp Android launch', () => {
  it('installed: launches by package, ok, no market call', async () => {
    const m = setup(() => undefined);
    const res = await openProductApp(app, 'android', { openURL: m.openURL }, m.getLauncher);
    expect(res).toEqual({ ok: true });
    expect(m.openApplication).toHaveBeenCalledWith('id.co.bri.brimo');
    expect(m.openURL).not.toHaveBeenCalled();
  });

  it('not installed: launcher throws -> market:// is opened', async () => {
    const m = setup(() => {
      throw new Error('PackageNotFound');
    });
    const res = await openProductApp(app, 'android', { openURL: m.openURL }, m.getLauncher);
    expect(res).toEqual({ ok: true });
    expect(m.openURL).toHaveBeenCalledTimes(1);
    expect(m.openURL).toHaveBeenCalledWith('market://details?id=id.co.bri.brimo');
  });

  it('module unavailable (Expo Go): falls back without throwing', async () => {
    const openURL = jest.fn(() => Promise.resolve(true));
    const res = await openProductApp(app, 'android', { openURL }, () => null);
    expect(res).toEqual({ ok: true });
    expect(openURL).toHaveBeenCalledWith('market://details?id=id.co.bri.brimo');
  });

  it('empty package: no launch call, uses playStoreUrl only', async () => {
    const m = setup(() => undefined);
    const res = await openProductApp({ ...app, androidPackage: '' }, 'android', { openURL: m.openURL }, m.getLauncher);
    expect(res).toEqual({ ok: true });
    expect(m.openApplication).not.toHaveBeenCalled();
    expect(m.openURL).toHaveBeenCalledWith(app.playStoreUrl);
  });
});

describe('openProductApp Android alternative packages', () => {
  const withAlt: ProductApp = { ...app, androidAltPackages: ['id.co.bri.alt'] };

  it('primary installed: alternative packages are not tried', async () => {
    const m = setup(() => undefined);
    const res = await openProductApp(withAlt, 'android', { openURL: m.openURL }, m.getLauncher);
    expect(res).toEqual({ ok: true });
    expect(m.openApplication.mock.calls).toEqual([['id.co.bri.brimo']]);
    expect(m.openURL).not.toHaveBeenCalled();
  });

  it('primary missing, alternative installed: alternative is launched, no market', async () => {
    const m = setup((pkg) => {
      if (pkg === 'id.co.bri.brimo') throw new Error('PackageNotFound');
    });
    const res = await openProductApp(withAlt, 'android', { openURL: m.openURL }, m.getLauncher);
    expect(res).toEqual({ ok: true });
    expect(m.openApplication.mock.calls).toEqual([['id.co.bri.brimo'], ['id.co.bri.alt']]);
    expect(m.openURL).not.toHaveBeenCalled();
  });

  it('none installed: tries market for the primary package, then playStoreUrl', async () => {
    const openURL = jest.fn((url: string) => (url.startsWith('market://') ? Promise.reject(new Error('no market')) : Promise.resolve(true)));
    const m = setup(() => {
      throw new Error('PackageNotFound');
    });
    const res = await openProductApp(withAlt, 'android', { openURL }, m.getLauncher);
    expect(res).toEqual({ ok: true });
    expect(m.openApplication.mock.calls).toEqual([['id.co.bri.brimo'], ['id.co.bri.alt']]);
    expect(openURL.mock.calls).toEqual([['market://details?id=id.co.bri.brimo'], [app.playStoreUrl]]);
  });
});

describe('buildTargets Android candidate order', () => {
  it('Qita by BRI uses id.co.bri.brimons and its Play Store link', () => {
    const qita = PRODUCT_APPS.find((p) => p.id === 'qita');
    expect(qita).toBeDefined();
    expect(buildTargets(qita!, 'android')).toEqual([
      { kind: 'launch', pkg: 'id.co.bri.brimons' },
      { kind: 'url', url: 'market://details?id=id.co.bri.brimons' },
      { kind: 'url', url: 'https://play.google.com/store/apps/details?id=id.co.bri.brimons' },
    ]);
  });

  it('BRILink Mobile launches id.co.bri.brilinkmobile, then its store links', async () => {
    const brilink = PRODUCT_APPS.find((p) => p.id === 'brilink');
    expect(brilink).toBeDefined();
    expect(buildTargets(brilink!, 'android')).toEqual([
      { kind: 'launch', pkg: 'id.co.bri.brilinkmobile' },
      { kind: 'url', url: 'market://details?id=id.co.bri.brilinkmobile' },
      { kind: 'url', url: 'https://play.google.com/store/apps/details?id=id.co.bri.brilinkmobile' },
    ]);
    const m = setup(() => undefined);
    expect(await openProductApp(brilink!, 'android', { openURL: m.openURL }, m.getLauncher)).toEqual({ ok: true });
    expect(m.openApplication).toHaveBeenCalledWith('id.co.bri.brilinkmobile');
    expect(m.openURL).not.toHaveBeenCalled();
  });
  it('BRILink Mobile on iOS (iosScheme and appStoreUrl null) returns a clear message', async () => {
    const brilink = PRODUCT_APPS.find((p) => p.id === 'brilink')!;
    const openURL = jest.fn(() => Promise.resolve(true));
    const res = await openProductApp(brilink, 'ios', { openURL }, () => null);
    expect(res).toEqual({ ok: false, message: 'Tautan toko untuk BRILink Mobile belum tersedia.' });
    expect(openURL).not.toHaveBeenCalled();
  });
  it('BRImo dev uses the same production package id.co.bri.brimo', () => {
    const brimo = PRODUCT_APPS.find((p) => p.id === 'brimo');
    expect(brimo?.androidPackage).toBe('id.co.bri.brimo');
    expect(buildTargets(brimo!, 'android')[0]).toEqual({ kind: 'launch', pkg: 'id.co.bri.brimo' });
  });

  it('product without alternative packages gets only the primary launch', () => {
    const targets = buildTargets(app, 'android');
    expect(targets.filter((t) => t.kind === 'launch')).toEqual([{ kind: 'launch', pkg: 'id.co.bri.brimo' }]);
  });

  it('no duplicate launch packages within one product', () => {
    const dup: ProductApp = { ...app, androidAltPackages: ['id.co.bri.brimo', 'id.co.bri.alt', 'id.co.bri.alt'] };
    const launches = buildTargets(dup, 'android').filter((t) => t.kind === 'launch');
    expect(launches).toEqual([
      { kind: 'launch', pkg: 'id.co.bri.brimo' },
      { kind: 'launch', pkg: 'id.co.bri.alt' },
    ]);
  });

  it('iOS targets are unchanged by androidAltPackages', () => {
    const ios: ProductApp = { ...app, iosScheme: 'brimo://', appStoreUrl: 'https://apps.apple.com/x', androidAltPackages: ['id.co.bri.alt'] };
    expect(buildTargets(ios, 'ios')).toEqual([
      { kind: 'url', url: 'brimo://' },
      { kind: 'url', url: 'https://apps.apple.com/x' },
    ]);
  });
});
