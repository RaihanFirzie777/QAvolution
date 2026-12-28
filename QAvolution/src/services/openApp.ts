import { Linking, Platform } from 'react-native';
import type { ProductApp } from '../constants/config';

export type OpenResult = { ok: true } | { ok: false; message: string };

type LinkingLike = { openURL(url: string): Promise<unknown> };
type LauncherLike = { openApplication(packageName: string): void };

/** Muat expo-intent-launcher secara defensif (modul native tidak ada di Expo Go). */
export function loadIntentLauncher(): LauncherLike | null {
  try {
    const mod = require('expo-intent-launcher');
    return mod && typeof mod.openApplication === 'function' ? (mod as LauncherLike) : null;
  } catch {
    return null;
  }
}

type ViewIntentParams = { data: string; type: string; flags: number };
type ViewLauncherLike = { startActivityAsync(action: string, params: ViewIntentParams): Promise<unknown> };

/** Muat expo-intent-launcher untuk intent VIEW secara defensif (modul native tidak ada di Expo Go). */
export function loadViewIntentLauncher(): ViewLauncherLike | null {
  try {
    const mod = require('expo-intent-launcher');
    return mod && typeof mod.startActivityAsync === 'function' ? (mod as ViewLauncherLike) : null;
  } catch {
    return null;
  }
}

/** Intent.FLAG_GRANT_READ_URI_PERMISSION: aplikasi PDF boleh membaca content uri milik aplikasi ini. */
export const FLAG_GRANT_READ_URI_PERMISSION = 1;

/**
 * Buka PDF di aplikasi lain lewat intent VIEW (Android). Mengembalikan false bila uri kosong, modul tidak ada,
 * tidak ada aplikasi PDF, atau galat lain. Tidak pernah melempar.
 */
export async function openPdfIntent(
  contentUri: string,
  getLauncher: () => ViewLauncherLike | null = loadViewIntentLauncher,
): Promise<boolean> {
  if (typeof contentUri !== 'string' || contentUri === '') return false;
  try {
    const launcher = getLauncher();
    if (!launcher) return false;
    await launcher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/pdf',
      flags: FLAG_GRANT_READ_URI_PERMISSION,
    });
    return true;
  } catch {
    return false;
  }
}

type Target = { kind: 'launch'; pkg: string } | { kind: 'url'; url: string };

/**
 * Kandidat urutan buka aplikasi (fungsi murni). Android: paket utama, lalu
 * androidAltPackages berurutan (kind launch), lalu market://details?id=<paket utama>,
 * lalu playStoreUrl. Paket kosong dan duplikat dibuang. iOS tidak berubah.
 */
export function buildTargets(app: ProductApp, platform: string): Target[] {
  const targets: Target[] = [];
  const urls: (string | null | undefined)[] = [];
  if (platform === 'android') {
    const packages = [app.androidPackage, ...(app.androidAltPackages ?? [])];
    for (const pkg of new Set(packages.filter((p) => !!p))) {
      targets.push({ kind: 'launch', pkg });
    }
    if (app.androidPackage) urls.push(`market://details?id=${app.androidPackage}`);
    urls.push(app.playStoreUrl);
  } else if (platform === 'ios') {
    urls.push(app.iosScheme, app.appStoreUrl);
  }
  for (const url of urls) if (url) targets.push({ kind: 'url', url });
  return targets;
}

/**
 * Buka aplikasi produk, atau fallback ke halaman toko. Android: launch via
 * package -> market:// -> playStoreUrl. Tidak memakai canOpenURL (tidak andal di
 * Expo Go) dan tidak pernah melempar error.
 */
export async function openProductApp(
  app: ProductApp,
  platform: string = Platform.OS,
  linking: LinkingLike = Linking,
  getLauncher: () => LauncherLike | null = loadIntentLauncher,
): Promise<OpenResult> {
  try {
    const targets = buildTargets(app, platform);
    if (targets.length === 0) {
      return { ok: false, message: `Tautan toko untuk ${app.name} belum tersedia.` };
    }
    for (const t of targets) {
      try {
        if (t.kind === 'launch') {
          const launcher = getLauncher();
          if (!launcher) continue; // Expo Go: modul tidak tersedia
          launcher.openApplication(t.pkg); // melempar PackageNotFoundException jika belum terpasang
        } else {
          await linking.openURL(t.url);
        }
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
