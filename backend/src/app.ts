import 'reflect-metadata';
import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import fs from 'fs';
import helmet from 'helmet';
import { DataSource } from 'typeorm';
import { createDataSource } from './config/database';
import { env } from './config/env';
import { Errors } from './config/errors';
import { AuthController } from './controllers/authController';
import { ProfileController } from './controllers/profileController';
import { requireAuth } from './middlewares/auth';
import { createBriamFetch } from './integration/briamAdapter';
import { accessLog } from './gateway/accessLog';
import { LogController } from './gateway/logController';
import { requestContext } from './gateway/requestContext';
import { cleanupOldLogs, FileLogSink } from './logging/fileLogSink';
import { createLogger, Logger } from './logging/logger';
import { MemoryLogSink } from './logging/memoryLogSink';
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

const LOG_PATH = '/api/logs';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AppOptions {
  dataSource: DataSource;
  /** Disuntik pada tes; default: mock bila BRIAM_MOCK=true, selain itu klien HTTP OpenAM. */
  briamClient?: BriamClient;
  challengeTtlMs?: number;
  now?: () => Date;
  /** Batas request per menit per IP untuk /api/auth/*. */
  authRateLimitMax?: number;
  /** Sink log disuntik oleh tes. Default: file sink (LOG_DIR), atau memori di tes / LOG_ENABLED=false. */
  logger?: Logger;
}

/**
 * File sink untuk LOG_DIR. Mengembalikan undefined di tes (NODE_ENV=test) atau bila LOG_ENABLED=false,
 * sehingga tes dan mode nonaktif tidak menulis ke disk.
 */
export function createFileSink(): FileLogSink | undefined {
  if (!env.LOG_ENABLED || env.NODE_ENV === 'test') return undefined;
  return new FileLogSink({ dir: env.LOG_DIR, tz: env.LOG_TZ });
}

export function createDefaultLogger(): Logger {
  return createLogger(createFileSink() ?? new MemoryLogSink());
}

export function createApp(opts: AppOptions): Express {
  const now = opts.now ?? (() => new Date());
  const logger = opts.logger ?? createDefaultLogger();
  const briam =
    opts.briamClient ??
    (env.BRIAM_MOCK
      ? new MockBriamClient()
      : new HttpBriamClient(
          env.BRIAM_BASE_URL,
          env.BRIAM_REALM,
          createBriamFetch(env.BRIAM_BASE_URL, {
            fetch: (url, init) => fetch(url, init),
            logger,
            now: () => Date.now(),
            sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          }),
        ));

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

  // Dipasang paling awal, sebelum helmet, CORS, dan parser JSON. Request yang ditolak di tahap
  // mana pun tetap mendapat X-Request-Id dan satu baris log.
  app.use(requestContext());
  app.use(accessLog(logger));

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.length ? env.CORS_ORIGINS : false,
      exposedHeaders: env.CORS_ORIGINS.length ? ['X-Request-Id'] : undefined,
    }),
  );

  // POST /api/logs memakai batas body sendiri (lihat routes/index.ts), jadi dilewati di sini.
  const jsonBody = express.json({ limit: '100kb' });
  app.use((req, res, next) => (req.path === LOG_PATH ? next() : jsonBody(req, res, next)));

  const tooMany = (_req: Request, _res: Response, next: NextFunction) => next(Errors.tooManyRequests());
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
        handler: tooMany,
      }),
      logController: new LogController(logger, authService),
      logRateLimit: rateLimit({
        windowMs: 60_000,
        limit: 30,
        standardHeaders: true,
        legacyHeaders: false,
        handler: tooMany,
      }),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}

async function main(): Promise<void> {
  const sink = createFileSink();
  const logger = createLogger(sink ?? new MemoryLogSink());
  if (sink) fs.mkdirSync(env.LOG_DIR, { recursive: true });

  // Hapus file log yang sudah lewat retensi, saat start dan sekali tiap 24 jam.
  if (sink) {
    const runCleanup = () =>
      cleanupOldLogs(env.LOG_DIR, env.LOG_RETENTION_DAYS, new Date()).catch((err: unknown) =>
        process.stderr.write(`[log] pembersihan log lama gagal: ${(err as Error).name}\n`),
      );
    void runCleanup();
    setInterval(() => void runCleanup(), DAY_MS).unref();
  }

  const dataSource = createDataSource();
  await dataSource.initialize();
  const app = createApp({ dataSource, logger });

  const server = app.listen(env.PORT, () => {
    logger.info({ source: 'APP', event: 'server_start', message: `port ${env.PORT}, db ${env.DB_TYPE}` });
    console.log(`QAvolution backend berjalan di port ${env.PORT} (db: ${env.DB_TYPE}, briam mock: ${env.BRIAM_MOCK})`);
  });

  const stop = () => {
    logger.info({ source: 'APP', event: 'server_stop' });
    server.close(() =>
      void dataSource
        .destroy()
        .then(() => sink?.flush())
        .finally(() => process.exit(0)),
    );
  };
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
