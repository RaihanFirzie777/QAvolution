import { RequestHandler, Router } from 'express';
import { AuthController } from '../controllers/authController';
import { health } from '../controllers/healthController';
import { ProfileController } from '../controllers/profileController';
import { loginRequestSchema, otpRequestSchema } from '../dtos/auth.dto';
import { validateBody } from '../middlewares/validate';

export interface RouteDeps {
  authController: AuthController;
  profileController: ProfileController;
  requireAuth: RequestHandler;
  authRateLimit: RequestHandler;
}

/** Daftar URL, dipasang di prefix /api. */
export function buildRoutes(d: RouteDeps): Router {
  const r = Router();
  r.get('/health', health);
  r.post('/auth/login', d.authRateLimit, validateBody(loginRequestSchema), d.authController.login);
  r.post('/auth/otp', d.authRateLimit, validateBody(otpRequestSchema), d.authController.otp);
  r.post('/auth/logout', d.authRateLimit, d.requireAuth, d.authController.logout);
  r.get('/profile', d.requireAuth, d.profileController.get);
  return r;
}
