import type { ImageSourcePropType } from 'react-native';

// Logo produk untuk Product_Picker. Id tanpa logo mengembalikan null (UI memakai Tile inisial).
const LOGOS: Record<string, ImageSourcePropType> = {
  brimo: require('../../assets/logo-brimo.png'),
  qita: require('../../assets/logo-qita.png'),
  brilink: require('../../assets/logo-brilink.png'),
};

export function getProductLogo(productId: string): ImageSourcePropType | null {
  return Object.prototype.hasOwnProperty.call(LOGOS, productId) ? LOGOS[productId]! : null;
}
