import { PRODUCT_APPS } from '../config';
import { getProductLogo } from '../productLogos';

// Produk yang sengaja belum punya logo (memakai Tile inisial). Kosong: semua produk punya logo.
const WITHOUT_LOGO: string[] = [];

describe('getProductLogo', () => {
  it('returns a source for brimo, qita and brilink', () => {
    expect(getProductLogo('brimo')).not.toBeNull();
    expect(getProductLogo('qita')).not.toBeNull();
    expect(getProductLogo('brilink')).not.toBeNull();
  });
  it('brilink uses assets/logo-brilink.png, which exists', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'productLogos.ts'), 'utf8');
    expect(src).toContain("brilink: require('../../assets/logo-brilink.png')");
    expect(fs.existsSync(path.join(__dirname, '..', '..', '..', 'assets', 'logo-brilink.png'))).toBe(true);
  });

  it('returns null for unknown and empty ids', () => {
    expect(getProductLogo('unknown')).toBeNull();
    expect(getProductLogo('')).toBeNull();
    expect(getProductLogo('toString')).toBeNull();
  });

  it.each(PRODUCT_APPS.map((p) => [p.id]))('product %s has a logo or an explicit fallback', (id) => {
    if (WITHOUT_LOGO.includes(id)) expect(getProductLogo(id)).toBeNull();
    else expect(getProductLogo(id)).not.toBeNull();
  });
});
