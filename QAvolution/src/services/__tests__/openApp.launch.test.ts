import type { ProductApp } from '../../constants/config';
import { openProductApp } from '../openApp';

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
