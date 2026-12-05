import { requireOptionalNativeModule } from 'expo';

/**
 * Native port of the local `qa-overlay` Expo module (Android only).
 * Skeleton only: the native implementation is added in later tasks (2.4 - 2.7).
 * Payload types are intentionally loose here; `services/overlay/bridge.ts` owns the typed contract.
 */
export type NativeResult = { ok: true } | { ok: false; reason: string; message?: string };

export interface QaOverlayNativeModule {
  canDrawOverlays(): Promise<boolean>;
  requestOverlayPermission(): Promise<NativeResult>;
  canPostNotifications(): Promise<boolean>;
  requestNotificationPermission(): Promise<NativeResult>;
  startOverlay(input: unknown): Promise<NativeResult>;
  stopOverlay(): Promise<NativeResult>;
  setRunDevice(label: string): Promise<NativeResult>;
  startRecording(testCaseId: string): Promise<NativeResult>;
  stopRecording(): Promise<NativeResult>;
  takeScreenshot(testCaseId: string): Promise<NativeResult>;
  drainOutbox(afterId: string | null): Promise<unknown[]>;
  ackOutbox(lastId: string): Promise<NativeResult>;
}

/** `null` in Expo Go, on iOS, and in builds without the native module. */
const QaOverlay: QaOverlayNativeModule | null =
  requireOptionalNativeModule<QaOverlayNativeModule>('QaOverlay');

export default QaOverlay;
