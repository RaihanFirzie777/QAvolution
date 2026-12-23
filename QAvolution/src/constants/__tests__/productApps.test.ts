import { PRODUCT_APPS } from '../config';

const PACKAGE_NAME = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

describe('PRODUCT_APPS configuration', () => {
  it.each(PRODUCT_APPS.map((p) => [p.id, p]))('product %s has a non-empty androidPackage', (_id, app) => {
    expect(app.androidPackage.trim()).not.toBe('');
  });

  it.each(PRODUCT_APPS.map((p) => [p.id, p]))('product %s has a non-empty playStoreUrl', (_id, app) => {
    expect(app.playStoreUrl).toBeTruthy();
  });

  it.each(PRODUCT_APPS.map((p) => [p.id, p]))('product %s has a valid Android package name', (_id, app) => {
    expect(app.androidPackage).toMatch(PACKAGE_NAME);
  });

  it('lists BRImo, Qita by BRI and BRILink Mobile in order', () => {
    expect(PRODUCT_APPS.map((p) => p.id)).toEqual(['brimo', 'qita', 'brilink']);
  });
  it('BRILink Mobile has the configured fields (Req 20.5)', () => {
    expect(PRODUCT_APPS.find((p) => p.id === 'brilink')).toEqual({
      id: 'brilink',
      name: 'BRILink Mobile',
      androidPackage: 'id.co.bri.brilinkmobile',
      iosScheme: null,
      playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brilinkmobile',
      appStoreUrl: null,
    });
  });
  it('every androidPackage is in app.json manifestQueries, existing entries kept', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const appJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'app.json'), 'utf8'));
    const plugin = appJson.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-build-properties');
    const packages: string[] = plugin[1].android.manifestQueries.package;
    expect(packages).toEqual(['id.co.bri.brimo', 'id.co.bri.brimons', 'id.co.bri.brilinkmobile']);
    for (const app of PRODUCT_APPS) expect(packages).toContain(app.androidPackage);
    // versionCode dinaikkan otomatis oleh scripts/bump-version-code.ps1 setiap build,
    // jadi tes tidak mengunci angka tertentu; cukup bilangan bulat >= 2.
    const versionCode = appJson.expo.android.versionCode;
    expect(Number.isInteger(versionCode)).toBe(true);
    expect(versionCode).toBeGreaterThanOrEqual(2);
  });
  it('Qita by BRI uses the production package id.co.bri.brimons', () => {
    const qita = PRODUCT_APPS.find((p) => p.id === 'qita');
    expect(qita?.androidPackage).toBe('id.co.bri.brimons');
    expect(qita?.playStoreUrl).toBe('https://play.google.com/store/apps/details?id=id.co.bri.brimons');
  });
});
