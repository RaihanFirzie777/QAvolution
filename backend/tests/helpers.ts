import { DataSource } from 'typeorm';
import { createApp, AppOptions } from '../src/app';
import { createDataSource } from '../src/config/database';
import { BriamAuthError, BriamClient, BriamPendingStep } from '../src/services/briamClient';

export const BRIAM_TOKEN = 'briam-sso-token-SECRET-abc123';
export const PASSWORD = 'S3cretPassw0rd!';
export const OTP = '123456';

export class FakeBriamClient implements BriamClient {
  loggedOut: string[] = [];
  async startLogin(personalNumber: string, password: string): Promise<BriamPendingStep> {
    if (password !== PASSWORD) throw new BriamAuthError('credentials');
    return { authId: 'fake-auth-id', personalNumber };
  }
  async completeOtp(_p: BriamPendingStep, otp: string): Promise<string> {
    if (otp !== OTP) throw new BriamAuthError('otp');
    return BRIAM_TOKEN;
  }
  async fetchDisplayName(): Promise<string | null> {
    return 'Budi Santoso';
  }
  async logout(tokenId: string): Promise<void> {
    this.loggedOut.push(tokenId);
  }
}

export async function makeTestApp(extra: Partial<AppOptions> = {}) {
  const dataSource: DataSource = createDataSource({ type: 'sqlite', sqlitePath: undefined, synchronize: true });
  await dataSource.initialize();
  const briam = new FakeBriamClient();
  const app = createApp({ dataSource, briamClient: briam, authRateLimitMax: 1000, ...extra });
  return { app, dataSource, briam };
}
