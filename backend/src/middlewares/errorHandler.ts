import { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, Errors } from '../config/errors';
import type { Logger } from '../logging/logger';
import { currentRequestId } from '../gateway/requestContext';

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(Errors.notFound());

export const errorHandler =
  (logger: Logger): ErrorRequestHandler =>
  (err, _req, res, _next) => {
    const requestId = currentRequestId();
    let e: AppError;
    if (err instanceof AppError) {
      e = err;
    } else if (err?.type === 'entity.parse.failed') {
      e = Errors.validation('JSON tidak valid.');
    } else if (err?.type === 'entity.too.large') {
      e = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Ukuran data terlalu besar.');
    } else {
      // Hanya nama galat; pesan dan stack trace bisa memuat data sensitif.
      logger.error({
        source: 'GATEWAY',
        event: 'unhandled_error',
        requestId,
        errorCode: 'INTERNAL_ERROR',
        message: typeof err?.name === 'string' ? err.name : 'Error',
      });
      e = new AppError(500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server.');
    }
    res.locals.errorCode = e.code;
    res.status(e.status).json({ error: { code: e.code, message: e.message, requestId } });
  };
