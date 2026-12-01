import type { RequestHandler } from 'express';
import { sessionRef } from '../logging/logEntry';
import type { Logger } from '../logging/logger';
import { currentRequestId } from './requestContext';

/**
 * Menulis satu baris `http_request` saat respons selesai (event 'finish').
 * Path tanpa query string. Bila rute cocok, pola rute dipakai agar ID dinamis tidak masuk log.
 * sessionRef dan errorCode dibaca dari res.locals, yang diisi requireAuth dan errorHandler.
 */
export function accessLog(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const startedAt = Date.now();
    // Dibaca sekarang, selagi masih di dalam konteks AsyncLocalStorage dari requestContext.
    const requestId = currentRequestId();

    res.on('finish', () => {
      const status = res.statusCode;
      const sessionId = res.locals.sessionId as string | undefined;
      const input = {
        source: 'GATEWAY' as const,
        event: 'http_request',
        requestId,
        method: req.method,
        path: logPath(req.originalUrl, req.route?.path),
        status,
        durationMs: Date.now() - startedAt,
        errorCode: res.locals.errorCode as string | undefined,
        sessionRef: sessionId ? sessionRef(sessionId) : undefined,
      };
      if (status >= 500) logger.error(input);
      else if (status >= 400) logger.warn(input);
      else logger.info(input);
    });

    next();
  };
}

/**
 * Path tanpa query string. Bila pola rute (mis. '/auth/login') merupakan akhiran path,
 * bagian depan path (mis. '/api') dipertahankan dan pola rute dipakai untuk sisanya.
 */
export function logPath(originalUrl: string, routePattern: unknown): string {
  const pathname = originalUrl.split('?')[0] ?? '';
  if (typeof routePattern !== 'string' || !pathname.endsWith(routePattern)) return pathname;
  return pathname.slice(0, pathname.length - routePattern.length) + routePattern;
}
