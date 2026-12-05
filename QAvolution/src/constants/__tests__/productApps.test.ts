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

  it('Qita by BRI uses the production package id.co.bri.brimons', () => {
    const qita = PRODUCT_APPS.find((p) => p.id === 'qita');
    expect(qita?.androidPackage).toBe('id.co.bri.brimons');
    expect(qita?.playStoreUrl).toBe('https://play.google.com/store/apps/details?id=id.co.bri.brimons');
  });
});
