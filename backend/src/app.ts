import 'reflect-metadata';
import cors from 'cors';
import express, { Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { DataSource } from 'typeorm';
import { createDataSource } from './config/database';
import { env } from './config/env';
import { Errors } from './config/errors';
import { AuthController } from './controllers/authController';
import { ProfileController } from './controllers/profileController';
import { requireAuth } from './middlewares/auth';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { SessionRepository } from './repositories/sessionRepository';
import { UserRepository } from './repositories/userRepository';
import { buildRoutes } from './routes';
import { AuthService } from './services/authService';
import { BriamClient, BriamPendingStep } from './services/briamClient';
import { ChallengeStore } from './services/challengeStore';
import { HttpBriamClient } from './services/httpBriamClient';
import { MockBriamClient } from './services/mockBriamClient';
import { ProfileService } from './services/profileService';
import { TokenService } from './services/tokenService';

export interface AppOptions {
  dataSource: DataSource;
  /** Disuntik pada tes; default: mock bila BRIAM_MOCK=true, selain itu klien HTTP OpenAM. */
  briamClient?: BriamClient;
  challengeTtlMs?: number;
  now?: () => Date;
  /** Batas request per menit per IP untuk /api/auth/*. */
  authRateLimitMax?: number;
}

export function createApp(opts: AppOptions): Express {
  const briam =
    opts.briamClient ?? (env.BRIAM_MOCK ? new MockBriamClient() : new HttpBriamClient(env.BRIAM_BASE_URL, env.BRIAM_REALM));
  const now = opts.now ?? (() => new Date());

  const users = new UserRepository(opts.dataSource);
  const sessions = new SessionRepository(opts.dataSource);
  const authService = new AuthService({
    users,
    sessions,
    briam,
    challenges: new ChallengeStore<{ pending: BriamPendingStep; personalNumber: string }>(opts.challengeTtlMs, () =>
      now().getTime(),
    ),
    tokens: new TokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN_SECONDS),
    sessionTtlSeconds: env.JWT_EXPIRES_IN_SECONDS,
    now,
  });

  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS.length ? env.CORS_ORIGINS : false }));
  app.use(express.json({ limit: '100kb' }));

  app.use(
    '/api',
    buildRoutes({
      authController: new AuthController(authService),
      profileController: new ProfileController(new ProfileService(users)),
      requireAuth: requireAuth(authService),
      authRateLimit: rateLimit({
        windowMs: 60_000,
        limit: opts.authRateLimitMax ?? 10,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (_req, _res, next) => next(Errors.tooManyRequests()),
      }),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

async function main(): Promise<void> {
  const dataSource = createDataSource();
  await dataSource.initialize();
  const app = createApp({ dataSource });
  const server = app.listen(env.PORT, () => {
    console.log(`QAvolution backend berjalan di port ${env.PORT} (db: ${env.DB_TYPE}, briam mock: ${env.BRIAM_MOCK})`);
  });
  const stop = () => server.close(() => void dataSource.destroy().finally(() => process.exit(0)));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

// Jalankan server hanya bila file ini dieksekusi langsung (tes mengimpor createApp tanpa listen).
if (require.main === module) {
  main().catch((e) => {
    console.error('Gagal memulai server:', (e as Error).message);
    process.exit(1);
  });
}
