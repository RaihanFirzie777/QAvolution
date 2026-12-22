import { authenticateAsync } from 'expo-local-authentication';
import { authenticateBiometric } from '../biometric';

// Hanya memeriksaan opsi yang dikirim ke authenticateAsync. Perangkat sungguhan tidak dipakai.
jest.mock('expo-local-authentication', () => ({
  ...jest.requireActual('expo-local-authentication'),
  authenticateAsync: jest.fn(),
}));

const mockedAuthenticate = authenticateAsync as jest.MockedFunction<typeof authenticateAsync>;

describe('authenticateBiometric (Requirement 86.4)', () => {
  beforeEach(() => {
    mockedAuthenticate.mockReset();
    mockedAuthenticate.mockResolvedValue({ success: true });
  });

  it('calls authenticateAsync with disableDeviceFallback true and the prompt message', async () => {
    const result = await authenticateBiometric('Verifikasi biometrik');

    expect(mockedAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockedAuthenticate).toHaveBeenCalledWith({
      promptMessage: 'Verifikasi biometrik',
      disableDeviceFallback: true,
    });
    expect(result).toEqual({ success: true });
  });
});
