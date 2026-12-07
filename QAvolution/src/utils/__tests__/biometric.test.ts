import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthenticationType } from 'expo-local-authentication';
import {
  biometricPromptOptions,
  canStartBiometricLogin,
  detectBiometricSupport,
  loadBiometricEnabled,
  saveBiometricEnabled,
  sessionAfterBiometric,
  shouldShowBiometricLogin,
  type BiometricDeviceInfo,
} from '../biometric';
import type { Session } from '../tokenStorage';

const ready = (supportedTypes: AuthenticationType[]): BiometricDeviceInfo => ({
  hasHardware: true,
  isEnrolled: true,
  supportedTypes,
});

const savedSession: Session = {
  personalNumber: '12345678',
  tokenId: 'briam-token-1',
  loginAt: '2025-01-01T00:00:00.000Z',
};

describe('detectBiometricSupport', () => {
  it('returns face when facial recognition is supported', () => {
    expect(detectBiometricSupport(ready([AuthenticationType.FACIAL_RECOGNITION]))).toBe('face');
  });

  it('returns fingerprint when only fingerprint is supported', () => {
    expect(detectBiometricSupport(ready([AuthenticationType.FINGERPRINT]))).toBe('fingerprint');
  });

  it('prefers face when both face and fingerprint are supported', () => {
    expect(
      detectBiometricSupport(ready([AuthenticationType.FINGERPRINT, AuthenticationType.FACIAL_RECOGNITION])),
    ).toBe('face');
  });

  it('returns none when no supported type is reported', () => {
    expect(detectBiometricSupport(ready([]))).toBe('none');
  });

  it('returns none when the device has no biometric hardware', () => {
    expect(
      detectBiometricSupport({
        hasHardware: false,
        isEnrolled: true,
        supportedTypes: [AuthenticationType.FINGERPRINT],
      }),
    ).toBe('none');
  });

  it('returns none when hardware exists but nothing is enrolled', () => {
    expect(
      detectBiometricSupport({
        hasHardware: true,
        isEnrolled: false,
        supportedTypes: [AuthenticationType.FACIAL_RECOGNITION],
      }),
    ).toBe('none');
  });
});

describe('shouldShowBiometricLogin (Requirement 86.1 and 86.6)', () => {
  it('shows the button whenever the device supports face or fingerprint', () => {
    expect(shouldShowBiometricLogin('face')).toBe(true);
    expect(shouldShowBiometricLogin('fingerprint')).toBe(true);
  });

  it('hides the button when the device does not support biometrics', () => {
    expect(shouldShowBiometricLogin('none')).toBe(false);
  });
});

describe('canStartBiometricLogin (Requirement 86.2)', () => {
  it('allows biometric verification only when a session is saved and biometrics is enabled', () => {
    expect(canStartBiometricLogin(savedSession, true)).toBe(true);
  });

  it('blocks when there is no saved session', () => {
    expect(canStartBiometricLogin(null, true)).toBe(false);
  });

  it('blocks when biometric login is not enabled in Profile', () => {
    expect(canStartBiometricLogin(savedSession, false)).toBe(false);
  });

  it('blocks when neither a session nor the flag is present', () => {
    expect(canStartBiometricLogin(null, false)).toBe(false);
  });
});

describe('sessionAfterBiometric (Requirement 86.2 and 86.3)', () => {
  it('opens the saved session only when verification succeeds', () => {
    expect(sessionAfterBiometric(true, savedSession)).toEqual(savedSession);
  });

  it('returns null when verification fails or is cancelled, so the normal form stays', () => {
    expect(sessionAfterBiometric(false, savedSession)).toBeNull();
  });

  it('returns null when verification succeeds but no session is stored', () => {
    expect(sessionAfterBiometric(true, null)).toBeNull();
  });

  it('returns null when verification fails and no session is stored', () => {
    expect(sessionAfterBiometric(false, null)).toBeNull();
  });
});

describe('loadBiometricEnabled / saveBiometricEnabled', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('returns false when nothing has been saved yet', async () => {
    expect(await loadBiometricEnabled()).toBe(false);
  });

  it('round-trips true', async () => {
    await saveBiometricEnabled(true);
    expect(await loadBiometricEnabled()).toBe(true);
  });

  it('overwrites a previous true with false', async () => {
    await saveBiometricEnabled(true);
    await saveBiometricEnabled(false);
    expect(await loadBiometricEnabled()).toBe(false);
  });

  it('treats any stored value other than "true" as false', async () => {
    await AsyncStorage.setItem('qavolution.biometric.enabled.v1', 'yes');
    expect(await loadBiometricEnabled()).toBe(false);
  });
});

describe('biometricPromptOptions (Requirement 86.4)', () => {
  it('disables the device PIN or pattern fallback', () => {
    expect(biometricPromptOptions('Verifikasi').disableDeviceFallback).toBe(true);
  });

  it('keeps the given prompt message', () => {
    expect(biometricPromptOptions('Verifikasi').promptMessage).toBe('Verifikasi');
  });
});
