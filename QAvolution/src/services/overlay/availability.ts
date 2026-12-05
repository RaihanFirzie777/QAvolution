// Keputusan mode overlay. Fungsi murni: tidak mengimpor React atau modul native.
// Nilai executionEnvironment dibaca oleh pemanggil dari expo-constants
// (Constants.executionEnvironment), lalu diteruskan ke sini.

import { OverlayMessages } from './messages';

export type OverlayModeInput = {
  platform: string;
  executionEnvironment: string | null | undefined;
  nativeAvailable: boolean;
};

export type OverlayModeDecision =
  | { mode: 'native' }
  | { mode: 'skip'; message: string };

// Nilai executionEnvironment dari expo-constants untuk Expo Go.
const EXPO_GO_ENVIRONMENT = 'storeClient';

// R12.2: pesan persis untuk Expo Go.
export const OVERLAY_SKIP_EXPO_GO_MESSAGE =
  OverlayMessages.expoGoSkip;

// Usulan O-5 (belum disetujui): pesan untuk platform selain Android.
export const OVERLAY_SKIP_NOT_ANDROID_MESSAGE =
  OverlayMessages.iosSkip;

// Usulan O-5 (belum disetujui): Android non-Expo Go tanpa modul native.
export const OVERLAY_SKIP_NO_NATIVE_MESSAGE =
  OverlayMessages.buildSkip;

export function decideOverlayMode(input: OverlayModeInput): OverlayModeDecision {
  if (input.executionEnvironment === EXPO_GO_ENVIRONMENT) {
    return { mode: 'skip', message: OVERLAY_SKIP_EXPO_GO_MESSAGE };
  }
  if (input.platform !== 'android') {
    return { mode: 'skip', message: OVERLAY_SKIP_NOT_ANDROID_MESSAGE };
  }
  if (!input.nativeAvailable) {
    return { mode: 'skip', message: OVERLAY_SKIP_NO_NATIVE_MESSAGE };
  }
  return { mode: 'native' };
}
