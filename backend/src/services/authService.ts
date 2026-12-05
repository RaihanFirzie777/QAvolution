import { Errors } from '../config/errors';
import { LoginRequest, LoginResponseDto, OtpRequest, OtpResponseDto, toUserDto } from '../dtos/auth.dto';
import { Session } from '../models/Session';
import { UserRepository } from '../repositories/userRepository';
import { SessionRepository } from '../repositories/sessionRepository';
import { BriamAuthError, BriamClient, BriamPendingStep, BriamUnavailableError } from './briamClient';
import { ChallengeStore } from './challengeStore';
import { TokenService } from './tokenService';

export interface AuthServiceDeps {
  users: UserRepository;
  sessions: SessionRepository;
  briam: BriamClient;
  challenges: ChallengeStore<{ pending: BriamPendingStep; personalNumber: string }>;
  tokens: TokenService;
  sessionTtlSeconds: number;
  now?: () => Date;
}

function mapBriamError(e: unknown): never {
  if (e instanceof BriamAuthError) throw Errors.invalidCredentials();
  if (e instanceof BriamUnavailableError) throw Errors.briamUnavailable();
  throw e;
}

export class AuthService {
  private readonly now: () => Date;

  constructor(private readonly d: AuthServiceDeps) {
    this.now = d.now ?? (() => new Date());
  }

  async login({ personalNumber, password }: LoginRequest): Promise<LoginResponseDto> {
    let pending: BriamPendingStep;
    try {
      pending = await this.d.briam.startLogin(personalNumber, password);
    } catch (e) {
      mapBriamError(e);
    }
    return { challengeId: this.d.challenges.create({ pending, personalNumber }), next: 'otp' };
  }

  async verifyOtp({ challengeId, otp }: OtpRequest): Promise<OtpResponseDto> {
    // Sekali pakai: challenge dihapus pada percobaan pertama, benar atau salah.
    const challenge = this.d.challenges.consume(challengeId);
    if (!challenge) throw Errors.challengeInvalid();

    let briamToken: string;
    try {
      briamToken = await this.d.briam.completeOtp(challenge.pending, otp);
    } catch (e) {
      mapBriamError(e);
    }

    let displayName: string | null = null;
    try {
      displayName = await this.d.briam.fetchDisplayName(briamToken);
    } catch {
      /* best effort */
    }

    const now = this.now();
    let user = await this.d.users.findByPersonalNumber(challenge.personalNumber);
    if (!user) user = this.d.users.create({ personalNumber: challenge.personalNumber, displayName: null });
    user.lastLoginAt = now;
    if (displayName) user.displayName = displayName;
    user = await this.d.users.save(user);

    const expiresAt = new Date(now.getTime() + this.d.sessionTtlSeconds * 1000);
    const session = await this.d.sessions.create(user, briamToken, expiresAt);
    return {
      accessToken: this.d.tokens.sign(user.id, session.id),
      expiresIn: this.d.sessionTtlSeconds,
      user: toUserDto(user),
    };
  }

  /** Verifikasi JWT lalu pastikan sesinya ada, belum dicabut, dan belum kedaluwarsa. */
  async authenticate(token: string): Promise<{ userId: string; sessionId: string }> {
    const claims = this.d.tokens.verify(token);
    const session = await this.d.sessions.findByIdWithUser(claims.sid);
    if (
      !session ||
      session.user.id !== claims.sub ||
      session.revokedAt ||
      new Date(session.expiresAt).getTime() <= this.now().getTime()
    ) {
      throw Errors.sessionInvalid();
    }
    return { userId: claims.sub, sessionId: session.id };
  }

  async logout(sessionId: string): Promise<void> {
    const session: Session | null = await this.d.sessions.findByIdWithUser(sessionId);
    if (!session) return;
    try {
      await this.d.briam.logout(session.briamToken);
    } catch {
      /* best effort: logout lokal tetap dilakukan */
    }
    await this.d.sessions.revoke(session.id, this.now());
  }
}
