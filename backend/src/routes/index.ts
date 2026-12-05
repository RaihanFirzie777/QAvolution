import express, { RequestHandler, Router } from 'express';
import { AuthController } from '../controllers/authController';
import { health } from '../controllers/healthController';
import { ProfileController } from '../controllers/profileController';
import { loginRequestSchema, otpRequestSchema } from '../dtos/auth.dto';
import { frontendLogBatchSchema } from '../dtos/log.dto';
import { LogController } from '../gateway/logController';
import { validateBody } from '../middlewares/validate';

export interface RouteDeps {
  authController: AuthController;
  profileController: ProfileController;
  requireAuth: RequestHandler;
  authRateLimit: RequestHandler;
  /** Opsional: bila diisi, POST /logs dipasang. */
  logController?: LogController;
  /** Rate limit khusus POST /logs (30 per menit per IP). */
  logRateLimit?: RequestHandler;
}

/** Batas body khusus POST /logs. Lebih kecil dari batas global 100 kb. */
export const LOG_BODY_LIMIT = '20kb';

/** Daftar URL, dipasang di prefix /api. */
export function buildRoutes(d: RouteDeps): Router {
  const r = Router();
  r.get('/health', health);
  r.post('/auth/login', d.authRateLimit, validateBody(loginRequestSchema), d.authController.login);
  r.post('/auth/otp', d.authRateLimit, validateBody(otpRequestSchema), d.authController.otp);
  r.post('/auth/logout', d.authRateLimit, d.requireAuth, d.authController.logout);
  r.get('/profile', d.requireAuth, d.profileController.get);
  if (d.logController && d.logRateLimit) {
    r.post(
      '/logs',
      d.logRateLimit,
      express.json({ limit: LOG_BODY_LIMIT }),
      validateBody(frontendLogBatchSchema),
      d.logController.ingest,
    );
  }
  return r;
}
