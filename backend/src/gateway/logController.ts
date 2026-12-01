import type { RequestHandler } from 'express';
import type { FrontendLogBatch } from '../dtos/log.dto';
import { sessionRef } from '../logging/logEntry';
import type { Logger } from '../logging/logger';
import type { AuthService } from '../services/authService';
import { currentRequestId } from './requestContext';

/**
 * POST /api/logs: menerima galat dari FE dan menulisnya dengan source 'FE'.
 * source selalu diisi server. Authorization yang valid hanya dipakai untuk sessionRef;
 * yang tidak valid diabaikan dan request tetap diterima.
 */
export class LogController {
  constructor(
    private readonly logger: Logger,
    private readonly auth: AuthService,
  ) {}

  ingest: RequestHandler = async (req, res, next) => {
    try {
      const { entries } = req.body as FrontendLogBatch;
      const sessionId = await this.resolveSessionId(req.headers.authorization);
      if (sessionId) res.locals.sessionId = sessionId;
      const ref = sessionId ? sessionRef(sessionId) : undefined;

      for (const entry of entries) {
        const input = {
          source: 'FE' as const,
          event: entry.event,
          // requestId dari FE dipakai bila ada; bila tidak, pakai ID request ini.
          requestId: entry.requestId ?? currentRequestId(),
          screen: entry.screen,
          message: entry.message,
          appVersion: entry.appVersion,
          platform: entry.platform,
          sessionRef: ref,
        };
        this.logger[entry.level](input);
      }
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  };

  /** Mengembalikan sessionId bila header Bearer valid; selain itu undefined. Tidak pernah melempar. */
  private async resolveSessionId(header: string | undefined): Promise<string | undefined> {
    const m = /^Bearer (.+)$/.exec(header ?? '');
    if (!m) return undefined;
    try {
      return (await this.auth.authenticate(m[1]!)).sessionId;
    } catch {
      return undefined;
    }
  }
}
