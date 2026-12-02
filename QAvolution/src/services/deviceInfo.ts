// Info perangkat untuk evidence: dibaca otomatis dari HP (expo-device), plus versi aplikasi
// produk yang diisi tester. Versi aplikasi lain (mis. BRImo) tidak bisa dibaca dari Expo Go,
// jadi field itu opsional dan diingat per produk.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import type { DeviceInfo } from '../types/scenario';

/** Info HP saat ini. Field yang tidak tersedia bernilai null. Tidak pernah melempar. */
export function readDeviceInfo(appName?: string, appVersion?: string | null): DeviceInfo {
  let manufacturer: string | null = null;
  let model: string | null = null;
  let osName: string | null = null;
  let osVersion: string | null = null;
  try {
    manufacturer = Device.manufacturer ?? null;
    model = Device.modelName ?? null;
    osName = Device.osName ?? (Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : null);
    osVersion = Device.osVersion ?? null;
  } catch {
    // biarkan null
  }
  const info: DeviceInfo = { manufacturer, model, osName, osVersion };
  const version = appVersion?.trim();
  if (appName) info.appName = appName;
  if (version) info.appVersion = version;
  return info;
}

/** Satu baris ringkas, mis. "Xiaomi 2201117TY · Android 13 · BRImo 2.98.0". */
export function formatDeviceInfo(info: DeviceInfo | undefined | null): string {
  if (!info) return '';
  const hp = [info.manufacturer, info.model]
    .filter((s): s is string => !!s && s.trim() !== '')
    // Hindari "Apple Apple iPhone" bila model sudah memuat nama pabrikan.
    .filter((s, i, arr) => !(i === 0 && arr[1]?.toLowerCase().startsWith(s.toLowerCase())))
    .join(' ');
  const os = [info.osName, info.osVersion].filter((s) => !!s && s.trim() !== '').join(' ');
  const app = info.appVersion ? [info.appName, info.appVersion].filter(Boolean).join(' ') : '';
  return [hp, os, app].filter((s) => s !== '').join(' · ');
}

const VERSION_KEY = 'qavolution.appVersion.';

export async function loadAppVersion(productId: string): Promise<string> {
  try {
    return (await AsyncStorage.getItem(VERSION_KEY + productId)) ?? '';
  } catch {
    return '';
  }
}

export async function saveAppVersion(productId: string, version: string): Promise<void> {
  try {
    await AsyncStorage.setItem(VERSION_KEY + productId, version.trim());
  } catch {
    // tidak penting bila gagal
  }
}
