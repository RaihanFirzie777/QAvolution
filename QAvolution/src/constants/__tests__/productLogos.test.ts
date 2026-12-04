import { PRODUCT_APPS } from '../config';
import { getProductLogo } from '../productLogos';

// Produk yang sengaja belum punya logo (memakai Tile inisial). Kosong: semua produk punya logo.
const WITHOUT_LOGO: string[] = [];

describe('getProductLogo', () => {
  it('returns a source for brimo and qita', () => {
    expect(getProductLogo('brimo')).not.toBeNull();
    expect(getProductLogo('qita')).not.toBeNull();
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
