import jwt from 'jsonwebtoken';
import { Errors } from '../config/errors';

export interface AccessClaims {
  sub: string;
  sid: string;
}

export class TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresInSeconds: number,
  ) {}

  sign(userId: string, sessionId: string): string {
    return jwt.sign({ sid: sessionId }, this.secret, {
      algorithm: 'HS256',
      subject: userId,
      expiresIn: this.expiresInSeconds,
    });
  }

  verify(token: string): AccessClaims {
    try {
      const p = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
      if (typeof p === 'object' && typeof p.sub === 'string' && typeof p.sid === 'string') {
        return { sub: p.sub, sid: p.sid };
      }
    } catch {
      /* jatuh ke galat di bawah */
    }
    throw Errors.sessionInvalid();
  }
}
