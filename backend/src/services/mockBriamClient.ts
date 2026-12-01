import { randomUUID } from 'crypto';
import { BriamAuthError, BriamClient, BriamPendingStep } from './briamClient';

export const MOCK_CREDENTIALS = { personalNumber: '12345678', password: 'qavolution123', otp: '123456' } as const;

/** Mode demo (BRIAM_MOCK=true) tanpa koneksi ke BRIAM. */
export class MockBriamClient implements BriamClient {
  async startLogin(personalNumber: string, password: string): Promise<BriamPendingStep> {
    if (personalNumber !== MOCK_CREDENTIALS.personalNumber || password !== MOCK_CREDENTIALS.password) {
      throw new BriamAuthError('credentials');
    }
    return { mock: true };
  }

  async completeOtp(_pending: BriamPendingStep, otp: string): Promise<string> {
    if (otp !== MOCK_CREDENTIALS.otp) throw new BriamAuthError('otp');
    return `mock-token-${randomUUID()}`;
  }

  async fetchDisplayName(): Promise<string | null> {
    return 'Pengguna Demo';
  }

  async logout(): Promise<void> {}
}
