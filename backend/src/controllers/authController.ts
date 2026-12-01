import { RequestHandler } from 'express';
import { AuthService } from '../services/authService';

/** Hanya urusan HTTP: ambil input yang sudah divalidasi, panggil service, kirim JSON. */
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  login: RequestHandler = async (req, res, next) => {
    try {
      res.json(await this.auth.login(req.body));
    } catch (e) {
      next(e);
    }
  };

  otp: RequestHandler = async (req, res, next) => {
    try {
      res.json(await this.auth.verifyOtp(req.body));
    } catch (e) {
      next(e);
    }
  };

  logout: RequestHandler = async (req, res, next) => {
    try {
      await this.auth.logout(req.auth!.sessionId);
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  };
}
