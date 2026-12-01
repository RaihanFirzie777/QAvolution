import { Linking, Platform } from 'react-native';
import type { ProductApp } from '../constants/config';

export type OpenResult = { ok: true } | { ok: false; message: string };

type LinkingLike = { openURL(url: string): Promise<unknown> };

function buildTargets(app: ProductApp, platform: string): string[] {
  const targets: (string | null | undefined)[] = [];
  if (platform === 'android') {
    if (app.androidPackage) {
      targets.push(`intent://#Intent;package=${app.androidPackage};end`);
      targets.push(`market://details?id=${app.androidPackage}`);
    }
    targets.push(app.playStoreUrl);
  } else if (platform === 'ios') {
    targets.push(app.iosScheme, app.appStoreUrl);
  }
  return targets.filter((t): t is string => !!t);
}

/**
 * Buka aplikasi produk, atau fallback ke halaman toko. Tidak memakai canOpenURL
 * (tidak andal di Expo Go) dan tidak pernah melempar error.
 */
export async function openProductApp(
  app: ProductApp,
  platform: string = Platform.OS,
  linking: LinkingLike = Linking,
): Promise<OpenResult> {
  try {
    const targets = buildTargets(app, platform);
    if (targets.length === 0) {
      return { ok: false, message: `Tautan toko untuk ${app.name} belum tersedia.` };
    }
    for (const url of targets) {
      try {
        await linking.openURL(url);
        return { ok: true };
      } catch {
        // coba target berikutnya
      }
    }
    return { ok: false, message: `Tidak dapat membuka ${app.name}.` };
  } catch {
    return { ok: false, message: `Tidak dapat membuka ${app.name}.` };
  }
}
