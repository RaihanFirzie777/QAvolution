import { RequestHandler } from 'express';
import { Errors } from '../config/errors';
import { AuthService } from '../services/authService';

export interface AuthContext {
  userId: string;
  sessionId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/** Wajib Authorization: Bearer <JWT>; sesinya harus masih aktif. */
export const requireAuth =
  (auth: AuthService): RequestHandler =>
  async (req, res, next) => {
    try {
      const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
      if (!m) throw Errors.sessionInvalid();
      req.auth = await auth.authenticate(m[1]);
      res.locals.sessionId = req.auth.sessionId;
      next();
    } catch (e) {
      next(e);
    }
  };
